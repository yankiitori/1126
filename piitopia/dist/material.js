const paper = new Image();
paper.src = './assets/materials/paper.jpg';
export const paperReady = paper.decode();

export function paperDivisors(width, height, amount) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const scale = Math.max(width / paper.naturalWidth, height / paper.naturalHeight);
  const w = paper.naturalWidth * scale;
  const h = paper.naturalHeight * scale;
  context.drawImage(paper, (width - w) / 2, (height - h) / 2, w, h);
  const { data } = context.getImageData(0, 0, width, height);
  const divisors = new Float32Array(width * height);
  for (let i = 0; i < divisors.length; i++) {
    divisors[i] = 1 + (data[i * 4] - 242) / 255 * amount;
  }
  return divisors;
}

export function createClayLayer(image) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(image.naturalWidth, 780);
  canvas.height = Math.round(canvas.width * image.naturalHeight / image.naturalWidth);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const frame = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = frame;
  const texture = paperDivisors(canvas.width, canvas.height, .20);
  const shades = new Float32Array(data.length / 4);
  const highlights = new Float32Array(shades.length);
  const visible = [];

  for (let pixel = 0; pixel < shades.length; pixel++) {
    const offset = pixel * 4;
    if (!data[offset + 3]) continue;
    visible.push(pixel);
    const light = (.299 * data[offset] + .587 * data[offset + 1] + .114 * data[offset + 2]) / 255;
    shades[pixel] = .44 + .56 * Math.min(1, Math.max(0, (light - .15) / .69));
    highlights[pixel] = .82 * Math.min(1, Math.max(0, (light - .61) / .36));
  }
  canvas.className = 'clay-surface';
  image.replaceWith(canvas);

  return color => {
    for (const pixel of visible) {
      const shade = shades[pixel];
      const lift = highlights[pixel];
      const divisor = texture[pixel];
      for (let channel = 0; channel < 3; channel++) {
        const tinted = color[channel] * shade;
        data[pixel * 4 + channel] = (tinted + (255 - tinted) * lift) / divisor;
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
