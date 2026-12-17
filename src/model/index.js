const MODEL_CACHE = "insect-bioclip-models-v1";

const MODEL_URL =
  "https://huggingface.co/jsteinshouer/trail-bingo-bioclip-onnx/resolve/main/";

export async function browserModelStore() {
  const cache = await caches.open(MODEL_CACHE);

  async function read(name) {
    const response = await cache.match(name);

    if (!response) {
      throw new Error(`モデルファイルがありません: ${name}`);
    }

    return new Uint8Array(await response.arrayBuffer());
  }

  async function isStored() {
    const manifestResponse = await cache.match("manifest.json");

    if (!manifestResponse) return false;

    const manifest = await manifestResponse.json();

    const files = [
      "tokenizer.json",
      "tokenizer_config.json",
      manifest.files.fp16.image,
      manifest.files.fp16.text
    ];

    for (const file of files) {
      if (!(await cache.match(file))) return false;
    }

    return true;
  }

  async function download(onProgress = () => {}) {
    const manifestResponse = await fetch(
      MODEL_URL + "manifest.json"
    );

    if (!manifestResponse.ok) {
      throw new Error("モデル情報を取得できませんでした");
    }

    const manifest = await manifestResponse.json();

    await cache.put(
      "manifest.json",
      new Response(JSON.stringify(manifest))
    );

    const files = [
      "tokenizer.json",
      "tokenizer_config.json",
      manifest.files.fp16.image,
      manifest.files.fp16.text
    ];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (await cache.match(file)) continue;

      onProgress({
        current: i + 1,
        total: files.length,
        file
      });

      const response = await fetch(MODEL_URL + file);

      if (!response.ok) {
        throw new Error(`ダウンロード失敗: ${file}`);
      }

      await cache.put(file, response);
    }

    return true;
  }

  return {
    isStored,
    download,
    read
  };
}
