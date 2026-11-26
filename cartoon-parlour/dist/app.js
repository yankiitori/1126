import {FrameCadence} from './camera-pipeline.js';
import {loadArt} from './art.js';
import {CartoonGestures,EffectTimeline} from './gestures.js';
import {PersonRenderer,CartoonRenderer} from './render.js';
const $=id=>document.getElementById(id),video=$('video'),gestures=new CartoonGestures(),timeline=new EffectTimeline();
let art,renderer,person,entered=false,opening=false,running=false,worker,stream,session=0,busy=false,lastVideo=-1,lastResult=0,data=null,raf=0,lastFace=null,lastFaceTime=0;
const world=$('world'),inkNoise=$('ink-noise'),renderCadence=new FrameCadence(30),cameraCadence=new FrameCadence(30),inferenceCadence=new FrameCadence(15);
let worldScale=world.getBoundingClientRect().width/1920,videoFrameHandle=null;
const videoDriven=typeof video.requestVideoFrameCallback==='function';
if(typeof ResizeObserver!=='undefined')new ResizeObserver(entries=>{worldScale=entries[0].contentRect.width/1920;}).observe(world);else window.addEventListener('resize',()=>{worldScale=world.getBoundingClientRect().width/1920;});
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function error(message){$('error').textContent=message;$('error').hidden=false;}
function defaultPayload(kind){return kind==='eyes'?{eyes:[0,1]}:kind==='magnify'?{hand:data?.hands?.[0]?.id}:{};}
function trigger(kind,payload={},force=false){return timeline.trigger(kind,{...payload,face:data?.face},performance.now(),force||kind==='eyes'||kind==='magnify');}
async function enter(){if(opening||entered||!art)return;opening=true;$('entrance').classList.add('opening');await new Promise(resolve=>setTimeout(resolve,reducedMotion?380:2050));$('entrance').hidden=true;entered=true;opening=false;$('masthead').hidden=false;$('toolbar').hidden=false;$('camera-start').focus();}
function returnToEntrance(){stop();timeline.clear();entered=false;opening=false;$('entrance').hidden=false;$('entrance').classList.remove('opening');$('masthead').hidden=true;$('toolbar').hidden=true;$('error').hidden=true;$('enter').focus();}
function makeWorker(){return new Promise((resolve,reject)=>{
 const workerSession=session;worker=new Worker(new URL('./vision-worker.js',import.meta.url));const timeout=setTimeout(()=>reject(new Error('모델 준비 시간이 초과되었습니다. 연결을 확인하고 다시 시도해 주세요.')),120000);
 const fail=message=>{clearTimeout(timeout);reject(new Error(message));if(running){stop();error(message);}};
 worker.onerror=e=>{console.error('Vision worker:',e.message);fail('인식 모듈을 실행하지 못했습니다. 최신 브라우저에서 다시 시도해 주세요.');};
 worker.onmessage=({data:result})=>{if(workerSession!==session)return;
  if(result.type==='ready'){clearTimeout(timeout);resolve();}
  if(result.type==='error'){console.error('Pink Parlour vision:',result.details);fail(result.message);}
  if(result.type==='result'){
   if(!running)return;busy=false;lastResult=performance.now();
   // An OK ring may briefly obscure a face. Retain its location through short gaps.
   if(result.face){lastFace=result.face;lastFaceTime=lastResult;}else if(lastFace&&lastResult-lastFaceTime<850)result.face=lastFace;
   data=result;if(result.mask)person.update(result.mask,lastResult);
   const gesture=gestures.update(result,lastResult);if(gesture)trigger(gesture.kind,{...gesture,poseBound:gesture.kind==='magnify'});timeline.updatePose(lastResult-gestures.since>=110?gestures.latest:null,lastResult);
   if(timeline.current?.kind==='eyes'&&gestures.latest?.kind==='eyes'){timeline.current.eyes=gestures.latest.eyes;if(result.face)timeline.current.face=result.face;}
  }
 };
});}
async function start(){
 if(running||!art)return;if(!person){error('카메라 합성에는 WebGL을 지원하는 브라우저가 필요합니다.');return;}if(!navigator.mediaDevices?.getUserMedia){error('카메라는 HTTPS 또는 localhost 주소에서 사용할 수 있습니다. HTTPS 주소로 접속해 주세요.');return;}
 const id=++session;$('camera-start').disabled=true;$('camera-start').setAttribute('aria-busy','true');$('error').hidden=true;
 try{
  const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',resizeMode:{ideal:'none'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}},audio:false});if(id!==session){camera.getTracks().forEach(t=>t.stop());return;}
  stream=camera;video.srcObject=stream;await video.play();person.configureView(video.videoWidth,video.videoHeight);await makeWorker();if(id!==session)return;
  running=true;busy=false;lastResult=performance.now();lastVideo=-1;inferenceCadence.reset();cameraCadence.reset();data=null;lastFace=null;gestures.reset();timeline.clear();$('camera-start').removeAttribute('aria-busy');$('camera-start').disabled=false;$('camera-invite').hidden=true;$('camera-stop').hidden=false;scheduleCameraFrame();
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(running){stop();error('카메라 연결이 끝났습니다. 다시 켜 주세요.');}});
 }catch(e){if(id!==session)return;stop();error(({NotAllowedError:'카메라 권한이 필요합니다. 주소창의 카메라 권한과 OS의 브라우저 카메라 권한을 허용해 주세요.',NotFoundError:'연결된 카메라를 찾지 못했습니다.',NotReadableError:'카메라를 열 수 없습니다. 다른 앱에서 사용 중인지 확인해 주세요.'})[e.name]||e.message);}
}
function stop(){session++;running=false;cancelCameraFrame();timeline.clear();lastVideo=-1;inferenceCadence.reset();cameraCadence.reset();busy=false;stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;video.load();worker?.terminate();worker=null;data=null;lastFace=null;person?.clear();gestures.reset();$('camera-start').disabled=false;$('camera-start').removeAttribute('aria-busy');$('camera-invite').hidden=false;$('camera-stop').hidden=true;}
async function infer(now){if(!running||busy||video.readyState<2||video.currentTime===lastVideo||!inferenceCadence.due(now))return;busy=true;lastVideo=video.currentTime;const id=session;try{const bitmap=await createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)});if(id!==session||!worker){bitmap.close();return;}worker.postMessage({type:'frame',bitmap,time:now},[bitmap]);}catch{if(id===session){stop();error('카메라 영상을 처리하지 못했습니다. 다시 시도해 주세요.');}}}
function cancelCameraFrame(){if(videoFrameHandle!==null){video.cancelVideoFrameCallback?.(videoFrameHandle);videoFrameHandle=null;}}
function scheduleCameraFrame(){
 if(!videoDriven||!running||document.hidden||videoFrameHandle!==null)return;
 const id=session;videoFrameHandle=video.requestVideoFrameCallback(now=>{
  if(id!==session)return;videoFrameHandle=null;if(!running||document.hidden)return;
  if(cameraCadence.due(now))person?.draw(video,now,worldScale);
  infer(now);scheduleCameraFrame();
 });
}
let lastEffect,inkTick=-1;const effectButtons=[...document.querySelectorAll('[data-effect]')];
function frame(now){raf=requestAnimationFrame(frame);if(document.hidden||!renderer||!renderCadence.due(now))return;const tick=reducedMotion?0:Math.floor(now/125);if(tick!==inkTick){inkTick=tick;inkNoise.setAttribute('seed',String(tick%17));}if(!entered&&!opening)return;const effect=timeline.at(now),liveData=now-lastResult<650?data:null;if(!running)$('camera-invite').hidden=!!effect;renderer.draw(effect,liveData,person,reducedMotion?0:now);if(running&&!videoDriven){person?.draw(video,now,worldScale);infer(now);}if(lastEffect!==effect?.kind){lastEffect=effect?.kind;for(const button of effectButtons){const active=effect?.kind===button.dataset.effect;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));}}}
$('enter').addEventListener('click',enter);$('back').addEventListener('click',returnToEntrance);$('camera-start').addEventListener('click',start);$('camera-stop').addEventListener('click',stop);
for(const button of document.querySelectorAll('[data-effect]'))button.addEventListener('click',()=>{const kind=button.dataset.effect;if(timeline.current?.kind===kind&&['magnify','eyes'].includes(kind))timeline.clear();else trigger(kind,defaultPayload(kind),true);});
window.addEventListener('pageshow',e=>{if(e.persisted){cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);}});
window.addEventListener('pagehide',()=>{stop();cancelAnimationFrame(raf);});document.addEventListener('visibilitychange',()=>{data=null;lastFace=null;gestures.reset();cancelAnimationFrame(raf);cancelCameraFrame();if(!document.hidden){renderCadence.reset();cameraCadence.reset();inferenceCadence.reset();raf=requestAnimationFrame(frame);scheduleCameraFrame();}});
$('enter').disabled=true;
loadArt().then(result=>{art=result;document.documentElement.style.background=art.pink;document.querySelector('.entry-base').style.background=art.pink;['shoe-left','gate-left','gate-right','shoe-right'].forEach((id,i)=>$(id).src=art.parts[i].toDataURL());renderer=new CartoonRenderer($('background'),$('effects'),art);try{person=new PersonRenderer($('person'));}catch(e){error(e.message);}$('enter').disabled=false;requestAnimationFrame(frame);}).catch(e=>error(e.message));
