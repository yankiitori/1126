// Locally deform the original illustration; fixed patch edges avoid duplicate props.
// Repaint at eight frames per second for the hand-animated, stop-motion cadence.
export class RoomMotion{
 constructor(base){this.base=base;this.canvas=document.createElement('canvas');this.canvas.width=base.width;this.canvas.height=base.height;this.ctx=this.canvas.getContext('2d');this.tick=-1;}
 draw(time){const tick=Math.floor(time/125);if(tick===this.tick)return this.canvas;this.tick=tick;const ctx=this.ctx;ctx.drawImage(this.base,0,0);
  this.warp({x:680,y:0,w:285,h:270},tick,'chandelier');
  this.warp({x:115,y:558,w:175,h:116},tick,'cup');
  this.warp({x:1220,y:558,w:226,h:240},tick,'cat');
  return this.canvas;
 }
 warp(rect,tick,kind){const{x,y,w,h}=rect,cols=Math.ceil(w/24),rows=Math.ceil(h/24),phase=tick*.20;
  const point=(u,v)=>{const edge=Math.sin(Math.PI*u)*Math.sin(Math.PI*v),sway=kind==='chandelier'?Math.sin(phase*.7)*8*v:kind==='cup'?Math.sin(phase*.9)*4:Math.sin(phase*.65+v*1.5)*6*(1-v*.6),rise=kind==='cup'?Math.sin(phase*1.4)*2:kind==='cat'?Math.sin(phase*.8)*3:Math.cos(phase)*1.5;return{x:x+u*w+sway*edge,y:y+v*h+rise*edge};};
  const source=(u,v)=>({x:x+u*w,y:y+v*h});
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const u=i/cols,v=j/rows,u1=(i+1)/cols,v1=(j+1)/rows,s=[source(u,v),source(u1,v),source(u,v1),source(u1,v1)],d=[point(u,v),point(u1,v),point(u,v1),point(u1,v1)];this.triangle([s[0],s[1],s[2]],[d[0],d[1],d[2]]);this.triangle([s[1],s[3],s[2]],[d[1],d[3],d[2]]);}
 }
 triangle(s,d){const ctx=this.ctx,[a,b,c]=s,[p,q,r]=d,det=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y),m11=((q.x-p.x)*(c.y-a.y)-(r.x-p.x)*(b.y-a.y))/det,m12=((q.y-p.y)*(c.y-a.y)-(r.y-p.y)*(b.y-a.y))/det,m21=((r.x-p.x)*(b.x-a.x)-(q.x-p.x)*(c.x-a.x))/det,m22=((r.y-p.y)*(b.x-a.x)-(q.y-p.y)*(c.x-a.x))/det;
  ctx.save();ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.lineTo(r.x,r.y);ctx.closePath();ctx.clip();ctx.setTransform(m11,m12,m21,m22,p.x-m11*a.x-m21*a.y,p.y-m12*a.x-m22*a.y);ctx.drawImage(this.base,0,0);ctx.restore();
 }
}
