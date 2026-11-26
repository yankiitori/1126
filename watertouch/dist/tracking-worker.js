// Keep hand inference off the render thread. Frames stay on this device.
const VERSION='0.10.21';
let detector;
async function initialize(){
 try {
  const {FilesetResolver,HandLandmarker}=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`);
  const files=await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`);
  const options={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
  try{detector=await HandLandmarker.createFromOptions(files,options);}catch{options.baseOptions.delegate='CPU';detector=await HandLandmarker.createFromOptions(files,options);}
  postMessage({type:'ready'});
 }catch(error){postMessage({type:'error',message:'손 인식 모델을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시작해 주세요.',details:String(error)});}
}
self.onmessage=({data})=>{
 if(data.type!=='frame')return;
 try{
  const result=detector.detectForVideo(data.bitmap,data.time);
  postMessage({type:'result',hands:result.landmarks.map((landmarks,index)=>({label:result.handedness[index]?.[0]?.categoryName||String(index),tips:[4,8,12,16,20].map(i=>({x:landmarks[i].x,y:landmarks[i].y}))}))});
 }catch(error){postMessage({type:'error',message:'손 인식이 중단되었습니다. 카메라를 다시 시작해 주세요.'});}
 finally{data.bitmap.close();}
};
initialize();
