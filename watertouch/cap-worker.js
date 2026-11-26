const VERSION='0.10.21',BASE='https://storage.googleapis.com/mediapipe-models/';
let hands,face,isOpenPalm,tongueEvidence,describeHand,frameCanvas,frameContext;
let palmFrames=new Map(),tongueFrames=new Map(),handTracks=[],faceTracks=[],nextHandId=0,nextFaceId=0;
async function init(){
 try{
  const vision=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`),gestures=await import('./cap-gestures.js');({isOpenPalm,tongueEvidence}=gestures);({describeHand}=await import('./cap-interaction.js'));
  const files=await vision.FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`);
  async function create(Type,path,options){const config={baseOptions:{modelAssetPath:BASE+path,delegate:'GPU'},runningMode:'VIDEO',...options};try{return await Type.createFromOptions(files,config);}catch{config.baseOptions.delegate='CPU';return await Type.createFromOptions(files,config);}}
  postMessage({type:'loading',message:'여러 얼굴 인식 준비 중…'});face=await create(vision.FaceLandmarker,'face_landmarker/face_landmarker/float16/1/face_landmarker.task',{numFaces:10,minFaceDetectionConfidence:.4,outputFacialTransformationMatrixes:true});
  postMessage({type:'loading',message:'여러 손 인식 준비 중…'});hands=await create(vision.HandLandmarker,'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{numHands:20,minHandDetectionConfidence:.5,minTrackingConfidence:.5});
  postMessage({type:'ready'});
 }catch(error){postMessage({type:'error',message:'인식 모델을 준비하지 못했습니다. 인터넷 연결을 확인하고 다시 시작해 주세요.',details:String(error)});}
}
self.onmessage=({data})=>{
 if(data.type!=='frame')return;
 const {bitmap,time}=data;
 try{
  const f=face.detectForVideo(bitmap,time),h=hands.detectForVideo(bitmap,time),usedFaces=new Set(),nextFaces=[],nextTongue=new Map();let image;
  if(f.faceLandmarks.length){
   if(!frameCanvas){frameCanvas=new OffscreenCanvas(bitmap.width,bitmap.height);frameContext=frameCanvas.getContext('2d',{willReadFrequently:true});}
   if(frameCanvas.width!==bitmap.width||frameCanvas.height!==bitmap.height){frameCanvas.width=bitmap.width;frameCanvas.height=bitmap.height;}
   frameContext.drawImage(bitmap,0,0);image=frameContext.getImageData(0,0,bitmap.width,bitmap.height);
  }
  const faces=f.faceLandmarks.map((points,i)=>{
   const x=points[1].x,y=points[1].y;let match=null,best=.22;
   for(const old of faceTracks){if(usedFaces.has(old.id)||time-old.time>450)continue;const cost=Math.hypot(x-old.x,y-old.y);if(cost<best){best=cost;match=old;}}
   const id=match?.id||'face-'+nextFaceId++;usedFaces.add(id);nextFaces.push({id,x,y,time});
   const tongue=tongueEvidence(points,image.data,bitmap.width,bitmap.height),frames=Math.max(0,Math.min(5,(tongueFrames.get(id)||0)+(tongue.active?1:-2)));nextTongue.set(id,frames);
   return{id,forehead:points[10],chin:points[152],left:points[234],right:points[454],nose:points[1],mouth:{x:(points[13].x+points[14].x)/2,y:(points[13].y+points[14].y)/2},tongue:frames>=2,tongueTip:tongue.active?{x:tongue.x,y:tongue.y}:null,matrix:f.facialTransformationMatrixes[i]?.data};
  });
  faceTracks=[...nextFaces,...faceTracks.filter(old=>!usedFaces.has(old.id)&&time-old.time<450)];tongueFrames=nextTongue;
  const nextPalmFrames=new Map(),used=new Set(),nextTracks=[];
  const palms=h.landmarks.map((p,i)=>{
   const label=h.handedness[i]?.[0]?.categoryName||String(i),x=(p[0].x+p[5].x+p[9].x+p[13].x+p[17].x)/5,y=(p[0].y+p[5].y+p[9].y+p[13].y+p[17].y)/5;
   let match=null,best=.30;for(const old of handTracks){if(used.has(old.id)||time-old.time>350)continue;const cost=Math.hypot(x-old.x,y-old.y)+(label===old.label?0:.035);if(cost<best){best=cost;match=old;}}
   const id=match?.id||'hand-'+nextHandId++;used.add(id);nextTracks.push({id,x,y,label,time});
   const qualifies=isOpenPalm(p,label,h.worldLandmarks[i]),frames=qualifies?Math.min(3,(palmFrames.get(id)||0)+1):0;nextPalmFrames.set(id,frames);
   let owner=null,distance=.65;for(const person of faces){const cost=Math.hypot((x-person.nose.x)*1.5,(y-person.nose.y)*.55);if(cost<distance){distance=cost;owner=person.id;}}
   return{id,owner,open:qualifies&&frames>=3,x,y,size:Math.hypot(p[5].x-p[17].x,p[5].y-p[17].y),...describeHand(p,label,h.worldLandmarks[i])};
  });
  handTracks=[...nextTracks,...handTracks.filter(old=>!used.has(old.id)&&time-old.time<350)];palmFrames=nextPalmFrames;
  postMessage({type:'result',time,faces,face:faces[0]||null,palms});
 }catch(error){postMessage({type:'error',message:'인식이 중단되었습니다. 카메라를 다시 시작해 주세요.',details:String(error)});}
 finally{bitmap.close();}
};
init();
