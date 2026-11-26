import {FRAME} from './art.js';
// Keep the intended rate without dropping every other almost-on-time frame.
export class FrameCadence{
 constructor(fps){this.interval=1000/fps;this.reset();}
 reset(time=0){this.next=time;}
 due(time){if(time+.5<this.next)return false;this.next+=Math.max(1,Math.floor((time-this.next)/this.interval)+1)*this.interval;if(this.next<=time+.5)this.next+=this.interval;return true;}
}
// Conservative bounds include two mask texels of bilinear filtering plus the outline.
export function maskRenderRect(bounds,t,width,height,maskWidth,maskHeight,stroke){
 if(!bounds||!maskWidth||!maskHeight)return null;
 const sx=width/FRAME.w,sy=height/FRAME.h,padX=stroke+2*t.w/maskWidth,padY=stroke+2*t.h/maskHeight;
 const left=Math.max(0,Math.floor((t.x+(1-bounds[2])*t.w-padX)*sx));
 const right=Math.min(width,Math.ceil((t.x+(1-bounds[0])*t.w+padX)*sx));
 const bottom=Math.max(0,Math.floor((FRAME.h-t.y-bounds[3]*t.h-padY)*sy));
 const top=Math.min(height,Math.ceil((FRAME.h-t.y-bounds[1]*t.h+padY)*sy));
 return{x:left,y:bottom,w:Math.max(0,right-left),h:Math.max(0,top-bottom)};
}
