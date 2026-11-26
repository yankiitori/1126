import { createColorPage } from './color.js';
import { createCustomizePage } from './customize.js';

const stage = document.querySelector('.stage');
const scene = document.querySelector('.scene');
const envelope = document.querySelector('.envelope-position');
const closed = document.querySelector('.envelope-closed');
const back = document.querySelector('.envelope-back');
const front = document.querySelector('.envelope-front');
const sticker = document.querySelector('.sticker');
const paper = document.querySelector('.paper-position');
const flex = document.querySelector('.paper-flex');
const letter = document.querySelector('.letter');
const dots = document.querySelector('.dots');
const doors = document.querySelector('.doors');
const [leftDoor, rightDoor] = doors.children;
const doorsReady = Promise.all([...doors.children].map(door => door.decode()));
doorsReady.catch(() => {});
const continueButtons = document.querySelectorAll('.continue-hit');
const colorHash = '#pii-color';
const customizeHash = '#pii-customize';
const envelopeHit = document.querySelector('.envelope-hit');
const letterHit = document.querySelector('.letter-hit');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const openTransform = 'translate(0px, 200px) scale(.86)';
function motion(element, keyframes, options = {}) {
  const animation = element.animate(keyframes, {
    duration: reducedMotion ? 100 : 850,
    easing: 'cubic-bezier(.22,.8,.25,1)',
    fill: 'forwards',
    ...options,
    ...(reducedMotion ? { duration: 100, delay: 0 } : {}),
  });
  return animation.finished;
}
const colorPage = createColorPage(motion, reducedMotion, color => openCustomizePage(color).catch(reportAssetError));
const customizePage = createCustomizePage(motion, reducedMotion);
colorPage.ready.catch(() => {});

new ResizeObserver(() => {
  stage.style.setProperty('--scene-scale', String(stage.clientWidth / 1920));
}).observe(stage);

// Both faces come from the supplied PNG; no replacement art is drawn.
const flap = back.cloneNode();
flap.className = 'open-flap';
back.after(flap);

async function installCursor() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const hand = new Image();
  hand.src = './assets/cursor.png';
  await hand.decode();
  hand.className = 'hand-cursor';
  hand.alt = '';
  hand.hidden = true;
  document.body.append(hand);

  function hideHand() {
    hand.hidden = true;
    document.documentElement.classList.remove('has-hand-cursor');
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') { hideHand(); return; }
    hand.style.transform = `translate3d(${event.clientX - 28}px, ${event.clientY - 2}px, 0)`;
    hand.hidden = false;
    document.documentElement.classList.add('has-hand-cursor');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', hideHand);
  window.addEventListener('blur', hideHand);
}
installCursor().catch(() => {});

async function enter() {
  // The first second always contains only the moving dot background.
  const imagesReady = Promise.all([...scene.querySelectorAll('img')].map(image => image.decode()));
  await Promise.all([new Promise(resolve => setTimeout(resolve, 1000)), imagesReady]);
  if (!reducedMotion) prepareStickerPeel();
  stage.dataset.state = 'entering';
  await motion(envelope, [
    { opacity: 1, transform: 'translateY(870px) rotate(-1deg)' },
    { opacity: 1, transform: 'translateY(0px) rotate(0deg)' },
  ], { duration: 1700, easing: 'cubic-bezier(.38,.12,.22,1)' });
  stage.dataset.state = 'closed';
  envelopeHit.disabled = false;
}

const stickerWidth = 280;
let stickerCanvas;
let drawStickerCurl;

function prepareStickerPeel() {
  const height = stickerWidth * sticker.naturalHeight / sticker.naturalWidth;
  const padding = 170;
  const width = stickerWidth + padding * 2;
  const canvasHeight = height + padding * 2;
  const resolution = 2;
  const perspective = 780;
  stickerCanvas = document.createElement('canvas');
  stickerCanvas.className = 'sticker';
  stickerCanvas.width = width * resolution;
  stickerCanvas.height = Math.ceil(canvasHeight * resolution);
  Object.assign(stickerCanvas.style, {
    width: `${width}px`,
    height: `${canvasHeight}px`,
    marginLeft: `${-padding}px`,
    marginTop: `${-padding}px`,
  });

  const context = stickerCanvas.getContext('2d');
  context.setTransform(resolution, 0, 0, resolution, padding * resolution, padding * resolution);
  context.imageSmoothingQuality = 'high';
  context.drawImage(sticker, 0, 0, stickerWidth, height);
  sticker.replaceWith(stickerCanvas);

  // Project the curling section in strips and keep the unpeeled section flat.
  drawStickerCurl = (edge, release) => {
    const radius = 47 + release * 24;
    const maxCurl = 1.74;
    const liftX = release * 32;
    const liftY = -release * 54;

    function project(x) {
      const distance = edge - x;
      const curl = Math.min(distance / radius, maxCurl);
      const tail = Math.max(0, distance - radius * maxCurl);
      const bentX = edge - radius * Math.sin(curl) - tail * Math.cos(curl);
      const depth = radius * (1 - Math.cos(curl)) + tail * Math.sin(curl) + release * 16;
      const scale = perspective / (perspective - depth);
      return { x: (bentX + liftX - 140) * scale + 140, scale };
    }

    const sourceScale = sticker.naturalWidth / stickerWidth;
    context.clearRect(-padding, -padding, width, canvasHeight);
    const remaining = stickerWidth - edge;
    if (remaining > 0) {
      context.drawImage(sticker, edge * sourceScale, 0, remaining * sourceScale,
        sticker.naturalHeight, edge, 0, remaining, height);
    }
    // Paint the lifted sections from the crease towards the edge, nearest last.
    for (let end = edge; end > 0;) {
      const start = Math.max(0, end - 2);
      const left = project(start);
      const right = project(end);
      const projectedWidth = right.x - left.x;
      const scale = (left.scale + right.scale) / 2;
      const top = height * (1 - scale) / 2 + liftY * scale;
      if (Math.abs(projectedWidth) > .03) {
        context.save();
        context.translate(left.x, top);
        context.scale(Math.sign(projectedWidth), 1);
        context.drawImage(sticker, start * sourceScale, 0, (end - start) * sourceScale,
          sticker.naturalHeight, 0, 0, Math.abs(projectedWidth) + .4, height * scale);
        context.restore();
      }
      end = start;
    }
  };
}

