import {buildTools} from './mine-tools.js';
import {createRoundEffect} from './mine-round.js?v=4';

const $ = id => document.getElementById(id);
const video = $('camera'), view = $('view'), ctx = view.getContext('2d', {alpha:false});
const maskCanvas = document.createElement('canvas'), maskContext = maskCanvas.getContext('2d');
const lightCanvas = document.createElement('canvas'), lightContext = lightCanvas.getContext('2d');
const round = createRoundEffect();
let hits = 0;
const slots = [...document.querySelectorAll('[data-tool]')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer, scene, camera, grip, items;
let worker, stream, run = 0, busy = false, ready = false, animation;
let selection = 0, mask, person, maskTime = -Infinity, lastFrame = -1, lastRequest = -Infinity;
let swing = -Infinity, hit = -Infinity, aimOffset = 0;

async function initTools() {
 if (renderer) return;
 const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');
 renderer = new THREE.WebGLRenderer({canvas:$('tool'),alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
 scene = new THREE.Scene();
 camera = new THREE.PerspectiveCamera(42,1,.1,150);
 camera.position.z = 42;
 const {items:models,hand} = buildTools(THREE);
 items = models;
 grip = new THREE.Group();
 grip.add(hand,...items);
 scene.add(grip,new THREE.HemisphereLight(0xfff7df,0x527778,2.1));
 const key = new THREE.DirectionalLight(0xfff5d9,2.4);
 key.position.set(-5,12,20);
 scene.add(key);
 select(selection);
}

function resize() {
 if (!renderer) return;
 const w = innerWidth, h = innerHeight, scale = Math.min(devicePixelRatio,1.5);
 view.width = Math.round(w*scale);
 view.height = Math.round(h*scale);
 renderer.setSize(w,h,false);
 camera.aspect = w/h;
 camera.updateProjectionMatrix();
}

function select(index) {
 selection = index;
 slots.forEach((slot,i) => slot.setAttribute('aria-pressed',String(i===index)));
 items?.forEach((item,i) => {item.visible=i===index;});
 swing = hit = -Infinity;
 $('aim').classList.remove('hit');
 $('hint').textContent = index===2 ? '횃불 · 사람 주변을 밝힙니다' : '가운데 십자선을 맞추고 화면을 눌러 보세요';
 $('aim').setAttribute('aria-label',index===2?'횃불 장착 중':'선택한 도구 휘두르기');
}

function updateMask(data, now) {
 const {width,height,bytes} = data;
 mask = data;
 maskTime = now;
 if (maskCanvas.width!==width || maskCanvas.height!==height) {
  maskCanvas.width = lightCanvas.width = width;
  maskCanvas.height = lightCanvas.height = height;
 }
 const red = maskContext.createImageData(width,height);
 const light = lightContext.createImageData(width,height);
 let sum = 0, x = 0, y = 0;
 for (let i=0;i<bytes.length;i++) {
  const confidence = bytes[i]/255;
  const alpha = Math.max(0,Math.min(1,(confidence-.52)/.22));
  const offset = i*4;
  red.data.set([252,44,54,alpha*255],offset);
  light.data.set([255,170,68,alpha*210],offset);
  if (confidence>.65) {sum++;x+=i%width;y+=Math.floor(i/width);}
 }
 person = sum > bytes.length*.006 ? {x:1-x/sum/(width-1),y:y/sum/(height-1)} : null;
 maskContext.putImageData(red,0,0);
 lightContext.putImageData(light,0,0);
 if (!round.active()) round.remember(video,data);
}

function onTarget(now) {
 if (!mask || !person || now-maskTime>450) return false;
 const {width,height,bytes} = mask;
 return bytes[Math.floor(height/2)*width+Math.floor(width/2)]>=145;
}

function attack(event) {
 if (!ready || selection===2 || round.active()) return;
 const now = performance.now();
 if (now-swing<300) return;
 aimOffset = event.detail ? Math.max(-1,Math.min(1,(event.clientX/innerWidth-.5)*2)) : 0;
 swing = now;
 if (!onTarget(now)) return;
 hit = now;
 hits++;
 $('hits').value = hits + ' / 5';
 if (hits===5) round.enter(video,maskCanvas,mask,person,now);
}

async function requestMask(now, token) {
 if(busy || now-lastRequest<70 || video.currentTime===lastFrame) return;
 busy=true;
 lastFrame=video.currentTime;
 lastRequest=now;
 try {
  const bitmap=await createImageBitmap(video,{resizeWidth:480,resizeHeight:Math.round(480*video.videoHeight/video.videoWidth)});
  if(token!==run){bitmap.close();return;}
  worker.postMessage({bitmap,time:now},[bitmap]);
 } catch(error) {if(token===run) fail('카메라 영상을 읽지 못했습니다.',error);}
}

function drawCamera(now) {
 const w=view.width,h=view.height;
 const cover=Math.max(w/video.videoWidth,h/video.videoHeight);
 const vw=video.videoWidth*cover,vh=video.videoHeight*cover;
 const x=(w-vw)/2,y=(h-vh)/2;
 const fresh=now-maskTime<450;
 ctx.save();
 ctx.translate(w,0);
 ctx.scale(-1,1);
 ctx.drawImage(video,x,y,vw,vh);
 if (round.active()) round.composite(ctx,maskCanvas,x,y,vw,vh,now);
 else if (fresh && now-hit<205) {
  ctx.globalAlpha=.63*Math.max(0,1-(now-hit)/205);
  ctx.drawImage(maskCanvas,x,y,vw,vh);
 }
 if (!round.active() && fresh && selection===2 && person) {
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=.32;
  ctx.drawImage(lightCanvas,x,y,vw,vh);
 }
 ctx.restore();
 if (round.active() && !reducedMotion) round.drawPixels(ctx,x,y,vw,vh,now);
 if (!round.active() && fresh && selection===2 && person) {
  const flicker=reducedMotion ? 1 : .94+.04*Math.sin(now/95)+.02*Math.sin(now/43);
  const px=x+vw*person.x,py=y+vh*person.y, radius=Math.min(w,h)*.55;
  const glow=ctx.createRadialGradient(px,py,0,px,py,radius);
  glow.addColorStop(0,`rgba(255,195,107,${.32*flicker})`);
  glow.addColorStop(.46,`rgba(255,148,53,${.16*flicker})`);
  glow.addColorStop(1,'rgba(255,132,42,0)');
  ctx.save();ctx.globalCompositeOperation='screen';ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);ctx.restore();
 }
}

function frame(now) {
 if (!ready) return;
 if (round.active() && round.showDialog(now) && $('game-over').hidden) {
  $('game-over').hidden=false;
  $('aim').disabled=true;
  $('respawn').focus({preventScroll:true});
 }
 if (video.readyState>=2) {
  drawCamera(now);
  requestMask(now,run);
 }
 const p=Math.max(0,Math.min(1,(now-swing)/340));
 const sweep=reducedMotion ? .28*Math.sin(Math.PI*p) : Math.sin(Math.PI*Math.pow(p,.69));
 const bob=reducedMotion ? 0 : Math.sin(now/540)*.15;
 const edge=42*Math.tan(camera.fov*Math.PI/360);
 const reach=edge*camera.aspect;
 const size=Math.min(1,Math.max(.51,camera.aspect*.9));
 grip.scale.setScalar(size);
 grip.position.set(reach*(.60-sweep*(.49-aimOffset*.12)),-edge*.76+bob-sweep*edge*.11,sweep*5);
 grip.rotation.set(-.25-.72*sweep,-.49+.9*sweep,.42+(selection===1?-.13:0)+1.34*sweep);
 renderer.render(scene,camera);
 $('aim').classList.toggle('hit',now-hit<205 && !round.active());
 animation=requestAnimationFrame(frame);
}

function resetRound() {
 hits=0;
 hit=swing=-Infinity;
 round.reset();
 $('hits').value='0 / 5';
 $('game-over').hidden=true;
 $('aim').disabled=false;
}

function stop() {
 resetRound();
 round.clear();
 run++;
 ready=busy=false;
 cancelAnimationFrame(animation);
 stream?.getTracks().forEach(track=>track.stop());
 stream=null;
 video.srcObject=null;
 worker?.terminate();
 worker=null;
 mask=person=null;
 maskTime=lastRequest=swing=hit=-Infinity;
 lastFrame=-1;
 ctx.clearRect(0,0,view.width,view.height);
 renderer?.clear();
 $('hud').hidden=$('stop').hidden=true;
 $('intro').hidden=false;
 $('start').disabled=false;
 $('start').textContent='카메라 시작하기';
}

function fail(message,error) {
 console.error('MineCraft:',error);
 stop();
 $('error').textContent=message;
 $('error').hidden=false;
}

$('start').onclick=async()=>{
 const token=++run;
 $('error').hidden=true;
 $('start').textContent='카메라와 도구 준비 중…';
 $('start').disabled=true;
 $('stop').hidden=false;
 try {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('카메라를 사용하려면 HTTPS 주소로 접속해 주세요.');
  const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}}});
  if (token!==run) {media.getTracks().forEach(track=>track.stop());return;}
  stream=media;
  video.srcObject=media;
  await video.play();
  await initTools();
  if (token!==run) return;
  $('start').textContent='사람 윤곽 인식 준비 중…';
  worker=new Worker(new URL('./mine-worker.js',import.meta.url));
  worker.onmessage=({data})=>{
   if (token!==run) return;
   if (data.type==='ready') {
    ready=true;
    resize();
    $('intro').hidden=true;
    $('hud').hidden=false;
    animation=requestAnimationFrame(frame);
   } else if (data.type==='mask') {
    busy=false;
    updateMask(data,performance.now());
   } else if (data.type==='error') {
    fail('사람 윤곽 인식을 시작하거나 계속할 수 없습니다. 다시 시도해 주세요.',data.details);
   }
  };
  worker.onerror=error=>{if(token===run) fail('사람 윤곽 인식을 불러오지 못했습니다.',error.message);};
 } catch(error) {
  if (token===run) fail(error.name==='NotAllowedError'?'카메라 접근을 허용한 뒤 다시 시작해 주세요.':error.message,error);
 }
};
slots.forEach((slot,index)=>{slot.onclick=()=>{if(!round.active()) select(index);};});
$('aim').onclick=attack;
$('respawn').onclick=()=>{
 if (!round.active() || $('game-over').hidden) return;
 resetRound();
 if (video.readyState>=2) drawCamera(performance.now());
 $('aim').focus({preventScroll:true});
};
$('stop').onclick=stop;
addEventListener('keydown',event=>{if(ready && !round.active() && /^[123]$/.test(event.key)) select(Number(event.key)-1);});
addEventListener('resize',resize);
addEventListener('pagehide',stop);
