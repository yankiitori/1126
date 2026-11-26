const $ = (id) => document.getElementById(id);
const canvas = $('water'), overlay = $('markers'), ctx = overlay.getContext('2d'), video = $('camera');
const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
const start = $('start'), status = $('status');
let worker, stream, running = false, busy = false, session = 0, strength = 1.3, showTips = true, hands = [], previous = new Map(), lastDetection = 0, lastVideoTime = -1;
let width = innerWidth, height = innerHeight, sourceScale = [1, 1];
const SIZE = 224, length = SIZE * SIZE;
let current = new Float32Array(length), past = new Float32Array(length), next = new Float32Array(length);
const pixels = new Uint8Array(length * 4);
const stars = [], reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let starBudget = 18, lastStarTime = performance.now();
function sparkle(x,y,energy) {
 if(x<0||x>1||y<0||y>1)return;
 const now=performance.now();
 starBudget=Math.min(18,starBudget+(now-lastStarTime)*.1);lastStarTime=now;
 const count=energy>=.2?Math.ceil(energy*7):(Math.random()<energy*5?1:0);
 for(let i=0;i<count&&starBudget>=1&&stars.length<220;i++) {
  const angle=Math.random()*Math.PI*2,speed=16+Math.random()*46;
  stars.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-14,age:0,life:.65+Math.random()*.65,size:2+Math.random()*2.6,angle:Math.random()*Math.PI,spin:(Math.random()-.5)*1.6,warm:Math.random()>.45});
  starBudget--;
 }
}
function drawStars(delta) {
 ctx.save();ctx.globalCompositeOperation='lighter';
 for(let i=stars.length-1;i>=0;i--) {
  const star=stars[i];star.age+=delta;
  if(star.age>=star.life){stars.splice(i,1);continue;}
  const progress=star.age/star.life;
  if(!reducedMotion){star.x+=star.vx*delta/width;star.y+=star.vy*delta/height;star.vy+=14*delta;star.angle+=star.spin*delta;}
  const alpha=Math.min(1,progress*12)*(1-progress)**1.5,size=star.size*(1-progress*.4);
  ctx.save();ctx.translate(star.x*width,star.y*height);ctx.rotate(star.angle);
  ctx.globalAlpha=alpha;ctx.fillStyle=star.warm?'#fff0bc':'#d0fff0';ctx.shadowColor=star.warm?'#ffe29b':'#b6ffe1';ctx.shadowBlur=7;
  ctx.beginPath();
  for(let point=0;point<10;point++){const angle=-Math.PI/2+point*Math.PI/5,radius=point%2?size*.4:size;const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;if(point===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  ctx.closePath();ctx.fill();ctx.restore();
 }
 ctx.restore();
}
const vertex = `attribute vec2 position; varying vec2 uv; void main(){ uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }`;
const fragment = `precision highp float;
varying vec2 uv; uniform sampler2D image, surface; uniform vec2 resolution, sourceScale; uniform float time, live;
float wave(vec2 p){return (texture2D(surface,clamp(p,vec2(.002),vec2(.998))).r-.5)*2.;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
vec3 pool(vec2 p){
 vec2 q=p*vec2(resolution.x/resolution.y,1.); float t=time*.075;
 float n=noise(q*3.+vec2(t,-t));
 vec3 color=mix(vec3(.018,.065,.075),vec3(.10,.25,.23),smoothstep(-.1,1.5,q.x+n*.4));
 float caustic=0.;
 for(int i=0;i<3;i++){q=mat2(.82,.57,-.57,.82)*q*1.7;float s=sin(q.x*8.+sin(q.y*6.+t)+t)*sin(q.y*7.-t); caustic+=pow(1.-abs(s),22.)*.14;}
 color+=caustic*vec3(.21,.36,.28)*smoothstep(.05,.95,p.x);
 color+=vec3(.11,.18,.12)*exp(-length((p-vec2(.77,.68))*vec2(1.,1.8))*3.);
 return color;
}
void main(){
 vec2 d=vec2(1./224.,0.); vec2 normal=vec2(wave(uv+d.xy)-wave(uv-d.xy),wave(uv+d.yx)-wave(uv-d.yx));
 vec2 drift=vec2(sin(uv.y*23.+time*.4),cos(uv.x*19.+time*.35))*.0007;
 vec2 p=clamp(uv+normal*.18+drift,vec2(.001),vec2(.999));
 vec2 cameraUV=(p-.5)*sourceScale+.5; cameraUV.x=1.-cameraUV.x;
 vec3 base=live>.5?texture2D(image,cameraUV).rgb:pool(p);
 base=mix(base,base*vec3(.88,1.01,.98),.24*live);
 vec3 normal3=normalize(vec3(-normal*5.,1.));
 float light=dot(normal3,normalize(vec3(-.5,.7,1.)));
 base+=vec3(.66,.88,.79)*(light-.79)*.48;
 base+=pow(max(0.,dot(reflect(normalize(vec3(.5,-.7,-1.)),normal3),vec3(0.,0.,1.))),48.)*.22;
 float vignette=1.-.24*dot(uv-.5,uv-.5); gl_FragColor=vec4(base*vignette,1.);
}`;

function shader(type, text) {
 const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader);
 if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
 return shader;
}
let program, waveTexture, videoTexture, uniforms;
function initGL() {
 program = gl.createProgram(); gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program);
 if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
 const attribute = gl.getAttribLocation(program, 'position'); gl.enableVertexAttribArray(attribute); gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
 function texture(unit) { gl.activeTexture(gl.TEXTURE0 + unit); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255])); return t; }
 videoTexture=texture(0); waveTexture=texture(1);
 uniforms=Object.fromEntries(['image','surface','resolution','sourceScale','time','live'].map(k=>[k,gl.getUniformLocation(program,k)]));
 gl.uniform1i(uniforms.image,0); gl.uniform1i(uniforms.surface,1);
}
function resize() {
 width=innerWidth; height=innerHeight;
 const ratio=Math.min(devicePixelRatio||1,1.75); canvas.width=Math.round(width*ratio); canvas.height=Math.round(height*ratio); overlay.width=canvas.width; overlay.height=canvas.height; ctx.setTransform(ratio,0,0,ratio,0,0);
 if(gl) gl.viewport(0,0,canvas.width,canvas.height);
 const aspect=width/height, source=video.videoWidth/video.videoHeight||aspect;
 sourceScale=aspect>source?[1,source/aspect]:[aspect/source,1];
}
// A damped 2D wave equation: disturbances propagate and interfere after contact ends.
function step() {
 for(let y=1;y<SIZE-1;y++) for(let x=1;x<SIZE-1;x++) {
  const i=y*SIZE+x;
  const lap=current[i-1]+current[i+1]+current[i-SIZE]+current[i+SIZE]-4*current[i];
  const edge=Math.min(x,y,SIZE-1-x,SIZE-1-y);
  const damp=edge<9?.90+edge*.01:.991;
  next[i]=Math.max(-.95,Math.min(.95,(2*current[i]-past[i]+.46*lap)*damp));
 }
 const tmp=past; past=current; current=next; next=tmp;
}
function splat(x,y,energy=.15,radius=2.8) {
 sparkle(x,y,energy);
 const cx=x*SIZE,cy=(1-y)*SIZE;
 for(let yy=Math.max(1,Math.floor(cy-radius*2));yy<Math.min(SIZE-1,cy+radius*2);yy++) for(let xx=Math.max(1,Math.floor(cx-radius*2));xx<Math.min(SIZE-1,cx+radius*2);xx++) {
  const d=((xx-cx)**2+(yy-cy)**2)/(radius*radius);
  if(d<4) current[yy*SIZE+xx]=Math.max(-.95,Math.min(.95,current[yy*SIZE+xx]+Math.exp(-d*1.5)*energy*strength));
 }
}
function stroke(a,b) {
 const distance=Math.hypot((b.x-a.x)*width,(b.y-a.y)*height), count=Math.max(1,Math.min(24,Math.ceil(distance/9)));
 for(let i=1;i<=count;i++) splat(a.x+(b.x-a.x)*i/count,a.y+(b.y-a.y)*i/count,Math.min(.23,.035+distance*.002)/Math.sqrt(count),2.4);
}
function showError(message) { $('error').textContent=message; $('error').hidden=false; }
function setStatus(message,live=false) { status.textContent=message; $('status-dot').classList.toggle('live',live); }
function release() {
 session++; running=false; busy=false;
 stream?.getTracks().forEach(t=>t.stop()); stream=null; video.srcObject=null;
 worker?.terminate(); worker=null; hands=[]; previous.clear(); lastVideoTime=-1;
 document.body.classList.remove('active'); $('welcome').hidden=false; $('live-hint').hidden=true; $('stop').hidden=true;
 $('hand-count').textContent='00'; $('tip-count').textContent='0 / 10 FINGERTIPS';
 start.disabled=false; $('start-label').textContent='카메라 시작하기'; setStatus('카메라 대기 중');
}
function modelWorker() {
 return new Promise((resolve,reject)=>{
  worker=new Worker(new URL('./tracking-worker.js',import.meta.url));
  const timeout=setTimeout(()=>reject(new Error('모델 로딩 시간이 초과되었습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.')),60000);
  worker.onerror=()=>{clearTimeout(timeout);reject(new Error('손 인식 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.'));if(running){release();showError('손 인식 모듈이 중단되었습니다. 카메라를 다시 시작해 주세요.');}};
  worker.onmessage=({data})=>{
   if(data.type==='ready'){clearTimeout(timeout);resolve();}
   if(data.type==='error'){console.error('Hand tracking:',data.details||data.message);clearTimeout(timeout);reject(new Error(data.message));if(running){release();showError(data.message);}}
   if(data.type==='result'){busy=false;updateHands(data);}
  };
 });
}
async function activate() {
 if(!gl){showError('이 브라우저에서 WebGL을 사용할 수 없습니다. WebGL을 지원하는 브라우저에서 열어 주세요.');return;}
 if(!navigator.mediaDevices?.getUserMedia){showError('카메라는 HTTPS 또는 localhost에서 사용할 수 있습니다. 안전한 주소로 접속해 주세요.');return;}
 const id=++session; start.disabled=true; $('error').hidden=true; $('start-label').textContent='카메라 연결 중…'; setStatus('카메라 연결 중');
 try {
  const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});
  if(id!==session){camera.getTracks().forEach(t=>t.stop());return;}
  stream=camera; video.srcObject=stream; await video.play();
  $('start-label').textContent='손 인식 준비 중…'; setStatus('손 인식 모델 불러오는 중');
  await modelWorker(); if(id!==session)return;
  resize(); running=true; lastDetection=0; $('welcome').hidden=true; $('live-hint').hidden=false; $('stop').hidden=false; document.body.classList.add('active');setStatus('손을 보여 주세요',true);
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(running){release();showError('카메라 연결이 종료되었습니다. 다시 시작해 주세요.');}});
 } catch(error) {
  if(id!==session)return; release();
  const messages={NotAllowedError:'카메라 권한이 필요합니다. 브라우저 주소창의 카메라 권한을 허용한 뒤 다시 시작해 주세요.',NotFoundError:'연결된 카메라를 찾지 못했습니다. 카메라를 연결한 뒤 다시 시도해 주세요.',NotReadableError:'카메라를 열 수 없습니다. 다른 앱에서 사용 중인지 확인해 주세요.'};
  showError(messages[error.name]||error.message||'카메라를 시작하지 못했습니다. 다시 시도해 주세요.');
 }
}
function updateHands(data) {
 if(!running)return;
 const nextPrevious=new Map();
 hands=data.hands.map(hand=>({label:hand.label,tips:hand.tips.map((p,i)=>{
  const key=hand.label+i,old=previous.get(key);
  let x=((1-p.x)-.5)/sourceScale[0]+.5,y=(p.y-.5)/sourceScale[1]+.5;
  if(old&&Math.hypot(x-old.x,y-old.y)<.25){x=old.x+(x-old.x)*.7;y=old.y+(y-old.y)*.7;}
  const tip={x,y};
  if(x>=0&&x<=1&&y>=0&&y<=1){if(old&&Math.hypot(x-old.x,y-old.y)<.25)stroke(old,tip);else splat(x,y,.22);}
  nextPrevious.set(key,tip);return tip;
 })}));
 previous=nextPrevious;
 $('hand-count').textContent=String(hands.length).padStart(2,'0'); $('tip-count').textContent=`${hands.length*5} / 10 FINGERTIPS`;
 setStatus(hands.length?`${hands.length}개의 손 · ${hands.length*5}개의 손끝 인식 중`:'손을 보여 주세요',true);
 $('live-hint').hidden=hands.length>0;
}
async function detect(now) {
 if(!running||busy||document.hidden||video.readyState<2||now-lastDetection<45||video.currentTime===lastVideoTime)return;
 busy=true;lastDetection=now;lastVideoTime=video.currentTime;
 const id=session;
 try { const bitmap=await createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.max(1,Math.round(640*video.videoHeight/video.videoWidth))});
  if(id!==session||!worker){bitmap.close();return;}
  worker.postMessage({type:'frame',bitmap,time:now},[bitmap]);
 }catch{if(id===session){busy=false;release();showError('카메라 프레임을 처리하지 못했습니다. 카메라를 다시 시작해 주세요.');}}
}
let lastFrame=0,accumulator=0;
function frame(now) {
 requestAnimationFrame(frame);
 if(document.hidden)return;
 const delta=Math.min((now-lastFrame)/1000,.06);lastFrame=now;accumulator+=delta;
 while(accumulator>=1/60){step();accumulator-=1/60;}
 for(let i=0;i<length;i++){const value=Math.round((current[i]*.5+.5)*255);pixels[i*4]=value;pixels[i*4+1]=value;pixels[i*4+2]=value;pixels[i*4+3]=255;}
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,waveTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SIZE,SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,videoTexture);
 if(running&&video.readyState>=2){gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);}
 gl.uniform2f(uniforms.resolution,width,height);gl.uniform2fv(uniforms.sourceScale,sourceScale);gl.uniform1f(uniforms.time,now/1000);gl.uniform1f(uniforms.live,running?1:0);gl.drawArrays(gl.TRIANGLES,0,6);
 ctx.clearRect(0,0,width,height);
 drawStars(delta);
 if(showTips&&running) for(const hand of hands) for(const p of hand.tips){const x=p.x*width,y=p.y*height;ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.strokeStyle='#d7ffe6aa';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fillStyle='#e1ffeb';ctx.fill();}
 detect(now);
}
const pointers=new Map();
document.addEventListener('pointermove',e=>{
 if(e.target.closest('header,footer,button,input,aside,a')){pointers.delete(e.pointerId);return;}
 const p={x:e.clientX/width,y:e.clientY/height},old=pointers.get(e.pointerId);
 if(old)stroke(old,p);else splat(p.x,p.y,.13);pointers.set(e.pointerId,p);
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('header,footer,button,input,aside,a'))splat(e.clientX/width,e.clientY/height,.5,4);});
document.addEventListener('pointerup',e=>pointers.delete(e.pointerId));
document.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
document.documentElement.style.touchAction='none';
start.addEventListener('click',activate);$('stop').addEventListener('click',release);
$('strength').addEventListener('input',e=>{strength=Number(e.target.value);$('strength-value').value=strength.toFixed(1);});
$('tracking').addEventListener('click',()=>{showTips=!showTips;$('tracking').setAttribute('aria-pressed',String(showTips));});
function toggleHelp(value){$('help').hidden=!value;$('info').setAttribute('aria-expanded',String(value));if(value)$('close-help').focus();else $('info').focus();}
$('info').addEventListener('click',()=>toggleHelp($('help').hidden));$('close-help').addEventListener('click',()=>toggleHelp(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('help').hidden)toggleHelp(false);});
window.addEventListener('resize',resize);window.addEventListener('pagehide',release);
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();if(document.hidden){stars.length=0;hands=[];previous.clear();$('hand-count').textContent='00';$('tip-count').textContent='0 / 10 FINGERTIPS';}});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();release();showError('그래픽 연결이 중단되었습니다. 페이지를 새로고침해 주세요.');});
try {if(!gl)throw new Error('WebGL을 지원하는 브라우저가 필요합니다.');initGL();resize();splat(.72,.47,.5,5);requestAnimationFrame(frame);} catch(error){start.disabled=true;showError(error.message);}
