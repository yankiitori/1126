export const DRAW_WIDTH = 640, DRAW_HEIGHT = 360, MAX_POINTS = 6000;
const COLORS = [['#443a4f','먹색'],['#b65a78','분홍'],['#8c70b1','보라'],['#5b85ae','파랑'],['#668b60','초록'],['#d59b40','노랑']];

export function validDrawing(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.strokes) || !value.strokes.length || value.strokes.length > 400) return false;
  let points = 0;
  for (const stroke of value.strokes) {
    if (!stroke || !/^#[0-9a-f]{6}$/i.test(stroke.color) || !Number.isFinite(stroke.size) || stroke.size < 1 || stroke.size > 30 || !Array.isArray(stroke.points) || !stroke.points.length) return false;
    points += stroke.points.length;
    if (points > MAX_POINTS) return false;
    for (const p of stroke.points) if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || p[0] < 0 || p[0] > DRAW_WIDTH || p[1] < 0 || p[1] > DRAW_HEIGHT) return false;
  }
  return JSON.stringify(value).length <= 140000;
}

function paintStroke(ctx, stroke) {
  ctx.strokeStyle = stroke.color;ctx.fillStyle = stroke.color;ctx.lineWidth = stroke.size;ctx.lineCap = 'round';ctx.lineJoin = 'round';
  const [first,...rest] = stroke.points;
  if (!rest.length) {ctx.beginPath();ctx.arc(first[0],first[1],stroke.size/2,0,Math.PI*2);ctx.fill();return;}
  ctx.beginPath();ctx.moveTo(...first);for (const p of rest) ctx.lineTo(...p);ctx.stroke();
}

export function paintDrawing(canvas, drawing) {
  if (!validDrawing(drawing)) return false;
  canvas.width = DRAW_WIDTH*2;canvas.height = DRAW_HEIGHT*2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(2,0,0,2,0,0);ctx.fillStyle = '#ffffff';ctx.fillRect(0,0,DRAW_WIDTH,DRAW_HEIGHT);
  for (const stroke of drawing.strokes) paintStroke(ctx,stroke);
  return true;
}

export function createDrawingEditor() {
  const canvas = document.querySelector('#drawing-canvas'), ctx = canvas.getContext('2d',{willReadFrequently:true});
  const status = document.querySelector('#drawing-status'), colors = document.querySelector('#pen-colors');
  const size = document.querySelector('#pen-size'), eraser = document.querySelector('#pen-eraser');
  const undo = document.querySelector('#pen-undo'), clear = document.querySelector('#pen-clear');
  let strokes = [], current = null, pointer = null, color = COLORS[0][0], erasing = false, disabled = false;
  if (!ctx) throw new Error('이 브라우저에서는 그림판을 사용할 수 없어요. 텍스트로 남겨 주세요.');
  function redraw() {
    ctx.setTransform(2,0,0,2,0,0);ctx.fillStyle = '#ffffff';ctx.fillRect(0,0,DRAW_WIDTH,DRAW_HEIGHT);
    for (const s of strokes) paintStroke(ctx,s);
    undo.disabled = disabled || !strokes.length;clear.disabled = disabled || !strokes.length;
  }
  function updateColor() {
    for (const b of colors.children) b.setAttribute('aria-pressed',String(!erasing && b.dataset.color === color));
    eraser.setAttribute('aria-pressed',String(erasing));
  }
  for (const [hex,name] of COLORS) {
    const button = document.createElement('button');button.type = 'button';button.dataset.color = hex;
    button.setAttribute('aria-label',name+' 펜');button.title = name+' 펜';button.style.setProperty('--ink',hex);
    button.addEventListener('click',() => {color = hex;erasing = false;updateColor();});colors.append(button);
  }
  eraser.addEventListener('click',() => {erasing = !erasing;updateColor();});
  undo.addEventListener('click',() => {strokes.pop();status.textContent = '';redraw();});
  clear.addEventListener('click',() => {strokes = [];status.textContent = '도화지를 비웠어요.';redraw();});
  const pointCount = () => strokes.reduce((sum,s) => sum+s.points.length,0);
  function position(e) {
    const r = canvas.getBoundingClientRect();
    return [Math.max(0,Math.min(DRAW_WIDTH,Math.round((e.clientX-r.left)*DRAW_WIDTH/r.width))),Math.max(0,Math.min(DRAW_HEIGHT,Math.round((e.clientY-r.top)*DRAW_HEIGHT/r.height)))];
  }
  canvas.addEventListener('pointerdown',e => {
    if (disabled || pointer !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    if (pointCount() >= MAX_POINTS || strokes.length >= 400) {status.textContent = '그림이 가득 찼어요. 되돌리거나 일부를 지운 뒤 남겨 주세요.';return;}
    pointer = e.pointerId;canvas.setPointerCapture(pointer);
    current = {color:erasing ? '#ffffff' : color,size:erasing ? 24 : Number(size.value),points:[position(e)]};strokes.push(current);status.textContent = '';redraw();
  });
  canvas.addEventListener('pointermove',e => {
    if (disabled || e.pointerId !== pointer || !current) return;
    e.preventDefault();
    let count = pointCount();
    for (const sample of (e.getCoalescedEvents?.() || []).concat(e)) {
      const p = position(sample), last = current.points.at(-1);
      if (Math.hypot(p[0]-last[0],p[1]-last[1]) < 1.5) continue;
      if (count >= MAX_POINTS) {status.textContent = '그림이 가득 찼어요. 지금까지 그린 그림은 저장할 수 있어요.';break;}
      current.points.push(p);count++;
      paintStroke(ctx,{...current,points:[last,p]});
    }
  });
  function finish(e) {if (e.pointerId === pointer) {pointer = null;current = null;redraw();}}
  canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);canvas.addEventListener('lostpointercapture',finish);
  redraw();updateColor();
  return {
    getDrawing() {
      if (!strokes.length) return null;
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let visible = false;
      for (let i=0;i<pixels.length;i+=4) if (pixels[i]<245 || pixels[i+1]<245 || pixels[i+2]<245) {visible = true;break;}
      if (!visible) return null;
      const value = {version:1,strokes:structuredClone(strokes)};
      if (!validDrawing(value)) throw new Error('그림의 크기를 줄인 뒤 다시 시도해 주세요.');
      return value;
    },
    clear() {strokes = [];current = null;pointer = null;status.textContent = '';redraw();},
    setDisabled(value) {
      disabled = value;for (const b of [...colors.children,size,eraser]) b.disabled = value;
      canvas.setAttribute('aria-disabled',String(value));redraw();
    },
  };
}
