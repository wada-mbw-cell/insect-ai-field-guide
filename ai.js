import { pipeline } from
"https://cdn.jsdelivr.net/npm/@huggingface/transformers";

let classifier = null;

const insects = [
    "a rhinoceros beetle",
    "a stag beetle",
    "a butterfly",
    "a dragonfly",
    "a grasshopper",
    "a praying mantis",
    "a cicada",
    "a ladybug",
    "an ant",
    "a bee",
    "a spider"
];

export async function identifyInsect(imageUrl) {
    if (!classifier) {
        classifier = await pipeline(
            "zero-shot-image-classification",
            "Xenova/clip-vit-base-patch32"
        );
    }

    const results = await classifier(imageUrl, insects);

    return results.slice(0, 5);
}