async function peelSticker() {
  if (reducedMotion) {
    await motion(sticker, [{ opacity: 1 }, { opacity: 0 }]);
    return;
  }

  await new Promise(resolve => {
    let start;
    function frame(now) {
      start ??= now;
      const progress = Math.min((now - start) / 1450, 1);
      const pull = Math.min(progress / .8, 1);
      const edge = stickerWidth * (.15 * pull + .85 * pull * pull * (3 - 2 * pull));
      const release = Math.max(0, (progress - .8) / .2);
      // The initial frame is already painted by the same canvas.
      if (progress > 0) drawStickerCurl(edge, release);
      stickerCanvas.style.opacity = String(1 - release);
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
  stickerCanvas.remove();
}

envelopeHit.addEventListener('click', async () => {
  if (stage.dataset.state !== 'closed') return;
  envelopeHit.disabled = true;
  // Peel while the full closed envelope is still present.
  const currentGlow = getComputedStyle(envelope).filter;
  stage.dataset.state = 'peeling';
  const fadeGlow = motion(envelope, [
    { filter: currentGlow }, { filter: 'drop-shadow(0 0 0px transparent)' },
  ], { duration: 480, fill: 'none', easing: 'ease-out' });
  await Promise.all([peelSticker(), fadeGlow]);
  stage.dataset.state = 'opening';
  back.style.opacity = '1';
  front.style.opacity = '1';
  flap.style.opacity = '1';
  const reposition = motion(envelope, [
    { transform: 'translate(0,0) scale(1)' },
    { transform: openTransform },
  ], { duration: 1150 });
  await motion(closed, [
    { transform: 'rotateX(0deg)', opacity: 1 },
    { transform: 'rotateX(90deg)', opacity: .8 },
  ], { duration: 380, easing: 'ease-in' });
  closed.style.visibility = 'hidden';
  await motion(flap, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 550 });
  await Promise.all([
    reposition,
    motion(paper, [
      { opacity: 1, transform: 'translateY(470px)' },
      { opacity: 1, transform: 'translateY(-8px)', offset: .85 },
      { opacity: 1, transform: 'translateY(0px)' },
    ], { duration: 1050 }),
  ]);
  stage.dataset.state = 'open';
  letterHit.disabled = false;
  letterHit.focus({ preventScroll: true });
});

letterHit.addEventListener('click', async () => {
  if (stage.dataset.state !== 'open') return;
  letterHit.disabled = true;
  const currentGlow = getComputedStyle(letter).filter;
  stage.dataset.state = 'extracting';
  const fadeGlow = motion(letter, [
    { filter: currentGlow }, { filter: 'drop-shadow(0 0 0px transparent)' },
  ], { duration: 480, fill: 'none', easing: 'ease-out' });
  // Lift within the pocket until the bottom of the artwork clears the opening.
  await motion(paper, [
    { transform: 'translateY(0px)' },
    { transform: 'translateY(-425px)' },
  ], { duration: 720, easing: 'cubic-bezier(.35,.18,.4,1)' });

  const scale = stage.clientWidth / 1920;
  const sceneRect = scene.getBoundingClientRect();
  const rect = paper.getBoundingClientRect();
  const origin = {
    x: (rect.left - sceneRect.left) / scale,
    y: (rect.top - sceneRect.top) / scale,
    size: rect.width / scale,
  };
  // Keep the paper at its exact visible position when it leaves the pocket layer.
  paper.getAnimations().forEach(animation => animation.cancel());
  Object.assign(paper.style, {
    left: '0px', top: '0px', width: '1050px', height: '1050px', opacity: '1',
    zIndex: '4', transformOrigin: '0 0',
    transform: `translate(${origin.x}px, ${origin.y}px) scale(${origin.size / 1050})`,
  });
  scene.append(paper);
  const paperFlight = motion(paper, [
    { transform: `translate(${origin.x}px, ${origin.y}px) scale(${origin.size / 1050})` },
    { transform: 'translate(285px,-425px) scale(.98) rotate(-3deg)', offset: .38 },
    { transform: 'translate(150px,-295px) scale(1.11) rotate(7deg)' },
  ], { duration: 1050, easing: 'cubic-bezier(.3,.05,.18,1)' });
  const bend = motion(flex, [
    { transform: 'perspective(1300px) rotateX(0deg) skewX(0deg)' },
    { transform: 'perspective(1300px) rotateX(-15deg) skewX(-6deg)', offset: .4 },
    { transform: 'perspective(1300px) rotateX(5deg) skewX(2deg)', offset: .76 },
    { transform: 'perspective(1300px) rotateX(0deg) skewX(0deg)' },
  ], { duration: 1050 });
  const envelopeShift = motion(envelope, [
    { transform: openTransform },
    { transform: 'translate(270px, 175px) scale(.83) rotate(-6deg)' },
  ], { duration: 1050 });
  await Promise.all([paperFlight, bend, envelopeShift, fadeGlow]);
  stage.dataset.state = 'expanded';
  continueButtons.forEach(button => { button.disabled = false; });
  scene.querySelector('.continue-letter').focus({ preventScroll: true });
});

async function showColorPage() {
  await colorPage.ready;
  scene.hidden = true;
  dots.hidden = true;
  stage.dataset.state = 'color';
  colorPage.reveal(history.state?.piiColor);
  customizePage.prepare().catch(() => {});
}

function closeDoors() {
  doors.hidden = false;
  return Promise.all([
    motion(leftDoor, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], { duration: 950 }),
    motion(rightDoor, [{ transform: 'translateX(100%) scaleX(-1)' }, { transform: 'translateX(0) scaleX(-1)' }], { duration: 950 }),
  ]);
}

async function clearDoors() {
  await motion(doors, [{ opacity: 1 }, { opacity: 0 }], { duration: 480 });
  doors.hidden = true;
  for (const panel of [doors, leftDoor, rightDoor]) {
    panel.getAnimations().forEach(animation => animation.cancel());
  }
}

async function openColorPage() {
  if (stage.dataset.state !== 'expanded') return;
  continueButtons.forEach(button => { button.disabled = true; });
  const currentGlow = getComputedStyle(letter).filter;
  stage.dataset.state = 'leaving';
  await doorsReady;
  const leave = motion(scene, [
    { opacity: 1, filter: 'drop-shadow(0 0 0px transparent)' },
    { opacity: 1, filter: 'drop-shadow(0 0 30px #c695ff)', offset: .4 },
    { opacity: 0, filter: 'drop-shadow(0 0 48px #e4ccff)' },
  ], { duration: 950, easing: 'ease-in-out' });
  motion(letter, [{ filter: currentGlow }, { filter: 'drop-shadow(0 0 0px transparent)' }], {
    duration: 500, fill: 'none',
  });
  await Promise.all([leave, closeDoors(), colorPage.ready]);
  history.pushState(null, '', colorHash);
  await showColorPage();
  await clearDoors();
  await colorPage.play();
}

async function showCustomizePage(color) {
  await Promise.all([customizePage.prepare(), colorPage.ready]);
  scene.hidden = true;
  dots.hidden = true;
  colorPage.page.hidden = true;
  stage.dataset.state = 'customize';
  customizePage.reveal(colorPage.getColor(color));
}

async function openCustomizePage(color) {
  if (stage.dataset.state !== 'color') return;
  stage.dataset.state = 'leaving-color';
  colorPage.page.inert = true;
  await Promise.all([doorsReady, customizePage.prepare()]);
  await Promise.all([
    closeDoors(),
    motion(colorPage.page, [{ opacity: 1 }, { opacity: 0 }], { duration: 950, easing: 'ease-in-out' }),
  ]);
  history.replaceState({ piiColor: color }, '', colorHash);
  history.pushState({ piiColor: color }, '', customizeHash);
  await showCustomizePage(color);
  await clearDoors();
  await customizePage.play();
}

function reportAssetError(error) {
  console.error('PIITOPIA assets could not load:', error);
}

continueButtons.forEach(button => {
  button.addEventListener('click', () => openColorPage().catch(reportAssetError));
});
window.addEventListener('popstate', () => window.location.reload());
if (location.hash === customizeHash) {
  showCustomizePage(history.state?.piiColor).then(customizePage.play).catch(reportAssetError);
} else if (location.hash === colorHash) {
  showColorPage().then(colorPage.play).catch(reportAssetError);
} else enter().catch(reportAssetError);
