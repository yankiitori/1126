export function createRoundEffect() {
 const makeCanvas = () => document.createElement('canvas');
 const sample = makeCanvas(), background = makeCanvas(), cutout = makeCanvas(), patch = makeCanvas();
 const read = sample.getContext('2d',{willReadFrequently:true});
 const paint = background.getContext('2d'), freeze = cutout.getContext('2d'), cover = patch.getContext('2d');
 let known, history, particles = [], pivot = null, started = -Infinity;
 const fallStart = 180, fallEnd = 850, fadeEnd = 1330;
 const revealAt = 1500;

 function reset() {
  started = -Infinity;
  particles = [];
 }

 function remember(video, mask) {
  const w = 240, h = Math.max(1,Math.round(w*video.videoHeight/video.videoWidth));
  if (!history || sample.height!==h) {
   sample.width=background.width=w;
   sample.height=background.height=h;
   history=read.createImageData(w,h);
   known=new Uint8Array(w*h);
  }
  read.drawImage(video,0,0,w,h);
  const pixels=read.getImageData(0,0,w,h).data;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
   const mx=Math.min(mask.width-1,Math.floor((x+.5)*mask.width/w));
   const my=Math.min(mask.height-1,Math.floor((y+.5)*mask.height/h));
   if(mask.bytes[my*mask.width+mx]>38) continue;
   const i=y*w+x, offset=i*4;
   known[i]=1;
   history.data[offset]=pixels[offset];
   history.data[offset+1]=pixels[offset+1];
   history.data[offset+2]=pixels[offset+2];
   history.data[offset+3]=255;
  }
 }

 function fillBackground() {
  // Propagate nearby colors only into pixels the camera has never seen unobstructed.
  const w=background.width,h=background.height,pixels=paint.createImageData(w,h);
  pixels.data.set(history.data);
  const visited=known.slice(), queue=new Int32Array(w*h);
  let head=0, tail=0;
  for(let i=0;i<visited.length;i++) if(visited[i]) queue[tail++]=i;
  function spread(from,to) {
   if(visited[to]) return;
   visited[to]=1;
   queue[tail++]=to;
   pixels.data.set(pixels.data.subarray(from*4,from*4+4),to*4);
  }
  while(head<tail) {
   const i=queue[head++];
   if(i%w) spread(i,i-1);
   if(i%w<w-1) spread(i,i+1);
   if(i>=w) spread(i,i-w);
   if(i+w<visited.length) spread(i,i+w);
  }
  if(tail) paint.putImageData(pixels,0,0);
  else {paint.fillStyle='#26312e';paint.fillRect(0,0,w,h);}
 }

 function enter(video, silhouette, mask, person, now) {
  started=now;
  fillBackground();
  cutout.width=video.videoWidth;
  cutout.height=video.videoHeight;
  freeze.drawImage(video,0,0);
  freeze.globalCompositeOperation='source-atop';
  freeze.fillStyle='rgba(239,33,45,.62)';
  freeze.fillRect(0,0,cutout.width,cutout.height);
  freeze.globalCompositeOperation='destination-in';
  freeze.drawImage(silhouette,0,0,cutout.width,cutout.height);
  freeze.globalCompositeOperation='source-over';

  let top=mask.height-1, bottom=0;
  for(let row=0;row<mask.height;row++) {
   let count=0;
   for(let col=0;col<mask.width;col++) {
    if(mask.bytes[row*mask.width+col]>170) count++;
   }
   if(count>Math.max(3,mask.width*.025)) {
    top=Math.min(top,row);
    bottom=row;
   }
  }
  const headY=Math.min(person.y,top/mask.height);
  const feetY=Math.max(person.y,bottom/mask.height);
  pivot={x:1-person.x,y:headY+(feetY-headY)*.58,drop:(feetY-headY)*.22};
  particles=Array.from({length:28},()=>({
   x:person.x+(Math.random()-.5)*.11,
   y:headY+Math.random()*.075,
   size:5+Math.random()*12,
   drift:.10+Math.random()*.18,
   lift:.09+Math.random()*.13,
   delay:.46+Math.random()*.20,
  }));
 }

 function composite(ctx,silhouette,x,y,w,h,now) {
  const elapsed=now-started;
  patch.width=background.width;
  patch.height=background.height;
  cover.drawImage(background,0,0);
  cover.globalCompositeOperation='destination-in';
  cover.drawImage(silhouette,0,0,patch.width,patch.height);
  cover.globalCompositeOperation='source-over';
  ctx.drawImage(patch,x,y,w,h);
  const progress=Math.max(0,Math.min(1,(elapsed-fallStart)/(fallEnd-fallStart)));
  const rotation=progress*progress;
  const fade=Math.max(0,1-Math.max(0,elapsed-fallEnd-90)/(fadeEnd-fallEnd-90));
  if(fade>0) {
   const pivotX=x+pivot.x*w, pivotY=y+pivot.y*h;
   ctx.save();
   ctx.globalAlpha=fade;
   // The camera context is mirrored, so negative rotation falls to screen-right.
   ctx.translate(pivotX-w*.045*rotation,pivotY+pivot.drop*h*rotation);
   ctx.rotate(-Math.PI/2*rotation);
   ctx.drawImage(cutout,x-pivotX,y-pivotY,w,h);
   ctx.restore();
  }
 }

 function drawPixels(ctx,x,y,w,h,now) {
  ctx.save();
  ctx.fillStyle='#100f13';
  for (const pixel of particles) {
   const t=(now-started)/1000-pixel.delay;
   if(t<0||t>1.15) continue;
   const px=x+(pixel.x+pixel.drift*t)*w;
   const py=y+(pixel.y-pixel.lift*Math.sin(Math.PI*Math.min(1,t))+.29*t*t)*h;
   ctx.globalAlpha=Math.min(1,Math.max(0,(1.15-t)*4));
   ctx.fillRect(Math.round(px),Math.round(py),pixel.size,pixel.size);
  }
  ctx.restore();
 }

 return {
  remember,enter,composite,drawPixels,reset,
  active:()=>Number.isFinite(started),
  showDialog:now=>now-started>=revealAt,
  clear:()=>{reset();history=null;known=null;},
 };
}
