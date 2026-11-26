import {createCap} from './cap-model.js';
import {ShakeDetector} from './cap-gestures.js';
import {drawViscousSlime} from './cap-slime.js';
import {SlimeHands} from './cap-interaction.js';
import {drawElasticSlime,addScreenSplat,drawScreenSplats} from './cap-slime-play.js';
const $=id=>document.getElementById(id),video=$('cap-camera'),background=$('cap-background'),bctx=background.getContext('2d',{alpha:false}),effects=$('cap-effects'),ctx=effects.getContext('2d');
const faceCaps=new Map(),stars=[],streams=new Map(),handPlay=new SlimeHands(),ropes=new Map(),splats=[];
let handFrame={sources:[],tethers:[],throws:[]},lastThrow=0;
let T,renderer,scene,camera,hat,rotor,ready=false,running=false,worker,stream,session=0,busy=false,width=innerWidth,height=innerHeight,scale=[1,1],lastResult=0,lastInference=0,lastVideo=-1,faces=[],palms=[],size=1,lastFrame=performance.now();
const mirrorMatrixData=[-1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function status(text,live=false){$('cap-status').textContent=text;$('cap-dot').classList.toggle('live',live);}
function error(message){$('cap-error').textContent=message;$('cap-error').hidden=false;}
function project(p){return{x:((1-p.x-.5)/scale[0]+.5)*width,y:((p.y-.5)/scale[1]+.5)*height};}
function resize(){
 width=innerWidth;height=innerHeight;const ratio=Math.min(devicePixelRatio||1,1.5);
 for(const c of [background,effects]){c.width=Math.round(width*ratio);c.height=Math.round(height*ratio);c.getContext('2d').setTransform(ratio,0,0,ratio,0,0);}
 if(renderer){renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix();}
 const a=width/height,b=video.videoWidth/video.videoHeight||a;scale=a>b?[1,b/a]:[a/b,1];streams.clear();handPlay.reset();ropes.clear();splats.length=0;handFrame={sources:[],tethers:[],throws:[]};
}
async function initialize3D(){
 try{
  T=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js');
  renderer=new T.WebGLRenderer({canvas:$('cap-3d'),alpha:true,antialias:true,powerPreference:'high-performance'});renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
  scene=new T.Scene();camera=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,4000);camera.position.z=1500;
  scene.add(new T.HemisphereLight('#f5eaff','#65526c',2.3));const light=new T.DirectionalLight('#fff6e6',3.0);light.position.set(-400,700,1000);scene.add(light);const fill=new T.DirectionalLight('#91c9ff',1.5);fill.position.set(500,120,-300);scene.add(fill);
  ({hat,rotor}=createCap(T));scene.add(hat);
  // Invisible head proxy writes depth so the rear of the cap is occluded.
  const head=new T.Mesh(new T.SphereGeometry(1,32,24),new T.MeshBasicMaterial({colorWrite:false,depthWrite:true}));head.scale.set(.86,1.15,.73);head.position.set(0,-.57,-.08);head.renderOrder=-1;hat.add(head);
  ready=true;resize();$('cap-start').disabled=false;$('cap-start-label').textContent='카메라 시작하기';status('카메라 대기 중');
 }catch(e){error('3D 모자를 불러오지 못했습니다. 인터넷 연결과 브라우저의 WebGL 지원을 확인한 뒤 새로고침해 주세요.');console.error('cap 3D:',e);}
}
function faceCap(id){
 let cap=faceCaps.get(id);if(cap)return cap;
 const mesh=hat.clone(true);mesh.visible=false;mesh.scale.setScalar(1);mesh.position.set(0,0,0);mesh.quaternion.identity();scene.add(mesh);
 cap={hat:mesh,rotor:mesh.getObjectByName('cap-rotor'),shake:new ShakeDetector(),targetPosition:new T.Vector3(),targetQuaternion:new T.Quaternion(),targetScale:1,rotorActive:false,starUntil:0,starCredit:0,active:false,seen:0};faceCaps.set(id,cap);return cap;
}
function emitStars(cap,count){
 if(!cap.hat.visible)return;cap.hat.updateWorldMatrix(true,false);
 for(let i=0;i<count&&stars.length<600;i++){
  const p=new T.Vector3((Math.random()-.5)*1.7,.05+Math.random()*.12,.55);cap.hat.localToWorld(p);p.project(camera);const angle=Math.PI+Math.random()*Math.PI;
  stars.push({x:(p.x*.5+.5)*width,y:(.5-p.y*.5)*height,vx:Math.cos(angle)*(50+Math.random()*135),vy:Math.sin(angle)*(35+Math.random()*100),age:0,life:1.4+Math.random()*1.1,r:3+Math.random()*4,angle:Math.random()*6.28,spin:(Math.random()-.5)*5,hue:Math.random()>.8?285:42+Math.random()*15});
 }
}
function beginMagic(cap,time){cap.rotorActive=true;cap.starUntil=time+2800;emitStars(cap,26);status('별이 와르르 · 프로펠러 회전 중',true);}
function update(data){
 if(!running)return;busy=false;lastResult=performance.now();faces=data.faces||(data.face?[{...data.face,id:'face-0'}]:[]);palms=data.palms;
 for(const cap of faceCaps.values())cap.active=false;
 for(const face of faces){
  const cap=faceCap(face.id),forehead=project(face.forehead),left=project(face.left),right=project(face.right),chin=project(face.chin),faceWidth=Math.hypot(right.x-left.x,right.y-left.y),faceHeight=Math.hypot(chin.x-forehead.x,chin.y-forehead.y);
  cap.targetPosition.set(forehead.x-width/2,height/2-forehead.y-faceHeight*.025,0);cap.targetScale=faceWidth*.59*size;cap.seen=lastResult;cap.active=true;
  if(face.matrix?.length===16){const matrix=new T.Matrix4().fromArray(face.matrix),reflection=new T.Matrix4().fromArray(mirrorMatrixData);matrix.extractRotation(matrix);matrix.premultiply(reflection).multiply(reflection);cap.targetQuaternion.setFromRotationMatrix(matrix);const euler=new T.Euler().setFromQuaternion(cap.targetQuaternion,'YXZ'),motion=euler.y+euler.z*.65+(forehead.x-width/2)/Math.max(faceWidth,1)*.5;if(cap.shake.update(motion,lastResult))beginMagic(cap,lastResult);}
  else{const roll=-Math.atan2(right.y-left.y,right.x-left.x);cap.targetQuaternion.setFromEuler(new T.Euler(.12,0,roll));}
  if(!cap.hat.visible){cap.hat.position.copy(cap.targetPosition);cap.hat.quaternion.copy(cap.targetQuaternion);cap.hat.scale.setScalar(cap.targetScale);}cap.hat.visible=true;
 }
 handFrame=handPlay.update(palms.map(p=>({...p,...project(p),width:Math.max(34,Math.min(88,p.size/scale[0]*width*.78))})),lastResult);
 for(const impact of handFrame.throws){addScreenSplat(splats,impact,width,height);lastThrow=lastResult;status('무지개 슬라임이 화면에 착!',true);}
 const count=palms.filter(p=>p.open).length,tongues=faces.filter(f=>f.tongue).length;
 $('cap-face-status').textContent=`FACES ${faces.length}`;$('cap-palm-status').textContent=`PALMS ${count}`;$('cap-tongue-status').textContent=tongues?`TONGUES ${tongues}`:'TONGUE —';
 const hint=lastThrow&&lastResult-lastThrow<1600?'화면에 착! 슬라임이 천천히 흘러내려요.':handFrame.tethers.length?'잡은 손을 움직여, 슬라임을 꾸덕하게 늘려 보세요.':count?'슬라임을 잡아 늘리거나, 손을 뒤로 뺐다가 앞으로 던져 보세요.':faces.length?`${faces.length}명이 함께 놀고 있어요. 고개를 흔들고 손바닥을 펼쳐 보세요.`:'얼굴과 손바닥을 보여 주세요.';
 $('cap-hint').firstChild.textContent=hint;
}
function initializeWorker(){return new Promise((resolve,reject)=>{
 worker=new Worker(new URL('./cap-worker.js',import.meta.url));const timeout=setTimeout(()=>reject(new Error('인식 모델 준비 시간이 초과되었습니다. 다시 시작해 주세요.')),120000);
 const fail=message=>{clearTimeout(timeout);reject(new Error(message));if(running){stop();error(message);}};
 worker.onerror=()=>fail('인식 모듈을 실행하지 못했습니다. 최신 브라우저에서 다시 시도해 주세요.');
 worker.onmessage=({data})=>{if(data.type==='ready'){clearTimeout(timeout);resolve();}if(data.type==='loading'){status(data.message);$('cap-start-label').textContent=data.message;}if(data.type==='error'){console.error('cap tracking:',data.details);fail(data.message);}if(data.type==='result')update(data);};
});}
async function start(){
 if(!ready)return;if(!navigator.mediaDevices?.getUserMedia){error('카메라는 HTTPS 또는 localhost에서 사용할 수 있습니다.');return;}
 const id=++session;$('cap-start').disabled=true;$('cap-error').hidden=true;$('cap-start-label').textContent='카메라 연결 중…';status('카메라 연결 중');
 try{
  const cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});
  if(id!==session){cameraStream.getTracks().forEach(t=>t.stop());return;}stream=cameraStream;video.srcObject=stream;await video.play();await initializeWorker();if(id!==session)return;
  running=true;reset();hat.visible=false;lastResult=performance.now();lastVideo=-1;lastInference=0;resize();$('cap-welcome').hidden=true;$('cap-hint').hidden=false;$('cap-stop').hidden=false;status('얼굴과 손을 보여 주세요',true);
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(running){stop();error('카메라 연결이 종료되었습니다. 다시 시작해 주세요.');}});
 }catch(e){if(id!==session)return;stop();error(({NotAllowedError:'카메라 권한을 허용한 뒤 다시 시작해 주세요.',NotFoundError:'연결된 카메라를 찾지 못했습니다.',NotReadableError:'카메라를 열 수 없습니다. 다른 앱에서 사용 중인지 확인해 주세요.'})[e.name]||e.message);}
}
function reset(){stars.length=0;streams.clear();handPlay.reset();ropes.clear();splats.length=0;handFrame={sources:[],tethers:[],throws:[]};lastThrow=0;for(const cap of faceCaps.values()){cap.rotorActive=false;cap.starUntil=0;cap.starCredit=0;cap.shake.reset();cap.rotor.rotation.y=0;}if(rotor)rotor.rotation.y=0;}
function stop(){
 session++;running=false;busy=false;stream?.getTracks().forEach(t=>t.stop());stream=null;worker?.terminate();worker=null;video.srcObject=null;faces=[];palms=[];reset();for(const cap of faceCaps.values())scene.remove(cap.hat);faceCaps.clear();
 $('cap-welcome').hidden=false;$('cap-hint').hidden=true;$('cap-stop').hidden=true;$('cap-start').disabled=!ready;$('cap-start-label').textContent='카메라 시작하기';$('cap-face-status').textContent='FACES 0';$('cap-palm-status').textContent='PALMS 0';$('cap-tongue-status').textContent='TONGUE —';status('카메라 대기 중');
}
async function infer(now){
 if(!running||busy||video.readyState<2||now-lastInference<55||video.currentTime===lastVideo)return;
 busy=true;lastInference=now;lastVideo=video.currentTime;const id=session;
 try{const bitmap=await createImageBitmap(video,{resizeWidth:960,resizeHeight:Math.round(960*video.videoHeight/video.videoWidth)});if(id!==session||!worker){bitmap.close();return;}worker.postMessage({type:'frame',bitmap,time:now},[bitmap]);}
 catch{if(id===session){stop();error('카메라 영상을 읽지 못했습니다. 다시 시작해 주세요.');}}
}
function drawBackground(now){
 if(running&&video.readyState>=2){const sw=video.videoWidth,sh=video.videoHeight,cw=sw*scale[0],ch=sh*scale[1];bctx.save();bctx.translate(width,0);bctx.scale(-1,1);bctx.drawImage(video,(sw-cw)/2,(sh-ch)/2,cw,ch,0,0,width,height);bctx.restore();}
 else{const gradient=bctx.createRadialGradient(width*.76,height*.4,0,width*.6,height*.5,width*.9);gradient.addColorStop(0,'#635478');gradient.addColorStop(.4,'#3c2e50');gradient.addColorStop(1,'#181527');bctx.fillStyle=gradient;bctx.fillRect(0,0,width,height);for(let i=0;i<35;i++){const x=(i*183.17+now*.002)%width,y=(i*73.71)%height;bctx.fillStyle=`rgba(233,213,255,${.1+i%4*.05})`;bctx.beginPath();bctx.arc(x,y,i%3*.45+.7,0,Math.PI*2);bctx.fill();}}
 const g=bctx.createLinearGradient(0,0,0,height);g.addColorStop(0,'#0c051b44');g.addColorStop(.3,'#0c051b00');g.addColorStop(.7,'#0c051b00');g.addColorStop(1,'#0c051b66');bctx.fillStyle=g;bctx.fillRect(0,0,width,height);
}
function drawStars(dt){
 ctx.save();ctx.globalCompositeOperation='lighter';
 for(let i=stars.length-1;i>=0;i--){const p=stars[i];p.age+=dt;if(p.age>=p.life||p.y>height+20){stars.splice(i,1);continue;}p.vy+=140*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.globalAlpha=Math.min(1,(p.life-p.age)*2);ctx.fillStyle=`hsl(${p.hue} 100% 78%)`;ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=7;ctx.beginPath();for(let j=0;j<10;j++){const a=-Math.PI/2+j*Math.PI/5,r=j%2?p.r*.42:p.r;if(j)ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);else ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();ctx.restore();}ctx.restore();
}
function slimeSources(){
 const sources=[...handFrame.sources];
 for(const face of faces)if(face.tongue){const position=project(face.tongueTip||face.mouth),cap=faceCaps.get(face.id);sources.push({id:'mouth-'+face.id,...position,width:Math.max(18,Math.min(43,(cap?.targetScale||100)*.22))});}
 return sources;
}
function drawSlime(dt,now){
 const sources=running&&now-lastResult<550?slimeSources().filter(p=>p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height):[];
 drawViscousSlime(ctx,streams,sources,dt,now,height);
 drawElasticSlime(ctx,ropes,running&&now-lastResult<550?handFrame.tethers:[],dt,now);
 drawScreenSplats(ctx,splats,dt,now,width,height);
}
function frame(now){
 requestAnimationFrame(frame);if(document.hidden){lastFrame=now;return;}const dt=Math.min(.05,(now-lastFrame)/1000);lastFrame=now;drawBackground(now);ctx.clearRect(0,0,width,height);
 if(ready){
  if(!running){hat.visible=true;const mobile=width<600;hat.position.set(mobile?width*.16:width*.23,mobile?height*.30:height*.02,0);hat.scale.setScalar(Math.min(width*(mobile?.18:.15),185));hat.rotation.set(.2,reducedMotion?-.4:Math.sin(now*.0003)*.5-.3,-.10);rotor.rotation.y+=dt*.65;}
  else{
   hat.visible=false;
   for(const [id,cap]of faceCaps){
    if(cap.active&&now-lastResult<750){cap.hat.visible=true;cap.hat.position.lerp(cap.targetPosition,1-Math.exp(-dt*18));cap.hat.quaternion.slerp(cap.targetQuaternion,1-Math.exp(-dt*18));cap.hat.scale.setScalar(cap.hat.scale.x+(cap.targetScale-cap.hat.scale.x)*(1-Math.exp(-dt*15)));cap.rotor.rotation.y=(cap.rotor.rotation.y+(cap.rotorActive?dt*23:0))%(Math.PI*2);if(now<cap.starUntil){cap.starCredit+=dt*18;while(cap.starCredit>=1){emitStars(cap,1);cap.starCredit--;}}}
    else{cap.hat.visible=false;cap.shake.reset();if(now-cap.seen>1200){scene.remove(cap.hat);faceCaps.delete(id);}}
   }
   if(now-lastResult>=750){faces=[];palms=[];}
  }
  renderer.render(scene,camera);
 }
 drawStars(dt);drawSlime(dt,now);infer(now);
}
$('cap-start').addEventListener('click',start);$('cap-stop').addEventListener('click',stop);$('cap-reset').addEventListener('click',()=>{reset();if(running)status('고개를 좌우로 흔들어 보세요',true);});$('cap-size').addEventListener('input',e=>{size=Number(e.target.value);$('cap-size-value').value=size.toFixed(2);});
function help(open){$('cap-help').hidden=!open;$('cap-info').setAttribute('aria-expanded',String(open));(open?$('cap-close-help'):$('cap-info')).focus();}
$('cap-info').addEventListener('click',()=>help($('cap-help').hidden));$('cap-close-help').addEventListener('click',()=>help(false));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('cap-help').hidden)help(false);});
window.addEventListener('resize',resize);window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();faces=[];palms=[];streams.clear();handPlay.reset();ropes.clear();splats.length=0;handFrame={sources:[],tethers:[],throws:[]};for(const cap of faceCaps.values()){cap.active=false;cap.shake.reset();}});$('cap-3d').addEventListener('webglcontextlost',e=>{e.preventDefault();stop();ready=false;$('cap-start').disabled=true;error('3D 그래픽 연결이 중단되었습니다. 새로고침해 주세요.');});
resize();initialize3D();requestAnimationFrame(frame);
