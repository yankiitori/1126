import {gelRibbon} from './cap-slime.js';
const colors=['#ed2829','#ff6418','#ffda0b','#18b63e','#02b9df','#2255df','#8626d6'];
export function drawElasticSlime(ctx,ropes,targets,dt,now){
 for(const rope of ropes.values())rope.active=false;
 for(const target of targets){
  let rope=ropes.get(target.id);
  if(!rope){const nodes=Array.from({length:22},(_,i)=>{const t=i/21,x=target.a.x+(target.b.x-target.a.x)*t,y=target.a.y+(target.b.y-target.a.y)*t;return{x,y,oldX:x,oldY:y};});rope={nodes,rest:Math.max(target.width*1.6,Math.hypot(target.b.x-target.a.x,target.b.y-target.a.y)*1.05),release:0,phase:Math.random()*6.28};ropes.set(target.id,rope);}
  rope.active=true;rope.target=target;rope.width=target.width;
 }
 for(const [id,rope]of ropes){
  if(!rope.active)rope.release+=dt;
  if(rope.release>2.8){ropes.delete(id);continue;}
  const n=rope.nodes,count=n.length,damping=Math.pow(.91,dt*60);
  for(let i=0;i<count;i++){if(rope.active&&(i===0||i===count-1))continue;const p=n[i],vx=(p.x-p.oldX)*damping,vy=(p.y-p.oldY)*damping;p.oldX=p.x;p.oldY=p.y;p.x+=vx;p.y+=vy+130*dt*dt;}
  if(rope.active){n[0].oldX=n[0].x;n[0].oldY=n[0].y;n.at(-1).oldX=n.at(-1).x;n.at(-1).oldY=n.at(-1).y;Object.assign(n[0],rope.target.a);Object.assign(n.at(-1),rope.target.b);rope.release=0;}
  const distance=Math.hypot(n.at(-1).x-n[0].x,n.at(-1).y-n[0].y),segment=Math.max(rope.rest,distance*1.015)/(count-1);
  for(let iteration=0;iteration<7;iteration++)for(let i=0;i<count-1;i++){
   const a=n[i],b=n[i+1],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.001,Math.hypot(dx,dy)),error=(d-segment)/d;
   const fixedA=rope.active&&i===0,fixedB=rope.active&&i===count-2,weightA=fixedA?0:fixedB?1:.5,weightB=fixedB?0:fixedA?1:.5;
   a.x+=dx*error*weightA;a.y+=dy*error*weightA;b.x-=dx*error*weightB;b.y-=dy*error*weightB;
  }
  const thickness=rope.width*.75*Math.max(.24,Math.sqrt(rope.rest/Math.max(rope.rest,distance))),alpha=Math.min(1,(2.8-rope.release)/.8);
  gelRibbon(ctx,n.map(p=>({...p,age:0})),thickness,0,rope.phase,now,alpha);
 }
}

export function addScreenSplat(splats,impact,width,height){
 if(splats.length>=4)splats.shift();
 const radius=Math.min(width,height)*.40*Math.min(1.25,(impact.strength||1.4)/1.3);
 const bumps=Array.from({length:30},(_,i)=>{const a=i*2.39996,r=Math.sqrt((i+.5)/30)*.78;return{x:Math.cos(a)*r,y:Math.sin(a)*r,r:.07+Math.random()*.09};});
 splats.push({x:Math.max(width*.15,Math.min(width*.85,impact.x)),y:Math.max(height*.22,Math.min(height*.65,impact.y)),radius,age:0,phase:Math.random()*6.28,bumps});
}
function splatPath(s,scale,stretch){
 const points=Array.from({length:32},(_,i)=>{const a=i/32*Math.PI*2,r=s.radius*scale*(1+.09*Math.sin(a*5+s.phase)+.06*Math.cos(a*9-s.phase));return{x:s.x+Math.cos(a)*r*1.18,y:s.y+Math.sin(a)*r*stretch};});
 const path=new Path2D(),first=points[0],last=points.at(-1);path.moveTo((first.x+last.x)/2,(first.y+last.y)/2);
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];path.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2);}path.closePath();return path;
}
export function drawScreenSplats(ctx,splats,dt,now,width,height){
 for(let i=splats.length-1;i>=0;i--){
  const s=splats[i];s.age+=dt;
  if(s.age>6.5){splats.splice(i,1);continue;}
  const alpha=Math.min(1,(6.5-s.age)/1.5),expansion=.14+.86*(1-(1-Math.min(1,s.age/.28))**3),stretch=1+Math.max(0,s.age-.6)*.028;
  s.y+=Math.max(0,s.age-1.25)*24*dt;
  const path=splatPath(s,expansion,stretch),radius=s.radius*expansion;
  ctx.save();ctx.globalAlpha=alpha*.98;ctx.shadowColor='#16052066';ctx.shadowBlur=18;ctx.shadowOffsetY=9;
  const paint=ctx.createLinearGradient(s.x-radius*1.12,s.y-radius*.2,s.x+radius*1.12,s.y+radius*.3);colors.forEach((c,j)=>paint.addColorStop(j/(colors.length-1),c));ctx.fillStyle=paint;ctx.fill(path);ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.clip(path);
  // Soft surface folds and dimples give the splat the reference's kneaded texture.
  for(const bump of s.bumps){
   const x=s.x+bump.x*radius*1.18,y=s.y+bump.y*radius*stretch,r=bump.r*radius;
   const shade=ctx.createRadialGradient(x+r*.22,y+r*.28,r*.1,x,y,r);shade.addColorStop(0,'#18084166');shade.addColorStop(.5,'#17083122');shade.addColorStop(1,'#17083100');ctx.fillStyle=shade;ctx.fillRect(x-r,y-r,r*2,r*2);
   ctx.strokeStyle='#ffffff55';ctx.lineWidth=Math.max(1,r*.13);ctx.lineCap='round';ctx.beginPath();ctx.ellipse(x-r*.14,y-r*.12,r*.65,r*.46,-.35,Math.PI*1.08,Math.PI*1.86);ctx.stroke();
  }
  const gloss=ctx.createLinearGradient(0,s.y-radius,0,s.y+radius);gloss.addColorStop(0,'#ffffff44');gloss.addColorStop(.27,'#ffffff05');gloss.addColorStop(.8,'#00000000');gloss.addColorStop(1,'#12063744');ctx.fillStyle=gloss;ctx.fillRect(s.x-radius*1.5,s.y-radius*1.5,radius*3,radius*3.5);ctx.restore();
  if(s.age>.3)for(let drip=0;drip<5;drip++){
   const offset=(drip-2)*.34,startX=s.x+offset*radius,startY=s.y+radius*Math.sqrt(1-offset*offset)*.73,length=Math.max(0,s.age-.3-drip*.1)**1.45*(24+drip%3*13),nodes=Array.from({length:18},(_,j)=>{const t=j/17;return{x:startX+Math.sin(t*2+s.phase+drip)*radius*.025*t,y:startY+length*t,age:0};});
   gelRibbon(ctx,nodes,radius*(.10+drip%2*.035),0,s.phase+drip,now,alpha);
  }
 }
}
