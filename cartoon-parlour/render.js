import {maskRenderRect} from './camera-pipeline.js';
import {FRAME} from './art.js';
import {RoomMotion} from './room-motion.js';
const VERTEX=`attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const FRAGMENT=`precision mediump float;varying vec2 uv;uniform sampler2D camera,mask;uniform vec2 offset,display;uniform float strokeSize;float alphaAt(vec2 p){if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 0.;return texture2D(mask,vec2(1.-p.x,p.y)).r;}void main(){vec2 pixel=vec2(uv.x*1600.,(1.-uv.y)*864.);vec2 source=(pixel-offset)/display;float a=alphaAt(source);vec2 d=vec2(strokeSize)/display;float edge=a;edge=max(edge,alphaAt(source+vec2(d.x,0.)));edge=max(edge,alphaAt(source-vec2(d.x,0.)));edge=max(edge,alphaAt(source+vec2(0.,d.y)));edge=max(edge,alphaAt(source-vec2(0.,d.y)));edge=max(edge,alphaAt(source+d*.707));edge=max(edge,alphaAt(source-d*.707));edge=max(edge,alphaAt(source+vec2(d.x,-d.y)*.707));edge=max(edge,alphaAt(source+vec2(-d.x,d.y)*.707));float outline=smoothstep(.37,.60,edge),inside=smoothstep(.42,.62,a);if(outline==0.){gl_FragColor=vec4(0.);return;}vec3 video=texture2D(camera,vec2(1.-source.x,1.-source.y)).rgb;float l=dot(video,vec3(.299,.587,.114));float tone=clamp(l+l*(1.-l)*.28,0.,1.);float coverage=1.-tone;float cell=clamp(strokeSize*1.5,3.6,7.);vec2 paper=vec2(pixel.x+pixel.y,pixel.y-pixel.x)*.70710678;vec2 dotPosition=(fract(paper/cell)-.5)*cell;float radius=cell*sqrt(coverage*.31830989);float aa=min(cell*.12,strokeSize*.20);float ink=(1.-smoothstep(radius-aa,radius+aa,length(dotPosition)))*smoothstep(0.,.035,coverage);ink=mix(ink,1.,smoothstep(.86,.98,coverage));vec3 color=vec3(mix(tone,1.-ink,.30));gl_FragColor=vec4(color*inside,outline);}`;
export class PersonRenderer{
 constructor(canvas){this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false});this.transform={x:0,y:0,w:1600,h:900};this.last=0;this.visible=false;if(!this.gl)throw new Error('이 브라우저에서 WebGL을 사용할 수 없습니다.');const gl=this.gl,shader=(kind,code)=>{const s=gl.createShader(kind);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};this.program=gl.createProgram();gl.attachShader(this.program,shader(gl.VERTEX_SHADER,VERTEX));gl.attachShader(this.program,shader(gl.FRAGMENT_SHADER,FRAGMENT));gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));gl.useProgram(this.program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);const p=gl.getAttribLocation(this.program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);this.uniforms=Object.fromEntries(['camera','mask','offset','display','strokeSize'].map(k=>[k,gl.getUniformLocation(this.program,k)]));this.textures=[0,1].map(unit=>{gl.activeTexture(gl.TEXTURE0+unit);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);return t;});gl.uniform1i(this.uniforms.camera,0);gl.uniform1i(this.uniforms.mask,1);}
 configureView(width,height){
  // Fit the whole camera once. Segmentation bounds must never drive zoom or placement.
  if(!(width>0&&height>0))return;
  const scale=Math.min(FRAME.w*.94/width,FRAME.h*.96/height),w=width*scale,h=height*scale;
  this.transform={x:FRAME.w*.53-w/2,y:FRAME.h-h,w,h};this.floorAnchored=false;
 }
 update(mask,time){this.renderBounds=mask.renderBounds||null;this.last=time;this.visible=!!mask.bounds;if(!this.visible)return;if(!this.floorAnchored){this.transform.y=FRAME.h-mask.bounds[3]*this.transform.h+4;this.floorAnchored=true;}const gl=this.gl;gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.textures[1]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);if(this.maskWidth!==mask.width||this.maskHeight!==mask.height){gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,mask.width,mask.height,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,mask.bytes);this.maskWidth=mask.width;this.maskHeight=mask.height;}else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,mask.width,mask.height,gl.LUMINANCE,gl.UNSIGNED_BYTE,mask.bytes);}

 project(p){const t=this.transform;return{x:t.x+(1-p.x)*t.w,y:t.y+p.y*t.h};}
 draw(video,time,cssScale){const gl=this.gl;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);if(!this.visible||time-this.last>650||video.readyState<2)return;const desiredWidth=Math.min(1600,Math.round(FRAME.w*cssScale*Math.min(devicePixelRatio||1,1.5))),desiredHeight=Math.round(desiredWidth*FRAME.h/FRAME.w);if(this.canvas.width!==desiredWidth||this.canvas.height!==desiredHeight){this.canvas.width=desiredWidth;this.canvas.height=desiredHeight;gl.viewport(0,0,desiredWidth,desiredHeight);}gl.useProgram(this.program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.textures[0]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);if(this.videoWidth!==video.videoWidth||this.videoHeight!==video.videoHeight){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);this.videoWidth=video.videoWidth;this.videoHeight=video.videoHeight;this.videoTime=video.currentTime;}else if(this.videoTime!==video.currentTime){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,video);this.videoTime=video.currentTime;}const t=this.transform;gl.uniform2f(this.uniforms.offset,t.x,t.y);gl.uniform2f(this.uniforms.display,t.w,t.h);gl.uniform1f(this.uniforms.strokeSize,2/Math.max(.2,cssScale));const rect=maskRenderRect(this.renderBounds,t,this.canvas.width,this.canvas.height,this.maskWidth,this.maskHeight,2/Math.max(.2,cssScale));if(rect){gl.enable(gl.SCISSOR_TEST);gl.scissor(rect.x,rect.y,rect.w,rect.h);}gl.drawArrays(gl.TRIANGLES,0,6);if(rect)gl.disable(gl.SCISSOR_TEST);}
 clear(){this.videoTime=-1;this.visible=false;this.gl.clear(this.gl.COLOR_BUFFER_BIT);}
}
const random=i=>{const x=Math.sin(i*127.1)*43758.5453;return x-Math.floor(x);};
function burst(ctx,time,kind){ctx.fillStyle='white';ctx.fillRect(0,0,FRAME.w,FRAME.h);const cx=FRAME.w*.51,cy=FRAME.h*.48,tick=Math.floor(time/120);ctx.fillStyle='#090909';const count=kind==='beam'?85:150;for(let i=0;i<count;i++){const a=i/count*Math.PI*2,jitter=Math.sin(tick+i*1.7)*.014,angle=a+jitter,r0=220+random(i+19)*290,r1=1700,spread=.002+random(i+20)*.016;ctx.beginPath();ctx.moveTo(cx+Math.cos(angle-spread)*r1,cy+Math.sin(angle-spread)*r1);ctx.lineTo(cx+Math.cos(angle)*r0,cy+Math.sin(angle)*r0);ctx.lineTo(cx+Math.cos(angle+spread)*r1,cy+Math.sin(angle+spread)*r1);ctx.fill();}}
function drop(ctx,x,y,r,time){
 ctx.save();ctx.translate(x+Math.sin(time/230+x)*6,y+Math.cos(time/190+y)*8);ctx.rotate(Math.sin(time/250+x)*.13);
 ctx.beginPath();ctx.moveTo(0,-r);ctx.bezierCurveTo(-r*.25,-r*.28,-r*.87,r*.28,-r*.64,r*.77);ctx.bezierCurveTo(-r*.27,r*1.35,r*.82,r*.98,r*.66,r*.28);ctx.bezierCurveTo(r*.42,-r*.22,r*.12,-r*.6,0,-r);ctx.closePath();ctx.fillStyle='#000';ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.lineJoin='round';ctx.fill();ctx.stroke();ctx.restore();
}
function lightning(ctx,cx,cy,width,height,time){const tick=Math.floor(time/180);ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.sin(tick)*.035);ctx.beginPath();for(let i=0;i<36;i++){const a=i/36*Math.PI*2,r=i%2?1:.65,x=Math.cos(a)*width*.5*r,y=Math.sin(a)*height*.5*r;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}ctx.closePath();ctx.fillStyle=Math.floor(time/240)%2?'#111':'#fff';ctx.strokeStyle='#111';ctx.lineWidth=5;ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-width*.3,-height*.3);ctx.lineTo(-width*.1,-height*.12);ctx.lineTo(-width*.22,-height*.04);ctx.lineTo(width*.1,height*.3);ctx.lineTo(-width*.02,height*.04);ctx.lineTo(width*.18,height*.03);ctx.lineWidth=13;ctx.strokeStyle='white';ctx.stroke();ctx.lineWidth=4;ctx.strokeStyle='black';ctx.stroke();ctx.restore();}
function pencilStar(ctx,x,y,r,seed,time){
 const tick=Math.floor(time/135);ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(tick*.18+seed)*.035);
 for(let pass=0;pass<3;pass++){ctx.beginPath();for(let i=0;i<=10;i++){const a=(i%10)*Math.PI/5-Math.PI/2,rad=i%2?r*.42:r,jitter=(random(seed+i*3+pass)-.5)*2;const px=Math.cos(a)*(rad+jitter)+pass*.5,py=Math.sin(a)*(rad+jitter);if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}ctx.strokeStyle=pass?'#3338':'#191919';ctx.lineWidth=pass?.55:1.1;ctx.stroke();}ctx.restore();
}
function beamBackground(ctx,time){
 ctx.fillStyle='#e9e9e9';ctx.fillRect(0,0,FRAME.w,FRAME.h);ctx.fillStyle='#262626';
 for(let y=8;y<FRAME.h;y+=16)for(let x=8;x<FRAME.w;x+=16){ctx.beginPath();ctx.arc(x+(y%32?8:0),y,.95,0,Math.PI*2);ctx.fill();}
 const tick=Math.floor(time/150);ctx.strokeStyle='#333';ctx.lineWidth=1.2;
 for(let i=0;i<8;i++){ctx.beginPath();const start=i*240-90;ctx.moveTo(start,0);for(let y=0;y<=FRAME.h;y+=18)ctx.lineTo(start+Math.sin(y/130+i)*38+Math.sin(y/43+i)*5+Math.sin(tick*.13+i)*2,y);ctx.stroke();}
 for(let i=0;i<18;i++)pencilStar(ctx,65+random(i+10)*(FRAME.w-130),50+random(i+110)*(FRAME.h-100),17+random(i+24)*25,i+50,time);
}
function beam(ctx,eye,end,time,elapsed,faceWidth,seed){
 const dx=end.x-eye.x,dy=end.y-eye.y,fullLength=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),growth=1-Math.pow(1-Math.min(1,elapsed/180),3),length=fullLength*growth,tick=Math.floor(time/65),pulse=.91+Math.sin(time/46+seed)*.09,root=Math.max(34,faceWidth*.14);
 ctx.save();ctx.translate(eye.x,eye.y);ctx.rotate(angle);ctx.scale(1,pulse);ctx.fillStyle='#fb4b9c';ctx.shadowColor='#fb4b9c';ctx.shadowBlur=36;
 // A broad continuous stream with many small splintered edges, rather than a few large triangles.
 ctx.beginPath();ctx.moveTo(0,0);const steps=56;
 for(let i=1;i<=steps;i++){const u=i/steps,width=root*.45+Math.sqrt(u)*root*1.8,jag=(random(i+tick*61+seed)-.45)*root*.65;ctx.lineTo(length*u,-width-jag);}
 for(let i=steps;i>=1;i--){const u=i/steps,width=root*.45+Math.sqrt(u)*root*1.8,jag=(random(i+tick*67+seed+300)-.45)*root*.65;ctx.lineTo(length*u,width+jag);}ctx.closePath();ctx.fill();
 // Short branching bolts snap outward along the stream.
 for(let i=0;i<7;i++){const u=.12+random(i+seed)*.78,x=length*u,sign=i%2?1:-1,w=root*(.6+u),reach=root*(1.5+random(i+tick+seed)*1.3);ctx.beginPath();ctx.moveTo(x-root*.6,sign*w*.6);ctx.lineTo(x+root*.15,sign*(w+reach));ctx.lineTo(x+root*.65,sign*(w+reach*.35));ctx.lineTo(x+root*1.3,sign*(w+reach*.55));ctx.lineTo(x+root*.65,sign*w*.5);ctx.closePath();ctx.fill();}
 ctx.shadowBlur=23;ctx.beginPath();for(let i=0;i<32;i++){const a=i/32*Math.PI*2,r=(i%2?.42:1.5+random(i+tick+seed)*.7)*root*Math.min(1,elapsed/90);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();
 ctx.shadowBlur=0;ctx.strokeStyle='#fb4b9c';ctx.lineWidth=4;for(let i=0;i<5;i++){const a=(random(i+tick+seed)*2-1)*1.1,dist=root*(2.4+random(i+tick)*1.6);ctx.beginPath();ctx.moveTo(Math.cos(a)*dist,Math.sin(a)*dist);ctx.lineTo(Math.cos(a)*(dist+root*.45),Math.sin(a)*(dist+root*.45));ctx.stroke();}ctx.restore();
}
export function beamEnd(face,eye,loc){
 const mid=face?(face.eyes[0].x+face.eyes[1].x)/2:0,span=face?Math.max(.015,Math.abs(face.eyes[1].x-face.eyes[0].x)):1,yaw=face?-(face.nose.x-mid)/span:0;
 const direction=Math.abs(yaw)>.12?Math.sign(yaw):1;
 const roll=Math.atan2(loc.eyes[1].y-loc.eyes[0].y,loc.eyes[1].x-loc.eyes[0].x);const slope=Math.tan(roll);
 return{x:direction>0?FRAME.w+20:-20,y:eye.y+Math.max(-.7,Math.min(.7,slope))*((direction>0?FRAME.w+20:-20)-eye.x)};
}
function kaboomBackground(ctx,time=0){
 ctx.fillStyle='white';ctx.fillRect(0,0,FRAME.w,FRAME.h);const cx=FRAME.w*.5,cy=FRAME.h*.52;ctx.fillStyle='#000';const phase=Math.floor(time/125)*.65;
 for(let i=0;i<34;i++){const angle=i/34*Math.PI*2+Math.sin(phase+i*1.7)*.004,spread=.025+random(i+21)*.052,near=(190+random(i+40)*200)*(1+Math.sin(phase+i*.83)*.055),far=1900;
  const point=(a,r)=>[cx+Math.cos(a)*r,cy+Math.sin(a)*r];ctx.beginPath();ctx.moveTo(...point(angle-spread,far));ctx.lineTo(...point(angle-spread*.7,near*2.2));ctx.lineTo(...point(angle-spread*1.3,near*2.4));ctx.lineTo(...point(angle,near));ctx.lineTo(...point(angle+spread*.25,near*2));ctx.lineTo(...point(angle+spread*.8,near*1.8));ctx.lineTo(...point(angle+spread,far));ctx.closePath();ctx.fill();}
}
export class CartoonRenderer{
 constructor(background,effects,art){this.bg=background;this.fx=effects;this.b=background.getContext('2d');this.f=effects.getContext('2d');const scale=Math.min(1,Math.max(.4,innerWidth/1920));background.width=Math.round(FRAME.w*scale);background.height=Math.round(FRAME.h*scale);effects.width=Math.round(1920*scale);effects.height=Math.round(1080*scale);this.b.setTransform(scale,0,0,scale,0,0);this.f.setTransform(scale,0,0,scale,0,0);this.art=art;this.base=document.createElement('canvas');this.base.width=FRAME.w;this.base.height=FRAME.h;this.base.getContext('2d').drawImage(art.room,FRAME.x,FRAME.y,FRAME.w,FRAME.h,0,0,FRAME.w,FRAME.h);this.motion=new RoomMotion(this.base);this.backgroundCache=new Map();}
 halftone(ctx){
  // Rasterize once as a single transparent layer; repeating GPU tiles can expose seams.
  if(!this.halftoneLayer){const layer=document.createElement('canvas');layer.width=FRAME.w;layer.height=FRAME.h;const ink=layer.getContext('2d');ink.fillStyle='#000';ink.beginPath();for(let y=5;y<FRAME.h+20;y+=10)for(let x=(Math.floor((y-5)/10)%2?15:5);x<FRAME.w+20;x+=20){ink.moveTo(x+1.8,y);ink.arc(x,y,1.8,0,Math.PI*2);}ink.fill();this.halftoneLayer=layer;}
  ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha*=.22;ctx.drawImage(this.halftoneLayer,0,0);ctx.restore();
 }

 locations(data,person,effect){const face=data?.face||effect?.face;if(face&&person?.visible){const eyes=face.eyes.map(p=>person.project(p)),head=person.project(face.forehead);return{eyes,head,faceWidth:Math.hypot(eyes[0].x-eyes[1].x,eyes[0].y-eyes[1].y)*2.5};}return{eyes:[{x:FRAME.w*.47,y:FRAME.h*.29},{x:FRAME.w*.59,y:FRAME.h*.29}],head:{x:FRAME.w*.53,y:FRAME.h*.17},faceWidth:280};}
 glass(effect,data,person){const h=data?.hands?.find(h=>h.id===effect.hand)||data?.hands?.[0],p=h&&person?.visible?person.project(h.points[0]):{x:FRAME.w*.55,y:FRAME.h*.63},size=FRAME.h*.55;return{x:p.x-size*.88,y:p.y-size*.91,size,cx:p.x-size*.58,cy:p.y-size*.61,r:size*.295};}
 eyeFrames(effect,data,person){
  if(effect?.kind!=='eyes')return;
  const face=data?.face||effect.face,closed=face?.eyeClosed||[false,false],selected=effect.eyes||[0,1];if(!selected.length)return;
  const loc=this.locations(data,person,effect),fx=this.f,w=1.04*Math.min(loc.faceWidth*.37,Math.hypot(loc.eyes[0].x-loc.eyes[1].x,loc.eyes[0].y-loc.eyes[1].y)*.94);
  fx.save();fx.globalAlpha=effect.alpha;
  for(const index of selected){const p=loc.eyes[index],sprite=closed[index]?this.art.eyesClosed:this.art.eyes[index],h=w*sprite.height/sprite.width;fx.save();fx.translate(p.x+FRAME.x,p.y+FRAME.y);if(closed[index]&&index===1)fx.scale(-1,1);fx.drawImage(sprite,-w*.5,-h*.5,w,h);fx.restore();}fx.restore();
 }
 draw(effect,data,person,time){const signature=(effect?.kind||"room")+":"+(effect?.start||0),eyeSignature=effect?.kind==='eyes'?(data?.face?.eyeClosed||[]).join(","):'',eyeChanged=eyeSignature!==this.lastEyeSignature;if(time>0&&!eyeChanged&&this.lastSignature===signature&&(time-this.lastDraw<1000/15-.5||(!effect&&Math.floor(time/125)===this.motion.tick)))return;this.lastEyeSignature=eyeSignature;this.lastSignature=signature;this.lastDraw=time;let ctx=this.b;const fx=this.f;ctx.clearRect(0,0,FRAME.w,FRAME.h);const room=this.motion.draw(time);ctx.drawImage(room,0,0);fx.clearRect(0,0,1920,1080);if(!effect)return;const{kind,alpha}=effect,loc=this.locations(data,person,effect),baseCtx=ctx,overlay=['nooo','sorry','beam','kaboom'].includes(kind);
 if(overlay){
  // Composite the entire effect background once, so overlapping graphics still total 80%.
  const layer=this.effectLayer||(this.effectLayer=document.createElement('canvas'));
  if(layer.width!==this.bg.width||layer.height!==this.bg.height){layer.width=this.bg.width;layer.height=this.bg.height;}
  ctx=layer.getContext('2d');ctx.setTransform(baseCtx.getTransform());ctx.clearRect(0,0,FRAME.w,FRAME.h);
 }
 ctx.save();ctx.globalAlpha=overlay?1:alpha;
 if(['nooo'].includes(kind))burst(ctx,time,kind);
 if(kind==='sorry'){
  ctx.save();ctx.translate(FRAME.w/2,FRAME.h/2);ctx.rotate(time/1800);const size=Math.hypot(FRAME.w,FRAME.h)*1.08;ctx.drawImage(this.art.spiral,-size/2,-size/2,size,size);ctx.restore();
  this.halftone(ctx);

 }
 if(kind==='beam'){const tick=Math.floor(time/125);if(this.beamTick!==tick){this.beamTick=tick;const c=this.beamCache||(this.beamCache=document.createElement('canvas'));if(c.width!==FRAME.w||c.height!==FRAME.h){c.width=FRAME.w;c.height=FRAME.h;}const b=c.getContext('2d');burst(b,time,'beam');b.strokeStyle='#111';b.lineWidth=2;for(let x=100;x<1600;x+=190){b.beginPath();b.moveTo(x,0);for(let y=0;y<864;y+=40)b.lineTo(x+Math.sin(y/100+x+time/400)*14,y);b.stroke();}}ctx.drawImage(this.beamCache,0,0);}
 if(kind==='kaboom'){
  if(!this.kaboomCache){this.kaboomCache=document.createElement('canvas');this.kaboomCache.width=FRAME.w;this.kaboomCache.height=FRAME.h;}const tick=Math.floor(time/125);if(this.kaboomTick!==tick){this.kaboomTick=tick;kaboomBackground(this.kaboomCache.getContext('2d'),time);}ctx.drawImage(this.kaboomCache,0,0);this.halftone(ctx);

 }
 if(kind==='magnify'){const g=this.glass(effect,data,person);ctx.save();ctx.beginPath();ctx.arc(g.cx,g.cy,g.r,0,Math.PI*2);ctx.clip();ctx.translate(g.cx,g.cy);ctx.scale(2.25,2.25);ctx.drawImage(room,-g.cx,-g.cy);ctx.restore();}
 ctx.restore();
 if(overlay){baseCtx.save();baseCtx.setTransform(1,0,0,1,0,0);baseCtx.globalAlpha=alpha*.8;baseCtx.drawImage(this.effectLayer,0,0);baseCtx.restore();}
 if(kind==='sorry'){ctx=baseCtx;ctx.save();ctx.globalAlpha=alpha;
  // Ten independent comment lanes, drawn below the segmented person and bubble.
  for(let i=0;i<10;i++){const w=240+(i%3)*65,h=w*this.art.srryStream.height/this.art.srryStream.width,travel=FRAME.w+w+120,x=((effect.elapsed*(1.5+i%3*.28)+i*217)%(travel))-w;ctx.save();ctx.translate(x,35+i*(FRAME.h-90)/10+Math.sin(Math.floor(time/120)+i)*2);ctx.rotate(Math.sin(i+Math.floor(time/120))*.012);ctx.drawImage(this.art.srryStream,0,0,w,h);ctx.restore();}
 ctx.restore();}
 fx.save();fx.globalAlpha=alpha;
 const wobble=(x,y,angle)=>{const t=Math.floor(time/125);fx.translate(x+Math.sin(t*1.7)*2,y+Math.cos(t*1.3)*2);fx.rotate(Math.sin(t)*angle);fx.scale(1+Math.sin(t*.9)*.007,1+Math.cos(t*.8)*.009);};
 if(kind==='nooo'){fx.save();wobble(1050,670,.035);const bounce=effect.elapsed<220?.3+.7*Math.min(1,effect.elapsed/170):1;fx.scale(bounce,bounce);fx.drawImage(this.art.noooo,0,0,820,412);fx.restore();}
 if(kind==='sorry'){fx.save();wobble(1220+Math.sin(time/250)*7,30+Math.cos(time/310)*7,.025);fx.drawImage(this.art.sorry,0,0,625,330);fx.restore();for(let i=0;i<4;i++)drop(fx,loc.head.x+FRAME.x+(i-1.5)*loc.faceWidth*.37,Math.max(100,loc.head.y+FRAME.y-65)+Math.sin(i)*30,43+i%2*14,time);}
 if(kind==='beam'){fx.save();fx.translate(FRAME.x,FRAME.y);loc.eyes.forEach((eye,i)=>beam(fx,eye,beamEnd(data?.face||effect.face,eye,loc),time,effect.elapsed,loc.faceWidth,i*71));fx.restore();fx.save();wobble(10,30,.035);fx.drawImage(this.art.beam,0,0,440,440*this.art.beam.height/this.art.beam.width);fx.restore();}
 if(kind==='kaboom'){fx.save();wobble(65,735,.022);fx.drawImage(this.art.kaboom,0,0,1785,375);fx.restore();}
 if(kind==='magnify'){const g=this.glass(effect,data,person);fx.drawImage(this.art.glass,g.x+FRAME.x,g.y+FRAME.y,g.size,g.size*this.art.glass.height/this.art.glass.width);}
 this.eyeFrames(effect,data,person);

 fx.restore();}
}
