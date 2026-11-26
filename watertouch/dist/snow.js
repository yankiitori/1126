import {BodySurface,SnowPhysics} from './snow-physics.js';
const $=id=>document.getElementById(id),video=$('snow-camera'),canvas=$('snow-scene'),ctx=canvas.getContext('2d',{alpha:false}),fog=$('snow-fog'),fctx=fog.getContext('2d'),mask=document.createElement('canvas'),mctx=mask.getContext('2d');
const surface=new BodySurface(innerWidth,innerHeight),physics=new SnowPhysics(surface);
let width=innerWidth,height=innerHeight,ratio=1,scale=[1,1],running=false,worker,stream,session=0,busy=false,lastInference=0,lastVideo=-1,lastResult=0,tips=[],previousTips=new Map(),mouth=null,density=1,lastFrame=performance.now(),accumulator=0,fogLife=0;
const pointerPositions=new Map(),clouds=Array.from({length:4},(_,i)=>({id:i,x:0,y:0,r:0,until:0,spawn:0,touching:new Set(),phase:i*1.8}));
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function status(text,live=false){$('snow-status').textContent=text;$('snow-dot').classList.toggle('live',live);}
function error(text){$('snow-error').textContent=text;$('snow-error').hidden=false;}
function project(p){return{x:((1-p.x-.5)/scale[0]+.5)*width,y:((p.y-.5)/scale[1]+.5)*height};}
function resize(){
 const oldWidth=width,oldHeight=height;width=innerWidth;height=innerHeight;ratio=Math.min(devicePixelRatio||1,1.5);
 canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
 mask.width=fog.width=Math.min(640,width);mask.height=fog.height=Math.round(mask.width*height/width);
 for(const p of physics.particles){p.x*=width/oldWidth;p.y*=height/oldHeight;}
 surface.resize(width,height);previousTips.clear();pointerPositions.clear();fogLife=0;
 const a=width/height,b=video.videoWidth/video.videoHeight||a;scale=a>b?[1,b/a]:[a/b,1];
}
function camera(context,w,h){
 if(!running||video.readyState<2)return;
 const sw=video.videoWidth,sh=video.videoHeight,cw=sw*scale[0],ch=sh*scale[1];
 context.save();context.translate(w,0);context.scale(-1,1);context.drawImage(video,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,w,h);context.restore();
}
function cloudHit(c,p){return ((p.x-c.x)/(c.r*1.48))**2+((p.y-c.y)/(c.r*.63))**2<1;}
function trigger(c){const now=performance.now();c.until=Math.min(now+22000,Math.max(now,c.until)+10000);c.spawn+=12;status('구름에서 눈이 내리고 있어요',running);}
for(const c of clouds){
 const button=document.createElement('button');button.className='cloud-touch';button.setAttribute('aria-label',`${c.id+1}번 구름에서 눈 내리기`);button.style.cssText='position:fixed;z-index:2;border:0;background:transparent;border-radius:50%;color:transparent;cursor:pointer';button.textContent='눈 내리기';button.addEventListener('click',()=>trigger(c));document.body.append(button);c.button=button;
}
function cloudContacts(){
 for(const c of clouds){const touching=new Set();for(const tip of tips){if(cloudHit(c,tip)){touching.add(tip.id);if(!c.touching.has(tip.id))trigger(c);}}c.touching=touching;}
}
function wipe(from,to){
 const sx=mask.width/width,sy=mask.height/height;
 mctx.save();mctx.globalCompositeOperation='destination-out';mctx.strokeStyle='#000';mctx.fillStyle='#000';mctx.lineWidth=Math.max(13,Math.min(30,width*.045))*sx;mctx.lineCap='round';mctx.lineJoin='round';mctx.beginPath();mctx.moveTo(from.x*sx,from.y*sy);mctx.lineTo(to.x*sx,to.y*sy);mctx.stroke();mctx.beginPath();mctx.arc(to.x*sx,to.y*sy,mctx.lineWidth/2,0,Math.PI*2);mctx.fill();mctx.restore();
}
function update(data){
 if(!running)return;busy=false;lastResult=performance.now();
 const next=new Map();tips=data.tips.map(tip=>{
  const p=project(tip),old=previousTips.get(tip.id);
  if(old&&Math.hypot(old.x-p.x,old.y-p.y)<width*.3){p.x=old.x+(p.x-old.x)*.75;p.y=old.y+(p.y-old.y)*.75;wipe(old,p);}else wipe(p,p);
  next.set(tip.id,p);return{...p,id:tip.id};
 });previousTips=next;mouth=data.mouth?{...project(data.mouth),open:data.mouth.open,width:data.mouth.width/scale[0]*width}:null;
 if(data.mask){surface.update(data.mask.bytes,data.mask.width,data.mask.height,scale,lastResult);$('snow-body-status').textContent=surface.present?'사람 윤곽 인식 중':'몸을 카메라 안에 보여 주세요';}
 $('snow-mouth-status').textContent=mouth?.open?'입김이 피어나고 있어요':'입을 벌려 입김을 만들어 보세요';
 cloudContacts();
}
function initializeWorker(){
 return new Promise((resolve,reject)=>{
  worker=new Worker(new URL('./snow-worker.js',import.meta.url));const timeout=setTimeout(()=>reject(new Error('모델 준비 시간이 초과되었습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.')),120000);
  const fail=message=>{clearTimeout(timeout);reject(new Error(message));if(running){stop();error(message);}};
  worker.onerror=()=>fail('인식 모듈을 실행하지 못했습니다. 최신 브라우저에서 다시 시도해 주세요.');
  worker.onmessage=({data})=>{if(data.type==='loading'){status(data.message);$('snow-start-label').textContent=data.message;}if(data.type==='ready'){clearTimeout(timeout);resolve();}if(data.type==='error'){console.error('Snow tracking:',data.details);fail(data.message);}if(data.type==='result')update(data);};
 });
}
async function start(){
 if(!navigator.mediaDevices?.getUserMedia){error('카메라는 HTTPS 또는 localhost에서 사용할 수 있습니다.');return;}
 const id=++session;$('snow-start').disabled=true;$('snow-error').hidden=true;$('snow-start-label').textContent='카메라 연결 중…';status('카메라 연결 중');
 try{
  const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});
  if(id!==session){camera.getTracks().forEach(t=>t.stop());return;}
  stream=camera;video.srcObject=camera;await video.play();await initializeWorker();if(id!==session)return;
  running=true;lastVideo=-1;lastInference=0;lastResult=performance.now();resize();$('snow-welcome').hidden=true;$('snow-hint').hidden=false;$('snow-stop').hidden=false;status('검지로 구름을 찔러 보세요',true);
  camera.getVideoTracks()[0].addEventListener('ended',()=>{if(running){stop();error('카메라 연결이 종료되었습니다. 다시 시작해 주세요.');}});
 }catch(e){if(id!==session)return;stop();error(({NotAllowedError:'브라우저에서 카메라 권한을 허용한 뒤 다시 시작해 주세요.',NotFoundError:'연결된 카메라를 찾지 못했습니다.',NotReadableError:'카메라를 열 수 없습니다. 다른 앱에서 사용 중인지 확인해 주세요.'})[e.name]||e.message);}
}
function reset(){physics.particles.length=0;for(const c of clouds){c.until=0;c.spawn=0;}mctx.clearRect(0,0,mask.width,mask.height);fogLife=0;}
function stop(){
 session++;running=false;busy=false;stream?.getTracks().forEach(t=>t.stop());stream=null;worker?.terminate();worker=null;video.srcObject=null;tips=[];mouth=null;previousTips.clear();surface.present=false;reset();
 $('snow-start').disabled=false;$('snow-start-label').textContent='카메라 시작하기';$('snow-welcome').hidden=false;$('snow-hint').hidden=true;$('snow-stop').hidden=true;$('snow-body-status').textContent='인식 대기 중';$('snow-mouth-status').textContent='입을 벌려 입김을 만들어 보세요';status('카메라 대기 중');
}
async function infer(now){
 if(!running||busy||video.readyState<2||now-lastInference<55||lastVideo===video.currentTime)return;
 busy=true;lastInference=now;lastVideo=video.currentTime;const id=session;
 try{const bitmap=await createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)});if(id!==session||!worker){bitmap.close();return;}worker.postMessage({type:'frame',bitmap,time:now},[bitmap]);}
 catch{if(id===session){stop();error('카메라 영상을 읽지 못했습니다. 다시 시작해 주세요.');}}
}
function drawBackground(now){
 if(running){camera(ctx,width,height);ctx.fillStyle='#b2d4ed0a';ctx.fillRect(0,0,width,height);}
 else{
  const g=ctx.createLinearGradient(0,height,width,0);g.addColorStop(0,'#142c3b');g.addColorStop(.55,'#3f6179');g.addColorStop(1,'#8ca8b6');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
  for(let i=0;i<32;i++){const x=((i*139.73+now*.004)%width),y=((i*79.31+now*(.008+i%3*.003))%height);ctx.fillStyle=`rgba(228,243,255,${.12+(i%4)*.07})`;ctx.beginPath();ctx.arc(x,y,1+i%3*.45,0,Math.PI*2);ctx.fill();}
 }
 const shade=ctx.createLinearGradient(0,0,0,height);shade.addColorStop(0,'#0a223155');shade.addColorStop(.25,'#0a223100');shade.addColorStop(.75,'#0a223100');shade.addColorStop(1,'#0a223166');ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
}
function drawCloud(c,now,dt){
 c.r=Math.min(width*.105,82);const baseX=width*(.16+c.id*.225),drift=reducedMotion?0:Math.sin(now*.00012+c.phase)*width*.035;
 c.x=baseX+drift;c.y=Math.max(135,height*(.18+(c.id%2)*.07))+(reducedMotion?0:Math.sin(now*.0004+c.phase)*8);
 if(!running){c.x=width*(width<560?.14+c.id*.24:.58+c.id*.105)+drift*.5;c.y=width<560?Math.max(125,height*(.15+(c.id%2)*.065)):height*(.22+(c.id%2)*.10);c.r*=.75;}
 const r=c.r,active=now<c.until;
 c.button.style.left=`${c.x-r*1.48}px`;c.button.style.top=`${c.y-r*.65}px`;c.button.style.width=`${r*2.96}px`;c.button.style.height=`${r*1.3}px`;
 ctx.save();ctx.translate(c.x,c.y);ctx.shadowColor=active?'#d4edff99':'#122e4d33';ctx.shadowBlur=active?20:14;ctx.shadowOffsetY=7;
 const fill=ctx.createLinearGradient(0,-r*.7,0,r*.5);fill.addColorStop(0,active?'#ffffff':'#f4f8fd');fill.addColorStop(1,active?'#b5cedd':'#c7d9e5');ctx.fillStyle=fill;ctx.beginPath();
 ctx.ellipse(-r*.66,r*.03,r*.67,r*.35,0,0,Math.PI*2);ctx.ellipse(-r*.32,-r*.22,r*.51,r*.5,0,0,Math.PI*2);ctx.ellipse(r*.28,-r*.26,r*.63,r*.56,0,0,Math.PI*2);ctx.ellipse(r*.82,r*.01,r*.57,r*.35,0,0,Math.PI*2);ctx.ellipse(0,r*.13,r*1.17,r*.32,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 ctx.fillStyle=active?'#5e7c91':'#6e899a';ctx.font=`${Math.max(8,r*.14)}px sans-serif`;ctx.textAlign='center';ctx.fillText(active?'❄':'톡',0,r*.16);ctx.restore();
 if(active){c.spawn+=dt*(9+3*c.id%3)*density;while(c.spawn>=1){physics.add(c.x+(Math.random()-.5)*r*2,c.y+r*.4);c.spawn--;}}
}
function renderFog(dt,now,snowing){
 const fw=mask.width,fh=mask.height,s=fw/width;
 mctx.save();mctx.globalCompositeOperation='destination-out';mctx.fillStyle=`rgba(0,0,0,${1-Math.exp(-dt*.13)})`;mctx.fillRect(0,0,fw,fh);mctx.restore();
 if(running&&mouth?.open&&snowing&&now-lastResult<500){
  const x=mouth.x*s,y=mouth.y*s,r=Math.max(48,Math.min(145,mouth.width*2))*s;
  mctx.save();mctx.translate(x,y);mctx.scale(1,1.15);const gradient=mctx.createRadialGradient(0,0,r*.1,0,0,r);gradient.addColorStop(0,`rgba(255,255,255,${Math.min(.22,dt*2.8)})`);gradient.addColorStop(.5,`rgba(255,255,255,${Math.min(.1,dt*1.15)})`);gradient.addColorStop(1,'rgba(255,255,255,0)');mctx.fillStyle=gradient;mctx.fillRect(-r,-r,r*2,r*2);mctx.restore();fogLife=16;
 }
 fogLife=Math.max(0,fogLife-dt);fctx.clearRect(0,0,fw,fh);if(fogLife<=0)return;
 fctx.save();fctx.filter='blur(6px)';fctx.drawImage(canvas,0,0,fw,fh);fctx.filter='none';fctx.fillStyle='#e4f0f477';fctx.fillRect(0,0,fw,fh);fctx.globalCompositeOperation='destination-in';fctx.drawImage(mask,0,0);fctx.restore();
}
function frame(now){
 requestAnimationFrame(frame);if(document.hidden){lastFrame=now;return;}
 const dt=Math.min(.05,(now-lastFrame)/1000);lastFrame=now;
 if(running&&now-lastResult>650){tips=[];mouth=null;previousTips.clear();}
 drawBackground(now);for(const c of clouds)drawCloud(c,now,dt);
 accumulator+=dt;while(accumulator>=1/120){physics.step(1/120,now);accumulator-=1/120;}
 ctx.fillStyle='#f2f9ff';ctx.shadowColor='#d8efff77';ctx.shadowBlur=3;
 for(const p of physics.particles){ctx.globalAlpha=Math.min(1,(42-p.age)/2);ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;ctx.shadowBlur=0;
 const snowing=clouds.some(c=>c.until>now)||physics.particles.some(p=>!p.supported&&p.vy>5);renderFog(dt,now,snowing);
 for(const tip of tips){ctx.strokeStyle='#e4f6ffbb';ctx.lineWidth=1;ctx.beginPath();ctx.arc(tip.x,tip.y,8,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(tip.x,tip.y,2,0,Math.PI*2);ctx.fill();}
 if(running){$('snow-hint').firstChild.textContent=snowing?'입을 벌려 김을 만들고, 검지로 그림을 그려 보세요.':'검지로 구름을 톡 찔러, 눈을 내려 보세요.';}
 infer(now);
}
document.addEventListener('pointermove',e=>{if(e.target.closest('header,footer,button,aside,a')){pointerPositions.delete(e.pointerId);return;}const p={x:e.clientX,y:e.clientY},old=pointerPositions.get(e.pointerId);wipe(old||p,p);pointerPositions.set(e.pointerId,p);});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('header,footer,button,aside,a')){const p={x:e.clientX,y:e.clientY};wipe(p,p);pointerPositions.set(e.pointerId,p);}});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,e=>pointerPositions.delete(e.pointerId));
document.documentElement.style.touchAction='none';
$('snow-start').addEventListener('click',start);$('snow-stop').addEventListener('click',stop);$('snow-reset').addEventListener('click',reset);
$('snow-density').addEventListener('input',e=>{density=Number(e.target.value);$('snow-density-value').value=density.toFixed(1);});
function help(open){$('snow-help').hidden=!open;$('snow-info').setAttribute('aria-expanded',String(open));(open?$('snow-close-help'):$('snow-info')).focus();}
$('snow-info').addEventListener('click',()=>help($('snow-help').hidden));$('snow-close-help').addEventListener('click',()=>help(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('snow-help').hidden)help(false);});
window.addEventListener('resize',resize);window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();accumulator=0;tips=[];mouth=null;previousTips.clear();surface.present=false;});
resize();requestAnimationFrame(frame);
