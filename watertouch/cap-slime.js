// Slow, cohesive gel: broad source mound, stretched necks and heavy rounded tips.
function smoothSide(ctx,points){
 for(let i=1;i<points.length;i++){const a=points[i],b=points[i+1];if(b)ctx.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2);else ctx.lineTo(a.x,a.y);}
}
export function gelRibbon(ctx,nodes,width,offset,phase,now,opacity=1){
 if(nodes.length<2)return;
 const centers=nodes.map((p,i)=>{const t=i/(nodes.length-1),neck=.40+.10*Math.sin(t*5+phase),tip=Math.exp(-(((t-.94)/.12)**2))*.34,root=Math.exp(-t*12)*.16;return{x:p.x+offset+Math.sin(t*4+phase)*width*.07*t,y:p.y,r:width*(neck+tip+root),age:p.age};});
 const left=[],right=[];
 for(let i=0;i<centers.length;i++){const p=centers[i],a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)],d=Math.max(.1,Math.hypot(b.x-a.x,b.y-a.y)),nx=(b.y-a.y)/d,ny=-(b.x-a.x)/d;left.push({x:p.x-nx*p.r,y:p.y-ny*p.r});right.push({x:p.x+nx*p.r,y:p.y+ny*p.r});}
 const tail=centers.at(-1),first=centers[0],fade=Math.min(1,(4.8-first.age)*1.4)*opacity;
 const path=new Path2D();path.moveTo(left[0].x,left[0].y);smoothSide(path,left);path.quadraticCurveTo(tail.x-tail.r*.8,tail.y+tail.r*1.7,tail.x,tail.y+tail.r*1.7);path.quadraticCurveTo(tail.x+tail.r*.8,tail.y+tail.r*1.7,right.at(-1).x,right.at(-1).y);smoothSide(path,[...right].reverse());path.quadraticCurveTo(first.x,first.y-width*.5,left[0].x,left[0].y);path.closePath();
 ctx.save();ctx.globalAlpha=fade*.96;ctx.shadowColor='#3b174044';ctx.shadowBlur=8;ctx.shadowOffsetX=3;ctx.shadowOffsetY=5;
 const minX=Math.min(...centers.map(p=>p.x-p.r)),maxX=Math.max(...centers.map(p=>p.x+p.r)),g=ctx.createLinearGradient(minX,0,maxX,0);
 for(const [stop,color]of [[0,'#ed2829'],[.16,'#ff6418'],[.32,'#ffda0b'],[.49,'#18b63e'],[.64,'#02b9df'],[.80,'#2255df'],[1,'#8626d6']])g.addColorStop(stop,color);
 ctx.fillStyle=g;ctx.fill(path);ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;ctx.clip(path);
 const depth=ctx.createLinearGradient(minX,0,maxX,0);depth.addColorStop(0,'#1c124c66');depth.addColorStop(.2,'#ffffff00');depth.addColorStop(.72,'#ffffff00');depth.addColorStop(1,'#1b0d5e88');ctx.fillStyle=depth;const minY=Math.min(...centers.map(p=>p.y))-width,maxY=Math.max(...centers.map(p=>p.y))+width*2;ctx.fillRect(minX-2,minY,maxX-minX+4,maxY-minY);
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const [shift,lineWidth,opacity]of [[-.24,.19,.26],[-.29,.045,.65],[.20,.055,.30]]){
  ctx.globalAlpha=fade*opacity;ctx.strokeStyle='#fff8ff';ctx.lineWidth=Math.max(1,width*lineWidth);ctx.beginPath();
  const highlight=centers.map(p=>({x:p.x+p.r*shift*2,y:p.y}));ctx.moveTo(highlight[0].x,highlight[0].y);smoothSide(ctx,highlight);ctx.stroke();
 }
 // Small translucent trapped bubbles and streaks move with the gel.
 ctx.globalAlpha=fade*.26;ctx.strokeStyle='#fff1fc';ctx.lineWidth=.8;
 for(let i=5;i<centers.length;i+=11){const p=centers[i],x=p.x+Math.sin(i*4.7+phase)*p.r*.53;ctx.beginPath();ctx.ellipse(x,p.y,1.2+width*.025,2.5+width*.045,Math.sin(i)*.3,0,Math.PI*2);ctx.stroke();}
 ctx.restore();
}
export function drawViscousSlime(ctx,streams,sources,dt,now,height){
 for(const trail of streams.values())trail.active=false;
 for(const source of sources){
  let trail=streams.get(source.id);if(!trail){trail={nodes:[],credit:0,phase:Math.random()*6.28};streams.set(source.id,trail);}
  trail.active=true;
  if(!trail.source)trail.source={...source};else{const blend=1-Math.exp(-dt*13);trail.source.x+=(source.x-trail.source.x)*blend;trail.source.y+=(source.y-trail.source.y)*blend;trail.source.width=source.width;}
  trail.credit+=dt;
  while(trail.credit>=.045){trail.credit-=.045;trail.nodes.unshift({x:trail.source.x,y:trail.source.y,vx:0,vy:6,age:0,width:source.width});}
 }
 for(const [key,trail]of streams){
  for(const p of trail.nodes){p.age+=dt;p.vy+=(100-p.vy*1.25)*dt;p.vx+=(Math.sin(p.age*2.5+trail.phase)*4-p.vx*2.8)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;}
  // Viscous lateral coupling avoids the independent, jagged motion of strings.
  for(let i=1;i<trail.nodes.length-1;i++){const p=trail.nodes[i];p.x+=((trail.nodes[i-1].x+trail.nodes[i+1].x)*.5-p.x)*Math.min(.35,dt*5);}
  trail.nodes=trail.nodes.filter(p=>p.age<4.8&&p.y<height+100);
  const nodes=trail.active?[{...trail.source,age:0},...trail.nodes]:trail.nodes;
  if(!nodes.length){streams.delete(key);continue;}
  // Break a stretched connection after a large hand jump instead of covering the face.
  const groups=[];let group=[];for(const p of nodes){if(group.length&&Math.hypot(p.x-group.at(-1).x,p.y-group.at(-1).y)>100){groups.push(group);group=[];}group.push(p);}if(group.length)groups.push(group);
  const width=trail.source.width;
  for(const part of groups){
   gelRibbon(ctx,part.slice(0,Math.max(2,Math.ceil(part.length*.64))),width*.40,-width*.36,trail.phase+1,now);
   gelRibbon(ctx,part.slice(0,Math.max(2,Math.ceil(part.length*.82))),width*.37,width*.35,trail.phase+3,now);
   gelRibbon(ctx,part,width*.72,0,trail.phase,now);
  }
 }
}
