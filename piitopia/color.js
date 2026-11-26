import { createClayLayer, paperDivisors, paperReady } from './material.js';

const sparklePositions = [
  [12, 48], [17, 27], [24, 15], [29, 36], [36, 6], [39, 57], [42, 25],
  [49, 12], [54, 45], [59, 2], [62, 32], [65, 55], [70, 20], [75, 37],
  [79, 10], [83, 54], [89, 29], [92, 45], [97, 18],
];

export function showSparkles(sparkles, motion, reducedMotion) {
  sparkles.replaceChildren();
  if (reducedMotion) return;
  sparklePositions.forEach(([x, y], i) => {
    const star = document.createElement('i');
    star.style.left = `${x}%`;
    star.style.top = `${y}%`;
    star.style.setProperty('--star-size', `${14 + i % 5 * 6}px`);
    star.style.setProperty('--star-color', ['#f8b8ff', '#fff1b1', '#f9d8ff'][i % 3]);
    sparkles.append(star);
    motion(star, [
      { opacity: 0, transform: 'translate(0, 12px) scale(.1) rotate(-18deg)' },
      { opacity: 1, transform: 'translate(0, 0) scale(1.15) rotate(10deg)', offset: .25 },
      { opacity: 0, transform: 'translate(0, -44px) scale(.36) rotate(43deg)' },
    ], { duration: 660, delay: i % 7 * 48, fill: 'both' }).then(() => star.remove());
  });
}

export function createSkinLayer(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;
  const original = new Uint8ClampedArray(pixels);
  const texture = paperDivisors(canvas.width, canvas.height, .85);
  const skin = [];
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const r = original[offset];
    const g = original[offset + 1];
    const b = original[offset + 2];
    const a = original[offset + 3];
    // The original skin is yellow. Purple nail pixels have more blue than green.
    if (a && b < g && b <= r) skin.push(offset);
  }
  image.replaceWith(canvas);

  return (color, strength) => {
    for (const offset of skin) {
      const weight = Math.min(1, (255 - original[offset + 2]) / 45) * strength;
      for (let channel = 0; channel < 3; channel++) {
        const source = original[offset + channel];
        pixels[offset + channel] = (source + (color[channel] - source) * weight) / texture[offset / 4];
      }
    }
    context.putImageData(imageData, 0, 0);
  };
}

