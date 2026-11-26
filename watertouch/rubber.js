import {deform,spring,boundedPull} from './rubber-physics.js?v=5';
const $=id=>document.getElementById(id),video=$('camera'),scene=$('scene'),ctx=scene.getContext('2d',{alpha:false}),overlay=$('cursor'),pen=overlay.getContext('2d'),canvas=$('mask');
const texture=document.createElement('canvas');texture.width=texture.height=512;const tex=texture.getContext('2d');
const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
let gl,program,buffer,uvBuffer,indexBuffer,gpuTexture,indexCount,positions,uvs,sampleUVs;
let running=false,stream,worker,busy=false,session=0,lastInference=0,lastVideo=-1,lastResult=0,lastTime=performance.now(),face=null,box=null,polygon=[],textureReady=false,grabs=new Map(),handStates=new Map(),cursors=[],width=innerWidth,height=innerHeight;
const pulls=()=>[...grabs.values()];
function initGL(){
 gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true});if(!gl)throw Error('이 브라우저는 WebGL을 지원하지 않습니다.');
 function shader(type,code){const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 position;attribute vec2 uv;varying vec2 v;void main(){v=uv;gl_Position=vec4(position,0.,1.);}'));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D image;varying vec2 v;void main(){gl_FragColor=texture2D(image,v);}'));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('얼굴 렌더러를 준비하지 못했습니다.');gl.useProgram(program);
 const N=96,indices=[];positions=new Float32Array((N+1)**2*2);uvs=new Float32Array(positions.length);sampleUVs=new Float32Array(positions.length);
 for(let y=0;y<=N;y++)for(let x=0;x<=N;x++){const i=y*(N+1)+x;uvs[i*2]=x/N;uvs[i*2+1]=y/N;if(x<N&&y<N){const j=i+N+1;indices.push(i,j,i+1,i+1,j,j+1);}}
 buffer=gl.createBuffer();uvBuffer=gl.createBuffer();indexBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,uvBuffer);gl.bufferData(gl.ARRAY_BUFFER,uvs,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);indexCount=indices.length;
 gpuTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,gpuTexture);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
}
function resize(){width=innerWidth;height=innerHeight;const d=Math.min(devicePixelRatio||1,1.5);for(const c of [scene,canvas,overlay]){c.width=Math.round(width*d);c.height=Math.round(height*d);}ctx.setTransform(d,0,0,d,0,0);pen.setTransform(d,0,0,d,0,0);if(gl)gl.viewport(0,0,canvas.width,canvas.height);reset();}
function reset(){grabs.clear();handStates.clear();textureReady=false;}
function project(p){const s=Math.max(width/video.videoWidth,height/video.videoHeight);return{x:width-(p.x*video.videoWidth*s+(width-video.videoWidth*s)/2),y:p.y*video.videoHeight*s+(height-video.videoHeight*s)/2};}
function smoothPath(c,ps){c.beginPath();c.moveTo((ps.at(-1).x+ps[0].x)/2,(ps.at(-1).y+ps[0].y)/2);for(let i=0;i<ps.length;i++){const p=ps[i],n=ps[(i+1)%ps.length];c.quadraticCurveTo(p.x,p.y,(p.x+n.x)/2,(p.y+n.y)/2);}c.closePath();}
function inside(p){let yes=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
function updateFace(points){
 face=points;if(!points){grabs.forEach(g=>g.held=false);box=null;textureReady=false;return;}
 polygon=OVAL.map(i=>project(points[i]));const xs=polygon.map(p=>p.x),ys=polygon.map(p=>p.y);box={x:Math.min(...xs)-4,y:Math.min(...ys)-4,w:Math.max(...xs)-Math.min(...xs)+8,h:Math.max(...ys)-Math.min(...ys)+8};
}
function updateFaceTexture(){
 if(!box)return;
 // Keep the live face texture moving independently of the spring deformation.
 const d=scene.width/width;
 tex.clearRect(0,0,512,512);tex.save();const local=polygon.map(p=>({x:(p.x-box.x)/box.w*512,y:(p.y-box.y)/box.h*512}));smoothPath(tex,local);tex.clip();tex.drawImage(scene,box.x*d,box.y*d,box.w*d,box.h*d,0,0,512,512);tex.restore();gl.bindTexture(gl.TEXTURE_2D,gpuTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);textureReady=true;
}
function updateHands(hands,time){
 const seen=new Set();cursors=[];
 for(const hand of hands){const p=hand.points,tip=project({x:(p[4].x+p[8].x)/2,y:(p[4].y+p[8].y)/2}),a=project(p[4]),b=project(p[8]),wrist=project(p[0]),middle=project(p[9]),ratio=Math.hypot(a.x-b.x,a.y-b.y)/Math.max(20,Math.hypot(wrist.x-middle.x,wrist.y-middle.y));
 // Stable labels across inference array reordering, hysteresis against fingertip jitter.
 const id=hand.label;seen.add(id);const old=handStates.get(id)||{closed:false};const closed=ratio<(old.closed?.43:.28);let g=grabs.get(id);
 if(closed&&!old.closed&&box&&textureReady&&inside(tip)){
  g={ax:(tip.x-box.x)/box.w,ay:(tip.y-box.y)/box.h,x:0,y:0,vx:0,vy:0,held:true,last:time};
  grabs.set(id,g);
 }
 if(g?.held){
  if(!closed)g.held=false;
  else if(box){
   g.x=(tip.x-box.x)/box.w-g.ax;
   g.y=(tip.y-box.y)/box.h-g.ay;
   g.last=time;
  }
 }
 handStates.set(id,{closed});cursors.push({...tip,closed,held:!!g?.held});
 }
 for(const [id,g] of grabs)if(!seen.has(id))g.held=false;
 for(const id of handStates.keys())if(!seen.has(id))handStates.delete(id);
}
function drawMask(){
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);if(!box||!textureReady||!grabs.size)return;
 // Keep screen vertices fixed and warp where they sample the current video.
 const outline=polygon.map(p=>({x:(p.x-box.x)/box.w,y:(p.y-box.y)/box.h}));
 const ps=pulls().map(p=>boundedPull(p,outline));
 if(ps.every(p=>Math.hypot(p.x*box.w,p.y*box.h)<.5))return;
 for(let i=0;i<uvs.length;i+=2){
  const x=uvs[i],y=uvs[i+1],sample=deform(x,y,ps);
  positions[i]=(box.x+x*box.w)/width*2-1;
  positions[i+1]=1-(box.y+y*box.h)/height*2;
  sampleUVs[i]=sample[0];
  sampleUVs[i+1]=sample[1];
 }
 gl.useProgram(program);for(const [name,buff,data]of [['position',buffer,positions],['uv',uvBuffer,sampleUVs]]){gl.bindBuffer(gl.ARRAY_BUFFER,buff);if(data)gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bindTexture(gl.TEXTURE_2D,gpuTexture);gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
}
async function infer(time){if(busy||time-lastInference<65||video.currentTime===lastVideo)return;busy=true;lastInference=time;lastVideo=video.currentTime;const token=session;try{const bitmap=await createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)});if(!running||token!==session){bitmap.close();return;}worker.postMessage({type:'frame',bitmap,time},[bitmap]);}catch(e){busy=false;fail('카메라 프레임을 읽지 못했습니다. 다시 시작해 주세요.');}}
function frame(time){const dt=Math.min(.04,(time-lastTime)/1000);lastTime=time;
 if(running&&video.readyState>=2){
  const s=Math.max(width/video.videoWidth,height/video.videoHeight);ctx.save();ctx.translate(width,0);ctx.scale(-1,1);ctx.drawImage(video,(width-video.videoWidth*s)/2,(height-video.videoHeight*s)/2,video.videoWidth*s,video.videoHeight*s);ctx.restore();
  if(time-lastResult>450){grabs.forEach(g=>g.held=false);cursors=[];}if(time-lastResult>1100){face=null;box=null;textureReady=false;}
  if(face&&box)updateFaceTexture();
  for(const [id,g]of grabs){if(!g.held){spring(g,dt);if(Math.hypot(g.x,g.y,g.vx,g.vy)<.002)grabs.delete(id);}}
  drawMask();pen.clearRect(0,0,width,height);for(const p of cursors){pen.beginPath();pen.arc(p.x,p.y,p.closed?10:17,0,Math.PI*2);pen.strokeStyle=p.held?'#f6c6ff':'#ffffffb0';pen.lineWidth=p.held?3:1.5;pen.stroke();if(p.held){pen.beginPath();pen.arc(p.x,p.y,3,0,Math.PI*2);pen.fillStyle='#fff';pen.fill();}}
  const held=pulls().some(g=>g.held);$('hint').textContent=held?'쭈욱 늘려 보세요 · 손가락을 벌리면 탱글!':face?'얼굴 위에서 엄지와 검지를 맞대어 잡아 보세요':'카메라에 얼굴을 보여 주세요';infer(time);
 }requestAnimationFrame(frame);}
