const distance=(a,b,aspect=1)=>Math.hypot(a.x-b.x,(a.y-b.y)*aspect);
export function handShape(points,aspect=1){const wrist=points[0],span=Math.max(.01,distance(points[5],points[17],aspect)),fingers=[[8,6],[12,10],[16,14],[20,18]].map(([tip,pip])=>distance(points[tip],wrist,aspect)>distance(points[pip],wrist,aspect)*1.14);return{points,fingers,fist:fingers.every(x=>!x),open:fingers.every(Boolean),index:fingers[0]&&!fingers[1]&&!fingers[2]&&!fingers[3],two:fingers[0]&&fingers[1]&&!fingers[2]&&!fingers[3],ok:distance(points[4],points[8],aspect)<span*.65&&fingers.slice(1).some(Boolean),span,center:{x:(points[0].x+points[5].x+points[17].x)/3,y:(points[0].y+points[5].y+points[17].y)/3}};}
class Oscillation{constructor(threshold){this.threshold=threshold;this.reset();}reset(){this.extreme=null;this.direction=0;this.turns=[];this.readyUntil=0;}update(value,time){if(this.extreme===null){this.extreme=value;return false;}if(!this.direction){if(Math.abs(value-this.extreme)>this.threshold){this.direction=Math.sign(value-this.extreme);this.extreme=value;}}else if((value-this.extreme)*this.direction>0)this.extreme=value;else if(Math.abs(value-this.extreme)>this.threshold){this.turns.push(time);this.turns=this.turns.filter(t=>time-t<1300);this.direction*=-1;this.extreme=value;if(this.turns.length>=2)this.readyUntil=time+420;}return time<this.readyUntil;}}
export class CartoonGestures{
 constructor(){this.reset();}
 reset(){this.head=new Oscillation(.018);this.wave=new Oscillation(.035);this.candidate=null;this.latest=null;this.since=0;this.latch=null;this.released=0;}
 classify(data,time){
  const aspect=data.aspect||1,hands=(data.hands||[]).map(h=>({...handShape(h.points,aspect),id:h.id,palmFacing:h.palmFacing})),face=data.face;
  if(face){
   const fw=Math.max(.04,distance(face.eyes[0],face.eyes[1],aspect)*2.3),eyes=[];
   for(const h of hands)if(h.ok){
    // The eye sits inside the loop, away from the thumb/index contact point.
    const ring=[3,4,6,8].reduce((p,i)=>({x:p.x+h.points[i].x/4,y:p.y+h.points[i].y/4}),{x:0,y:0});
    const pinch={x:(h.points[4].x+h.points[8].x)/2,y:(h.points[4].y+h.points[8].y)/2};
    const proximity=face.eyes.map(eye=>Math.min(distance(ring,eye,aspect),distance(pinch,eye,aspect)));
    const nearest=proximity[1]<proximity[0]?1:0;
    if(proximity[nearest]<fw*.42)eyes.push(nearest);
   }
   if(eyes.length)return{kind:'eyes',eyes:[...new Set(eyes)]};
   if(hands.length>=2&&hands.every(h=>h.two)&&hands.every(h=>Math.min(...face.eyes.map(eye=>distance(h.points[8],eye,aspect)))<fw*.48))return{kind:'beam'};
  }
  if(hands.length>=2&&hands.every(h=>h.index)&&distance(hands[0].points[8],hands[1].points[8],aspect)<(hands[0].span+hands[1].span)*.34)return{kind:'sorry'};
  const fists=hands.filter(h=>h.fist);
  if(fists.length>=2)return{kind:'kaboom'};
  if(fists.length===1)return{kind:'magnify',hand:fists[0].id};
  if(face){const x=(face.eyes[0].x+face.eyes[1].x)/2,yaw=(face.nose.x-x)/Math.max(.02,Math.abs(face.eyes[1].x-face.eyes[0].x)),head=this.head.update(x+yaw*.12,time),palm=hands.find(h=>h.open&&h.palmFacing!==false),wave=palm?this.wave.update(palm.center.x,time):false;if(head&&wave)return{kind:'nooo'};}
  return null;
 }
 update(data,time){const candidate=this.classify(data,time);this.latest=candidate;if(!candidate){if(!this.released)this.released=time;if(time-this.released>220)this.latch=null;this.candidate=null;return null;}this.released=0;if(this.candidate!==candidate.kind){this.candidate=candidate.kind;this.since=time;return null;}if(time-this.since<110||this.latch===candidate.kind)return null;this.latch=candidate.kind;return candidate;}
}
export class EffectTimeline{
 constructor(){this.current=null;}
 trigger(kind,payload,time,force=false){const persistent=this.current&&['magnify','eyes'].includes(this.current.kind);if(this.current&&!persistent&&time-this.current.start<3550&&!force)return false;this.current={kind,...payload,start:time,lastPoseAt:time};return true;}
 updatePose(candidate,time){if(!this.current&&candidate?.kind==='magnify')this.trigger('magnify',{...candidate,poseBound:true},time);if(this.current?.kind==='magnify'&&this.current.poseBound&&candidate?.kind==='magnify'){this.current.hand=candidate.hand;this.current.lastPoseAt=time;}}
 at(time){if(!this.current)return null;const elapsed=time-this.current.start;
  if(this.current.kind==='magnify'&&this.current.poseBound&&time-this.current.lastPoseAt>300){this.current=null;return null;}
  if(['magnify','eyes'].includes(this.current.kind))return{...this.current,elapsed,alpha:1};
  if(elapsed>=3550){this.current=null;return null;}return{...this.current,elapsed,alpha:elapsed<=3000?1:1-(elapsed-3000)/550};
 }
 clear(){this.current=null;}
}
