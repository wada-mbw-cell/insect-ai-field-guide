import * as ort from "onnxruntime-web/webgpu";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";

import { centerCrop, toPixelValues } from "./preprocess.js";
import { loadTokenizer, tokenize } from "./tokenize.js";
import { browserModelStore } from "../model/index.js";

ort.env.wasm.wasmPaths = {
  wasm: wasmUrl,
  mjs: mjsUrl
};

const TEXT_BATCH = 32;

const post = (message, transfer = []) => {
  self.postMessage(message, { transfer });
};

const store = await browserModelStore();

const readJson = async (name) => {
  const bytes = await store.read(name);
  return JSON.parse(new TextDecoder().decode(bytes));
};

const OPTIMIZATION =
  (navigator.deviceMemory ?? 4) <= 4 ? "disabled" : "all";

async function pickBackend() {
  if (!("gpu" in navigator)) {
    return {
      backend: "wasm",
      fallbackReason: "WebGPUが利用できません"
    };
  }

  const adapter = await navigator.gpu.requestAdapter().catch(() => null);

  if (!adapter) {
    return {
      backend: "wasm",
      fallbackReason: "WebGPUアダプターがありません"
    };
  }

  return { backend: "webgpu" };
}

let chosen = { backend: "wasm" };
let loadedHalf = null;

async function sessionFor(model, half) {
  if (loadedHalf?.half === half) {
    return loadedHalf.session;
  }

  if (loadedHalf) {
    const session = loadedHalf.session;
    loadedHalf = null;
    await session.release();
  }

  const file = model.manifest.files.fp16[half];
  const bytes = await store.read(file);

  const create = (backend) =>
    ort.InferenceSession.create(bytes, {
      executionProviders: [backend],
      graphOptimizationLevel: OPTIMIZATION
    });

  let session;

  try {
    session = await create(chosen.backend);
  } catch (error) {
    if (chosen.backend !== "webgpu") {
      throw error;
    }

    chosen = {
      backend: "wasm",
      fallbackReason: `WebGPUでの実行に失敗: ${String(error)}`
    };

    session = await create("wasm");
  }

  loadedHalf = { half, session };

  return session;
}

async function load() {
  const start = performance.now();

  const manifest = await readJson("manifest.json");

  const [tokenizerJson, tokenizerConfig] = await Promise.all([
    readJson("tokenizer.json"),
    readJson("tokenizer_config.json")
  ]);

  const model = {
    manifest,
    tokenizer: loadTokenizer(tokenizerJson, tokenizerConfig)
  };

  post({
    type: "progress",
    message: "AIモデルを準備しています..."
  });

  chosen = await pickBackend();

  await sessionFor(model, "image");

  post({
    type: "loaded",
    info: {
      ...chosen,
      loadMs: performance.now() - start
    }
  });

  return model;
}

function unitVectors(data, dim) {
  return Array.from(
    { length: data.length / dim },
    (_, i) => {
      const vector = data.slice(i * dim, (i + 1) * dim);
      const norm = Math.hypot(...vector) || 1;

      return vector.map((x) => x / norm);
    }
  );
}

async function encodeText(model, labels) {
  const { manifest, tokenizer } = model;
  const session = await sessionFor(model, "text");
  const vectors = [];

  for (let i = 0; i < labels.length; i += TEXT_BATCH) {
    const batch = labels.slice(i, i + TEXT_BATCH);

    const ids = tokenize(
      tokenizer,
      batch,
      manifest.contextLength
    );

    const output = await session.run({
      input_ids: new ort.Tensor(
        "int64",
        ids,
        [batch.length, manifest.contextLength]
      )
    });

    vectors.push(
      ...unitVectors(
        output.embeddings.data,
        manifest.embeddingDim
      )
    );
  }

  return vectors;
}

async function encodeImage(model, image) {
  const { manifest } = model;
  const { size, mean, std } = manifest.preprocess;

  const session = await sessionFor(model, "image");

  const bitmap = await createImageBitmap(image);
  const crop = centerCrop(bitmap.width, bitmap.height);

  const canvas = new OffscreenCanvas(size, size);

  const context = canvas.getContext("2d", {
    willReadFrequently: true
  });

  if (!context) {
    throw new Error("画像処理を開始できません");
  }

  context.imageSmoothingQuality = "high";

  context.drawImage(
    bitmap,
    crop.x,
    crop.y,
    crop.side,
    crop.side,
    0,
    0,
    size,
    size
  );

  bitmap.close();

  const pixels = toPixelValues(
    context.getImageData(0, 0, size, size).data,
    size,
    size,
    mean,
    std
  );

  const output = await session.run({
    pixel_values: new ort.Tensor(
      "float32",
      pixels,
      [1, 3, size, size]
    )
  });

  return unitVectors(
    output.embeddings.data,
    manifest.embeddingDim
  );
}

const modelPromise = load();

modelPromise.catch((error) => {
  post({
    type: "load-failed",
    message: error instanceof Error ? error.message : String(error)
  });
});

let queue = modelPromise;

self.onmessage = (event) => {
  const request = event.data;

  queue = queue
    .catch(() => {})
    .then(async () => {
      const model = await modelPromise;

      const vectors =
        request.type === "encode-text"
          ? await encodeText(model, request.labels)
          : await encodeImage(model, request.image);

      post(
        {
          type: "vectors",
          id: request.id,
          vectors
        },
        vectors.map((vector) => vector.buffer)
      );
    })
    .catch((error) => {
      post({
        type: "error",
        id: request.id,
        message: error instanceof Error ? error.message : String(error)
      });
    });
};