function stop(){running=false;session++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;worker?.terminate();worker=null;busy=false;face=null;box=null;reset();ctx.clearRect(0,0,width,height);pen.clearRect(0,0,width,height);if(gl)gl.clear(gl.COLOR_BUFFER_BIT);$('welcome').hidden=false;$('stop').hidden=true;$('start').disabled=false;$('start').textContent='카메라 시작하기';$('status').textContent='카메라 대기 중';}
function fail(message){stop();$('error').textContent=message;$('error').hidden=false;}
$('start').onclick=async()=>{const token=++session;$('error').hidden=true;$('start').disabled=true;$('start').textContent='카메라와 인식 모델 준비 중…';try{
 if(!navigator.mediaDevices?.getUserMedia)throw Error('카메라를 사용하려면 HTTPS 주소로 접속해 주세요.');if(!gl)initGL();
 const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});if(token!==session){media.getTracks().forEach(t=>t.stop());return;}stream=media;video.srcObject=stream;await video.play();if(token!==session)return;
 worker=new Worker(new URL('./rubber-worker.js?v=2',import.meta.url));worker.onmessage=({data})=>{if(token!==session)return;if(data.type==='ready'){running=true;lastResult=performance.now();lastInference=0;lastVideo=-1;resize();$('welcome').hidden=true;$('stop').hidden=false;$('status').textContent='얼굴 · 손 추적 중';}else if(data.type==='result'){busy=false;lastResult=performance.now();updateFace(data.face);updateHands(data.hands,lastResult);}else if(data.type==='loading'){$('status').textContent=data.message;$('start').textContent=data.message;}else if(data.type==='error'){console.error('Rubber tracking:',data.details);fail(data.message);}};worker.onerror=()=>fail('인식 프로그램을 실행하지 못했습니다. 인터넷 연결을 확인해 주세요.');
 }catch(e){fail(e.name==='NotAllowedError'?'카메라 접근을 허용한 뒤 다시 시작해 주세요.':e.message||'카메라를 시작하지 못했습니다.');}};
$('stop').onclick=stop;$('reset').onclick=reset;addEventListener('resize',resize);addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden){grabs.forEach(g=>g.held=false);}});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('그래픽 연결이 끊겼습니다. 페이지를 새로고침해 주세요.');});resize();requestAnimationFrame(frame);
