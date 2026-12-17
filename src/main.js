import { browserModelStore } from "./model/index.js";
import { createBioclipEncoder } from "./encoder/index.js";

const result = document.getElementById("result");
const analyzeButton = document.getElementById("analyzeButton");

const insects = [
  { name: "カブトムシ", prompt: "a rhinoceros beetle" },
  { name: "クワガタムシ", prompt: "a stag beetle" },
  { name: "モンシロチョウ", prompt: "a cabbage white butterfly" },
  { name: "アゲハチョウ", prompt: "a swallowtail butterfly" },
  { name: "トンボ", prompt: "a dragonfly" },
  { name: "バッタ", prompt: "a grasshopper" },
  { name: "カマキリ", prompt: "a praying mantis" },
  { name: "セミ", prompt: "a cicada" },
  { name: "テントウムシ", prompt: "a ladybug" },
  { name: "ハチ", prompt: "a bee" },
  { name: "アリ", prompt: "an ant" },
  { name: "カメムシ", prompt: "a stink bug" },
  { name: "コオロギ", prompt: "a cricket" },
  { name: "カミキリムシ", prompt: "a longhorn beetle" },
  { name: "ガ", prompt: "a moth" },
  { name: "クモ", prompt: "a spider" }
];

let encoder = null;
let selectedFile = null;
let textVectors = null;

async function startAI() {
  try {
    result.textContent = "AIモデルをダウンロードしています。しばらくお待ちください。";

    const store = await browserModelStore();

    await store.download((progress) => {
      const percent = progress.total
        ? Math.floor(progress.loaded / progress.total * 100)
        : 0;

      result.textContent =
        `AIモデルをダウンロード中... ${percent}%`;
    });

    result.textContent = "AIを起動しています...";

    encoder = createBioclipEncoder();

    await encoder.ready;

    result.textContent = "昆虫の名前をAIに学習させています...";

    textVectors = await encoder.encodeText(insects);

    result.textContent =
      "AIの準備ができました！昆虫の写真を選んでください。";

  } catch (error) {
    console.error(error);

    result.textContent =
      "AIの準備に失敗しました：" + error.message;
  }
}

window.showImage = function(event) {
  const file = event.target.files[0];

  if (!file) return;

  selectedFile = file;

  const preview = document.getElementById("preview");

  preview.src = URL.createObjectURL(file);
  preview.style.display = "block";

  analyzeButton.disabled = false;

  result.textContent =
    "写真を読み込みました。AIで解析できます！";
};

window.analyzeImage = async function() {
  if (!selectedFile || !encoder || !textVectors) {
    result.textContent = "AIの準備がまだできていません。";
    return;
  }

  analyzeButton.disabled = true;
  result.textContent = "昆虫を解析しています...";

  try {
    const imageVector = await encoder.encodeImage(selectedFile);

    const scores = textVectors.map((textVector, index) => {
      let score = 0;

      for (let i = 0; i < imageVector.length; i++) {
        score += imageVector[i] * textVector[i];
      }

      return {
        label: insects[index],
        score
      };
    });

    scores.sort((a, b) => b.score - a.score);

    result.innerHTML = "<h3>🔍 AIの認識結果</h3>";

    scores.slice(0, 3).forEach((item, index) => {
      const p = document.createElement("p");

      p.textContent =
        `${index + 1}位：${item.label}`;

      result.appendChild(p);
    });

    const note = document.createElement("p");

    note.textContent =
      "※AIの順位は候補との類似度を示すもので、正解を保証するものではありません。";

    result.appendChild(note);

  } catch (error) {
    console.error(error);

    result.textContent =
      "解析に失敗しました：" + error.message;

  } finally {
    analyzeButton.disabled = false;
  }
};

startAI();