function sampleStar(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  context.drawImage(image, Math.floor(image.naturalWidth / 2),
    Math.floor(image.naturalHeight / 2), 1, 1, 0, 0, 1, 1);
  return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

export function createColorPage(motion, reducedMotion, onDecision) {
  const page = document.querySelector('.color-page');
  const character = page.querySelector('.clay-character');
  const plate = page.querySelector('.pii-plate');
  const prompt = page.querySelector('.color-prompt');
  const favorite = page.querySelector('.favorite-question');
  const confirm = page.querySelector('.confirm-question');
  const decision = page.querySelector('.color-decision');
  const sparkles = page.querySelector('.color-sparkles');
  const buttons = [...page.querySelectorAll('.color-star')];
  const ready = Promise.all([paperReady, ...[...page.querySelectorAll('img')].map(image => image.decode())]).then(() => {
    colors = new Map(buttons.map(button => [
      button.dataset.color, [...sampleStar(button.querySelector('img')), 1],
    ]));
    colors.set('yellow', [253, 255, 210, 0]);
    const [red, green, blue] = colors.get('pink');
    colors.set('pink', [red, green - 20, blue - 7, 1]);
  });

  let paintClay;
  let colors;
  let selected;
  let confirming = false;
  let current;
  let tintFrame;
  const pressAnimations = new WeakMap();

  function tint(target) {
    cancelAnimationFrame(tintFrame);
    const from = current;
    const start = performance.now();
    function draw(now) {
      const fraction = reducedMotion ? 1 : Math.min(1, (now - start) / 440);
      const amount = 1 - (1 - fraction) ** 2;
      current = from.map((value, index) => value + (target[index] - value) * amount);
      paintClay(current);
      if (fraction < 1) tintFrame = requestAnimationFrame(draw);
    }
    tintFrame = requestAnimationFrame(draw);
  }

  function choose(button) {
    if (confirming) return;
    const firstChoice = !selected;
    selected = button.dataset.color;
    buttons.forEach(option => option.setAttribute('aria-pressed', String(button === option)));
    const icon = button.querySelector('img');
    if (!reducedMotion) {
      const initialScale = getComputedStyle(icon).scale;
      pressAnimations.get(icon)?.cancel();
      pressAnimations.set(icon, icon.animate([
        { scale: initialScale },
        { scale: '.86 .83', offset: .3 },
        { scale: '1.035 1.035', offset: .76 },
        { scale: '1' },
      ], { duration: 360, easing: 'ease-out' }));
    }
    tint(colors.get(selected));
    showSparkles(sparkles, motion, reducedMotion);
    if (!firstChoice) return;

    confirm.hidden = false;
    decision.hidden = false;
    motion(favorite, [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(.93)' },
    ], { duration: 245, easing: 'ease-in-out' }).then(() => {
      favorite.hidden = true;
    });
    motion(confirm, [
      { opacity: 0, transform: 'scale(.93)' },
      { opacity: 1, transform: 'scale(1.025)', offset: .7 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 460, delay: 75, fill: 'both' });
    motion(decision, [{ opacity: 0 }, { opacity: 1 }], { duration: 420 });
  }

  buttons.forEach(button => button.addEventListener('click', () => choose(button)));

  decision.addEventListener('click', async () => {
    if (!selected || confirming) return;
    confirming = true;
    decision.setAttribute('aria-disabled', 'true');
    if (!reducedMotion) {
      await motion(decision, [
        { transform: 'scale(1)' },
        { transform: 'scale(.86,.82)', offset: .34 },
        { transform: 'scale(1.04)', offset: .76 },
        { transform: 'scale(1)' },
      ], { duration: 320, easing: 'ease-in-out', fill: 'none' });
    }
    onDecision(selected);
  });

  function getColor(name) {
    return colors.get(name) ?? colors.get('yellow');
  }

  function reveal(savedColor) {
    page.hidden = false;
    paintClay = createClayLayer(character.querySelector('img'));
    current = getColor(savedColor);
    paintClay(current);
    if (!colors.has(savedColor)) return;

    selected = savedColor;
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.color === selected)));
    favorite.hidden = true;
    confirm.hidden = false;
  }

  async function play() {
    await motion(plate, [
      { opacity: 1, transform: 'translateX(-1550px)' },
      { opacity: 1, transform: 'translateX(0)' },
    ], { duration: 1230, easing: 'cubic-bezier(.32,.06,.22,1)' });

    await Promise.all([
      motion(character, [
        { opacity: 0, transform: 'translateY(20px) scale(.66,.6)' },
        { opacity: 1, transform: 'translateY(-5px) scale(1.03,1.045)', offset: .63 },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], { duration: 715 }),
      motion(prompt, [{ opacity: 0 }, { opacity: 1 }], { duration: 760 }),
    ]);
    page.classList.add('clay-ready');
    if (selected) decision.hidden = false;
    buttons.forEach((button, i) => {
      button.classList.add('star-entering');
      motion(button, [
        { opacity: 0, transform: 'scale(.32) rotate(-9deg)' },
        { opacity: 1, transform: 'scale(1.075) rotate(3deg)', offset: .68 },
        { opacity: 1, transform: 'scale(1) rotate(0)' },
      ], { duration: 580, delay: i * 150, fill: 'both' }).then(() => {
        button.classList.add('star-ready');
        button.disabled = false;
      });
    });
  }

  return { page, ready, reveal, play, getColor };
}
