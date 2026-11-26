// Separate close/reopen thresholds keep real eyelid tracking stable around a blink.
export class EyeClosureTracker{
 constructor(){this.reset();}
 reset(){this.closed=[false,false];return [...this.closed];}
 update({scores=[],ratios=[]}={}){
  for(let i=0;i<2;i++){
   if(Number.isFinite(scores[i])){if(this.closed[i]){if(scores[i]<.35)this.closed[i]=false;}else if(scores[i]>.60)this.closed[i]=true;}
   else if(Number.isFinite(ratios[i])){if(this.closed[i]){if(ratios[i]>.23)this.closed[i]=false;}else if(ratios[i]<.16)this.closed[i]=true;}
  }
  return [...this.closed];
 }
}
export function eyeAspect(points,[outer,inner,upper,lower],aspect=1){
 const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)*aspect);
 return distance(points[upper],points[lower])/Math.max(.0001,distance(points[outer],points[inner]));
}
