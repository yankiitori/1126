// Screen-space signed distance field from the actual HumanSeg confidence mask.
export class BodySurface {
 constructor(width,height){this.resize(width,height);}
 resize(width,height){this.width=width;this.height=height;this.cols=Math.min(192,Math.round(width/3));this.rows=Math.min(256,Math.round(this.cols*height/width));this.sx=width/(this.cols-1);this.sy=height/(this.rows-1);const n=this.cols*this.rows;this.confidence=new Float32Array(n);this.field=new Float32Array(n).fill(10000);this.outside=new Float32Array(n);this.inside=new Float32Array(n);this.updated=-Infinity;this.present=false;}
 update(mask,mw,mh,scale,now){
  const w=this.cols,h=this.rows;let solid=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=1-((x/(w-1)-.5)*scale[0]+.5),v=(y/(h-1)-.5)*scale[1]+.5;
   const mx=Math.max(0,Math.min(mw-1,Math.round(u*(mw-1)))),my=Math.max(0,Math.min(mh-1,Math.round(v*(mh-1)))),i=y*w+x;
   const value=mask[my*mw+mx]/255;
   this.confidence[i]=now-this.updated>500?value:this.confidence[i]*.25+value*.75;
   const occupied=this.confidence[i]>.6;solid+=occupied;
   this.outside[i]=occupied?0:10000;this.inside[i]=occupied?10000:0;
  }
  const diag=Math.hypot(this.sx,this.sy),sx=this.sx,sy=this.sy;
  for(const a of [this.outside,this.inside]){
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let d=a[i];if(x)d=Math.min(d,a[i-1]+sx);if(y)d=Math.min(d,a[i-w]+sy);if(x&&y)d=Math.min(d,a[i-w-1]+diag);if(x<w-1&&y)d=Math.min(d,a[i-w+1]+diag);a[i]=d;}
   for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;let d=a[i];if(x<w-1)d=Math.min(d,a[i+1]+sx);if(y<h-1)d=Math.min(d,a[i+w]+sy);if(x<w-1&&y<h-1)d=Math.min(d,a[i+w+1]+diag);if(x&&y<h-1)d=Math.min(d,a[i+w-1]+diag);a[i]=d;}
  }
  for(let i=0;i<this.field.length;i++)this.field[i]=this.outside[i]-this.inside[i];
  this.updated=now;this.present=solid>w*h*.015;
 }
 distance(x,y){
  if(x<0||x>this.width||y<0||y>this.height)return 10000;
  const u=x/this.sx,v=y/this.sy,x0=Math.min(this.cols-2,Math.floor(u)),y0=Math.min(this.rows-2,Math.floor(v)),fx=u-x0,fy=v-y0,i=y0*this.cols+x0,a=this.field;
  return (a[i]*(1-fx)+a[i+1]*fx)*(1-fy)+(a[i+this.cols]*(1-fx)+a[i+this.cols+1]*fx)*fy;
 }
 collide(p,dt,now){
  if(!this.present||now-this.updated>650)return;
  const distance=this.distance(p.x,p.y);
  if(distance>p.r+.8)return;
  let nx=(this.distance(p.x+this.sx*2,p.y)-this.distance(p.x-this.sx*2,p.y))/(4*this.sx),ny=(this.distance(p.x,p.y+this.sy*2)-this.distance(p.x,p.y-this.sy*2))/(4*this.sy);
  const magnitude=Math.hypot(nx,ny);
  if(magnitude<.05){p.vy=-10;return;}
  nx/=magnitude;ny/=magnitude;
  const push=Math.min(35,Math.max(0,p.r-distance));p.x+=nx*push;p.y+=ny*push;
  const vn=p.vx*nx+p.vy*ny;
  if(vn<0){p.vx-=vn*nx*1.04;p.vy-=vn*ny*1.04;}
  if(dt===0)return;
  // Coulomb friction: static on a gentle surface; kinetic on a steeper one.
  const tx=-ny,ty=nx,normalForce=150*Math.max(0,-ny),tangentGravity=150*ty;
  let vt=p.vx*tx+p.vy*ty;
  if(normalForce>0&&Math.abs(vt)<5&&Math.abs(tangentGravity)<.78*normalForce){p.vx=0;p.vy=0;p.supported=true;}
  else{const friction=Math.min(Math.abs(vt),.5*normalForce*dt);vt-=Math.sign(vt)*friction;p.vx=vt*tx;p.vy=vt*ty;}
 }
}

export class SnowPhysics {
 constructor(surface){this.surface=surface;this.particles=[];this.time=0;}
 add(x,y){if(this.particles.length>=1100)return;this.particles.push({x,y,vx:(Math.random()-.5)*20,vy:12+Math.random()*17,r:1.6+Math.random()*1.7,age:0,phase:Math.random()*6.28,supported:false});}
 step(dt,now){
  this.time+=dt;const particles=this.particles;
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.age+=dt;p.supported=false;if(p.y>this.surface.height+20||p.x< -30||p.x>this.surface.width+30||p.age>42){particles.splice(i,1);continue;}
   // Air drag keeps flakes fluttering with a finite terminal velocity.
   p.vx+=(Math.sin(this.time*1.2+p.phase)*10-p.vx*.5)*dt;p.vy+=(150-p.vy*1.45)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;this.surface.collide(p,dt,now);
  }
  // Particle contacts allow a layer of snow to support another layer.
  for(let iteration=0;iteration<2;iteration++){
   const grid=new Map(),cell=8;
   for(let i=0;i<particles.length;i++){
    const p=particles[i],cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)for(const j of grid.get(`${cx+dx},${cy+dy}`)||[]){
     const q=particles[j],rx=p.x-q.x,ry=p.y-q.y,min=p.r+q.r,d=Math.hypot(rx,ry);
     if(d>=min||d<.001)continue;
     const nx=rx/d,ny=ry/d,overlap=min-d,pWeight=q.supported?1:p.supported?0:.5,qWeight=1-pWeight;
     p.x+=nx*overlap*pWeight;p.y+=ny*overlap*pWeight;q.x-=nx*overlap*qWeight;q.y-=ny*overlap*qWeight;
     const vn=(p.vx-q.vx)*nx+(p.vy-q.vy)*ny;
     if(vn<0){p.vx-=vn*nx*pWeight;p.vy-=vn*ny*pWeight;q.vx+=vn*nx*qWeight;q.vy+=vn*ny*qWeight;}
     if(q.supported&&ny<-.45){p.supported=true;p.vx*=.7;p.vy=Math.min(0,p.vy);}else if(p.supported&&ny>.45){q.supported=true;q.vx*=.7;q.vy=Math.min(0,q.vy);}
    }
    const key=`${cx},${cy}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);
   }
   for(const p of particles)this.surface.collide(p,0,now);
  }
 }
}
