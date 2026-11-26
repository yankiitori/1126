const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
export function isOpenPalm(points,label,world=points){
 const wrist=points[0],span=length(points[5],points[17]);if(span<.025)return false;
 let extended=0;
 for(const [tip,pip,mcp]of [[8,6,5],[12,10,9],[16,14,13],[20,18,17]])if(length(points[tip],wrist)>length(points[pip],wrist)*1.12&&length(points[tip],points[mcp])>span*.5)extended++;
 const a={x:world[5].x-world[0].x,y:world[5].y-world[0].y,z:(world[5].z||0)-(world[0].z||0)},b={x:world[17].x-world[0].x,y:world[17].y-world[0].y,z:(world[17].z||0)-(world[0].z||0)};
 const normal={x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x},magnitude=Math.hypot(normal.x,normal.y,normal.z);
 // Raw camera frames reach MediaPipe without the display's horizontal mirror.
 // Right/Left require opposite signs; the previous test selected the dorsal side.
 const facing=label==='Right'?normal.z<0:label==='Left'?normal.z>0:false;
 return extended===4&&facing&&Math.abs(normal.z)/Math.max(magnitude,.000001)>.5&&length(points[4],points[9])>span*.8;
}
export class ShakeDetector{
 constructor(){this.reset();}
 reset(){this.last=null;this.direction=0;this.extreme=0;this.turns=[];this.cooldown=0;}
 update(yaw,time){
  if(this.last===null){this.last=yaw;this.extreme=yaw;return false;}
  const delta=yaw-this.last;this.last=yaw;if(Math.abs(delta)<.008)return false;
  const direction=Math.sign(delta);
  if(!this.direction){this.direction=direction;this.extreme=yaw;return false;}
  if(direction===this.direction){if(direction>0)this.extreme=Math.max(this.extreme,yaw);else this.extreme=Math.min(this.extreme,yaw);}
  else if(Math.abs(yaw-this.extreme)>.10){this.turns.push(time);this.turns=this.turns.filter(t=>time-t<1400);this.direction=direction;this.extreme=yaw;if(this.turns.length>=2&&time>this.cooldown){this.cooldown=time+600;this.turns=[];return true;}}
  return false;
 }
}
export function tongueEvidence(points,pixels,width,height){
 const p=id=>({x:points[id].x*width,y:points[id].y*height}),left=p(78),right=p(308),top=p(13),bottom=p(14),lip=p(17),mw=Math.hypot(right.x-left.x,right.y-left.y),gap=Math.hypot(top.x-bottom.x,top.y-bottom.y);
 if(mw<12||gap/mw<.10)return{active:false};
 const center=(left.x+right.x)/2,x0=Math.max(0,Math.floor(center-mw*.22)),x1=Math.min(width-1,Math.ceil(center+mw*.22)),y0=Math.max(0,Math.floor(bottom.y+mw*.04)),y1=Math.min(height-1,Math.ceil(lip.y+mw*.5));
 if(y1<=y0)return{active:false};
 const redness=(x,y)=>{const i=(Math.max(0,Math.min(height-1,Math.round(y)))*width+Math.max(0,Math.min(width-1,Math.round(x))))*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];return(r-g)/(r+g+b+1);};
 const skin=(redness(center-mw*.9,lip.y+mw*.25)+redness(center+mw*.9,lip.y+mw*.25))/2;
 let count=0,total=0,rows=0,tipY=bottom.y;
 for(let y=y0;y<=y1;y+=2){let row=0,n=0;for(let x=x0;x<=x1;x+=2){const i=(y*width+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],sum=r+g+b+1,red=(r-g)/sum;const pink=r>55&&r>g*1.25&&r>b*1.04&&b>g*.95&&red>Math.max(.10,skin+.04);total++;n++;if(pink){count++;row++;}}if(row/n>.28){rows++;tipY=y;}}
 return{active:count/Math.max(1,total)>.23&&rows*2>mw*.13&&tipY>lip.y+mw*.07,x:center/width,y:tipY/height};
}
