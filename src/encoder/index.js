/**
 * BioCLIPをWeb Workerで動かすためのプログラム
 */

export function createBioclipEncoder() {
  const worker = new Worker(
    new URL("./worker.js", import.meta.url),
    { type: "module" }
  );

  const pending = new Map();
  let nextId = 0;

  let settleReady;

  const ready = new Promise((resolve, reject) => {
    settleReady = { resolve, reject };
  });

  let readySettled = false;

  function fail(error) {
    if (!readySettled) {
      readySettled = true;
      settleReady.reject(error);
    }

    for (const request of pending.values()) {
      request.reject(error);
    }

    pending.clear();
  }

  const encoder = {
    ready,

    onProgress: undefined,

    encodeText(labels) {
      return send({
        type: "encode-text",
        id: nextId++,
        labels
      });
    },

    async encodeImage(image) {
      const result = await send({
        type: "encode-image",
        id: nextId++,
        image
      });

      return result[0];
    },

    terminate() {
      worker.terminate();
      fail(new Error("AI処理を終了しました"));
    }
  };

  function send(request) {
    return new Promise((resolve, reject) => {
      pending.set(request.id, { resolve, reject });

      try {
        worker.postMessage(request);
      } catch (error) {
        pending.delete(request.id);
        reject(error);
      }
    });
  }

  worker.onmessage = ({ data: message }) => {
    switch (message.type) {
      case "progress":
        encoder.onProgress?.(message.message);
        break;

      case "loaded":
        if (!readySettled) {
          readySettled = true;
          settleReady.resolve(message.info);
        }
        break;

      case "load-failed":
        fail(new Error(message.message));
        break;

      case "vectors":
        pending.get(message.id)?.resolve(message.vectors);
        pending.delete(message.id);
        break;

      case "error":
        pending.get(message.id)?.reject(
          new Error(message.message)
        );
        pending.delete(message.id);
        break;
    }
  };

  worker.onerror = (event) => {
    fail(
      new Error(
        `AIの処理が停止しました: ${event.message || "不明なエラー"}`
      )
    );
  };

  return encoder;
}
