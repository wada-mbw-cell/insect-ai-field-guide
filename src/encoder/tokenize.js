import { Tokenizer } from "@huggingface/tokenizers";

const END_OF_TEXT = 49407;

export function loadTokenizer(tokenizerJson, tokenizerConfig) {
  return new Tokenizer(tokenizerJson, tokenizerConfig);
}

export function tokenize(tokenizer, prompts, contextLength) {
  const output = new BigInt64Array(prompts.length * contextLength);

  prompts.forEach((prompt, row) => {
    let ids = tokenizer.encode(prompt).ids;

    if (ids.length > contextLength) {
      ids = [
        ...ids.slice(0, contextLength - 1),
        END_OF_TEXT
      ];
    }

    ids.forEach((id, col) => {
      output[row * contextLength + col] = BigInt(id);
    });
  });

  return output;
}
