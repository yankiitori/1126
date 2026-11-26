// Gesture state uses palm scale as a perspective depth cue, never world-landmark z.
export class SlimeHands {
 constructor(){this.reset();}
 reset(){this.hands=new Map();}
 update(hands,time){
  const sources=[],tethers=[],throws=[],seen=new Set();
  for(const h of hands){
   seen.add(h.id);let s=this.hands.get(h.id);
   if(!s){s={seen:time,last:time,x:h.x,y:h.y,size:h.depthSize||h.size,loaded:false,gripping:false,peak:0,trough:0,armed:0,cooldown:0,openSince:0,anchor:null};this.hands.set(h.id,s);}
   const elapsed=time-s.last,dt=Math.max(.016,Math.min(.15,elapsed/1000)),depth=h.depthSize||h.size,prior=s.size;
   if(elapsed>350){s.loaded=false;s.gripping=false;s.armed=0;s.peak=depth;s.openSince=0;}
   s.seen=time;
   if(h.open){
    if(!s.openSince)s.openSince=time;
    s.loaded=true;s.loadedUntil=time+7000;s.gripping=false;
    sources.push({id:'palm-'+h.id,x:h.x,y:h.y,width:h.width});
    if(!s.peak)s.peak=depth;
    s.peak=Math.max(depth,s.peak*Math.exp(-dt*.08));
    if(time>s.cooldown&&time-s.openSince>150&&depth<s.peak*.81){if(!s.armed)s.armed=time;s.trough=s.trough?Math.min(s.trough,depth):depth;}
    if(s.armed){
     s.trough=Math.min(s.trough,depth);
     const approach=Math.log(Math.max(.001,depth)/Math.max(.001,prior))/dt;
     if(time-s.armed>1500){s.armed=0;s.trough=0;s.peak=depth;}
     else if(depth>s.trough*1.32&&approach>1.05&&time>s.cooldown){
      throws.push({x:h.x,y:h.y,width:h.width,strength:Math.min(1.7,depth/s.trough)});s.cooldown=time+1600;s.armed=0;s.trough=0;s.peak=depth;s.loaded=false;s.loadedUntil=0;
     }
    }
   }else{
    s.openSince=0;s.armed=0;s.trough=0;s.peak=depth;
    if(h.grip&&s.loaded&&time<s.loadedUntil){
     if(!s.gripping){s.anchor={x:s.x,y:s.y+h.width*.65,vx:0,vy:0};s.gripping=true;}
     const a=s.anchor;
     // A heavy gel mass lags behind the fist; the tether stretches before following.
     a.vx+=((h.x-a.x)*2.0-a.vx*3.0)*dt;a.vy+=((h.y+h.width*.8-a.y)*1.6+35-a.vy*3.0)*dt;a.x+=a.vx*dt;a.y+=a.vy*dt;
     tethers.push({id:'held-'+h.id,owner:h.owner||'unassigned',a:{x:h.x,y:h.y},b:{x:a.x,y:a.y},width:h.width,grip:true});s.loadedUntil=time+7000;
    }else{s.gripping=false;if(time>s.loadedUntil)s.loaded=false;}
   }
   s.x=h.x;s.y=h.y;s.size=depth;s.last=time;
  }
  for(const [id,s]of this.hands)if(!seen.has(id)&&time-s.seen>350)this.hands.delete(id);
  const owners=new Map();for(const tether of tethers){if(!owners.has(tether.owner))owners.set(tether.owner,[]);owners.get(tether.owner).push(tether);}
  for(const [owner,hands]of owners)if(hands.length===2){const a=hands[0].a,b=hands[1].a,d=Math.hypot(b.x-a.x,b.y-a.y);if(d<Math.max(hands[0].width,hands[1].width)*8)tethers.push({id:'two-hand-stretch-'+owner,a,b,width:Math.min(hands[0].width,hands[1].width)*1.25,grip:true});}
  return{sources,tethers,throws};
 }
}

export function describeHand(points,label,world){
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0)),span=distance(points[5],points[17]);let curled=0;
 for(const [tip,pip]of [[8,6],[12,10],[16,14],[20,18]])if(distance(points[tip],points[0])<distance(points[pip],points[0])*1.15)curled++;
 const pinched=distance(points[4],points[8])<span*.45;
 // Only an already-loaded hand can use this grip, so a bare fist/back cannot emit gel.
 return{grip:curled>=2||pinched,curl:curled/4,depthSize:(distance(points[5],points[17])+distance(points[0],points[9]))*.5};
}
