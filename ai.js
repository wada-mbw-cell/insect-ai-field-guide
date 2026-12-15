import { pipeline } from
"https://cdn.jsdelivr.net/npm/@huggingface/transformers";

let classifier = null;

const insects = [
    "カブトムシ",
    "クワガタムシ",
    "モンシロチョウ",
    "アゲハチョウ",
    "トンボ",
    "バッタ",
    "カマキリ",
    "セミ",
    "テントウムシ",
    "カミキリムシ",
    "ハチ",
    "アリ",
    "カメムシ",
    "コオロギ",
    "ガ",
    "クモ",
    "その他の昆虫"
];

export async function identifyInsect(image) {
    if (!classifier) {
        classifier = await pipeline(
            "zero-shot-image-classification",
            "Xenova/clip-vit-base-patch32"
        );
    }

    const results = await classifier(image, insects);

    return results.slice(0, 5);
}
