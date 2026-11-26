const VERSION='0.10.21',BASE='https://storage.googleapis.com/mediapipe-models/';
let hands,face,segmenter,lastFace=-Infinity,lastMask=-Infinity,mouth=null;
async function initialize(){
 try{
  const {FilesetResolver,HandLandmarker,FaceLandmarker,ImageSegmenter}=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`);
  const files=await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`);
  async function create(Type,model,options){const config={baseOptions:{modelAssetPath:BASE+model,delegate:'GPU'},runningMode:'VIDEO',...options};try{return await Type.createFromOptions(files,config);}catch{config.baseOptions.delegate='CPU';return await Type.createFromOptions(files,config);}}
  postMessage({type:'loading',message:'손 인식 준비 중…'});
  hands=await create(HandLandmarker,'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{numHands:2,minHandDetectionConfidence:.5,minTrackingConfidence:.5});
  postMessage({type:'loading',message:'얼굴 인식 준비 중…'});
  face=await create(FaceLandmarker,'face_landmarker/face_landmarker/float16/1/face_landmarker.task',{numFaces:1});
  postMessage({type:'loading',message:'사람 윤곽 인식 준비 중…'});
  segmenter=await create(ImageSegmenter,'image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',{outputCategoryMask:false,outputConfidenceMasks:true});
  postMessage({type:'ready'});
 }catch(error){postMessage({type:'error',message:'인식 모델을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시작해 주세요.',details:String(error)});}
}
self.onmessage=({data})=>{
 if(data.type!=='frame')return;
 const {bitmap,time}=data;
 try{
  const handResult=hands.detectForVideo(bitmap,time),result={type:'result',time,tips:handResult.landmarks.map((points,i)=>({id:handResult.handedness[i]?.[0]?.categoryName||String(i),x:points[8].x,y:points[8].y})),mouth};
  if(time-lastFace>85){
   const points=face.detectForVideo(bitmap,time).faceLandmarks[0];lastFace=time;
   if(points){const top=points[13],bottom=points[14],left=points[78],right=points[308],width=Math.hypot(left.x-right.x,left.y-right.y),gap=Math.hypot(top.x-bottom.x,top.y-bottom.y);mouth={x:(top.x+bottom.x)/2,y:(top.y+bottom.y)/2,width,open:gap/Math.max(.001,width)>.18};}else mouth=null;
   result.mouth=mouth;
  }
  if(time-lastMask>95){
   segmenter.segmentForVideo(bitmap,time,seg=>{
    const mask=seg.confidenceMasks[0],floats=mask.getAsFloat32Array(),bytes=new Uint8Array(floats.length);
    for(let i=0;i<floats.length;i++)bytes[i]=Math.round(Math.max(0,Math.min(1,floats[i]))*255);
    result.mask={width:mask.width,height:mask.height,bytes};
   });lastMask=time;
  }
  postMessage(result,result.mask?[result.mask.bytes.buffer]:[]);
 }catch(error){postMessage({type:'error',message:'카메라 인식이 중단되었습니다. 카메라를 다시 시작해 주세요.',details:String(error)});}
 finally{bitmap.close();}
};
initialize();
