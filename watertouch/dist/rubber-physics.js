// A smooth material-space field: zero slope at the rim, no hard-edged pull cone.
export function influence(x,y,ax,ay,radius){
 const q=Math.hypot(x-ax,y-ay)/radius;
 return q>=1?0:(1-q*q)**3;
}
export function spring(state,dt){
 const steps=Math.max(1,Math.ceil(dt/.008)),h=dt/steps;
 for(let i=0;i<steps;i++)for(const axis of ['x','y']){
  const v=axis==='x'?'vx':'vy';state[v]+=(-145*state[axis]-13*state[v])*h;state[axis]+=state[v]*h;
 }
 return state;
}
export function deform(x,y,pulls){
 let dx=0,dy=0;
 for(const p of pulls){const w=influence(x,y,p.ax,p.ay,p.radius);dx+=p.x*w;dy+=p.y*w;}
 return [x+dx,y+dy];
}

// Limit the inverse warp to a circle wholly inside the tracked face.
export function boundedPull(pull, outline) {
 let distance = Infinity;
 let inside = false;
 for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
  const a = outline[j], b = outline[i];
  const dx = b.x - a.x, dy = b.y - a.y;
  const x = pull.ax - a.x, y = pull.ay - a.y;
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
  distance = Math.min(distance, Math.hypot(x - t * dx, y - t * dy));
  if ((a.y > pull.ay) !== (b.y > pull.ay) && pull.ax < a.x + y * dx / dy) inside = !inside;
 }
 const radius = inside ? Math.max(0, distance - .025) : 0;
 const length = Math.hypot(pull.x, pull.y);
 // The smooth falloff has slope below 1.72 / radius. Two pulls cannot fold the map.
 const scale = length ? .27 * radius / Math.hypot(length, .27 * radius) : 0;
 return {ax:pull.ax, ay:pull.ay, radius:radius || 1, x:-pull.x * scale, y:-pull.y * scale};
}
