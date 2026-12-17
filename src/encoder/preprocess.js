export function centerCrop(width, height) {
  const side = Math.min(width, height);

  return {
    x: Math.floor((width - side) / 2),
    y: Math.floor((height - side) / 2),
    side
  };
}

export function toPixelValues(rgba, width, height, mean, std) {
  const pixels = width * height;

  if (rgba.length !== pixels * 4) {
    throw new Error("画像データのサイズが一致しません");
  }

  const output = new Float32Array(pixels * 3);

  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 3; c++) {
      output[c * pixels + i] =
        (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
    }
  }

  return output;
}
