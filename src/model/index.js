const MODEL_CACHE = "insect-bioclip-models-v1";

const MODEL_URL =
  "https://huggingface.co/jsteinshouer/trail-bingo-bioclip-onnx/resolve/main/";

const MODEL_BASE = new URL(
  "models/",
  new URL(import.meta.env.BASE_URL, location.origin)
).href;

const filesOf = (manifest) => [
  "tokenizer.json",
  "tokenizer_config.json",
  manifest.files.fp16.image,
  manifest.files.fp16.text
];

export async function browserModelStore() {
  const cache = await caches.open(MODEL_CACHE);

  const keyOf = (name) => new URL(name, MODEL_BASE).href;

  async function read(name) {
    const response = await cache.match(keyOf(name));

    if (!response) {
      throw new Error(`モデルファイルがありません: ${name}`);
    }

    return new Uint8Array(await response.arrayBuffer());
  }

  async function getManifest() {
    const response = await cache.match(keyOf("manifest.json"));

    if (!response) return null;

    return response.json();
  }

  async function isStored() {
    const manifest = await getManifest();

    if (!manifest) return false;

    const results = await Promise.all(
      filesOf(manifest).map((name) => cache.match(keyOf(name)))
    );

    return results.every(Boolean);
  }

  async function download(onProgress = () => {}) {
    let manifest = await getManifest();

    if (!manifest) {
      const response = await fetch(MODEL_URL + "manifest.json");

      if (!response.ok) {
        throw new Error("モデル情報を取得できませんでした");
      }

      manifest = await response.json();

      await cache.put(
        keyOf("manifest.json"),
        new Response(JSON.stringify(manifest))
      );
    }

    const files = filesOf(manifest);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (await cache.match(keyOf(file))) continue;

      onProgress({
        current: i + 1,
        total: files.length,
        file
      });

      const response = await fetch(MODEL_URL + file, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`ダウンロード失敗: ${file}`);
      }

      await cache.put(keyOf(file), response);
    }

    await navigator.storage?.persist?.();

    return true;
  }

  return {
    isStored,
    download,
    read
  };
}
