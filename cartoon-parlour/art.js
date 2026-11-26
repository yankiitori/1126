export const FRAME={x:160,y:96,w:1600,h:864},PINK='#fb4b9c';
export async function loadImage(url){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('이미지를 불러오지 못했습니다: '+url));image.src=url;});}
export function crop(image,x,y,w,h){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h);return canvas;}
function clearOuterWhite(image){
 const c=crop(image,0,0,image.width,image.height),ctx=c.getContext('2d'),data=ctx.getImageData(0,0,c.width,c.height),p=data.data,n=c.width*c.height,seen=new Uint8Array(n),outside=new Uint8Array(n),q=new Uint32Array(n);let read=0,write=0;
 const visit=i=>{if(i<0||i>=n||seen[i])return;seen[i]=1;const at=i*4,lo=Math.min(p[at],p[at+1],p[at+2]),hi=Math.max(p[at],p[at+1],p[at+2]);if(lo>150&&hi-lo<45){outside[i]=1;p[at+3]=0;q[write++]=i;}};
 for(let x=0;x<c.width;x++){visit(x);visit((c.height-1)*c.width+x);}for(let y=0;y<c.height;y++){visit(y*c.width);visit(y*c.width+c.width-1);}
 while(read<write){const i=q[read++],x=i%c.width;visit(i-c.width);visit(i+c.width);if(x)visit(i-1);if(x<c.width-1)visit(i+1);}
 // Unmatte just the exposed edge. White stars enclosed in the pupil stay white.
 for(let i=0;i<n;i++){if(outside[i])continue;const x=i%c.width;if(!(outside[i-c.width]||outside[i+c.width]||(x&&outside[i-1])||(x<c.width-1&&outside[i+1])))continue;const at=i*4,a=1-Math.min(p[at],p[at+1],p[at+2])/255;if(a<.2){p[at+3]=0;continue;}for(let k=0;k<3;k++)p[at+k]=Math.max(0,(p[at+k]-255*(1-a))/a);p[at+3]=Math.round(p[at+3]*a);}
 ctx.putImageData(data,0,0);return c;
}
function trim(image){const ctx=image.getContext('2d'),p=ctx.getImageData(0,0,image.width,image.height).data;let x0=image.width,y0=image.height,x1=0,y1=0;for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++)if(p[(y*image.width+x)*4+3]>45){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return crop(image,x0,y0,x1-x0+1,y1-y0+1);}
export async function loadArt(){
 const [entry,room,atlas,noooo,glass,eyes,spiral,srryStream,beam,closedEye]=await Promise.all(['entry.webp','room.webp','bubbles.png','noooo.png','magnifier.png','eyes.webp','spiral.webp','srry-stream.png','beam.png','eyes-closed.png'].map(name=>loadImage('./assets/'+name)));
 const cutout=crop(entry,0,0,entry.width,entry.height),cx=cutout.getContext('2d'),pixels=cx.getImageData(0,0,cutout.width,cutout.height);let pink=PINK;
 for(let i=0;i<pixels.data.length;i+=4){const p=pixels.data;if(p[i]>190&&p[i+1]<155&&p[i+2]>95&&p[i]>p[i+1]*1.5){if(p[i+3]>200)pink=`rgb(${p[i]},${p[i+1]},${p[i+2]})`;p[i+3]=0;}}
 cx.putImageData(pixels,0,0);const eyeCut=clearOuterWhite(eyes);
 return{entry,room,pink,eyesClosed:trim(crop(closedEye,0,0,closedEye.width,closedEye.height)),spiral:crop(spiral,460,170,1000,750),srryStream,parts:[crop(cutout,0,0,432,1080),crop(cutout,432,0,528,1080),crop(cutout,960,0,528,1080),crop(cutout,1488,0,432,1080)],noooo,sorry:crop(atlas,1605,48,530,280),beam,kaboom:crop(atlas,1045,797,1570,330),glass,eyes:[trim(crop(eyeCut,0,0,310,350)),trim(crop(eyeCut,345,0,283,350))]};
}
