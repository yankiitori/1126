// Use a classic Worker: MediaPipe 0.10.21 loads its WASM glue with importScripts().
// The public vision API can still be loaded with dynamic import in this Worker.
const VERSION='0.10.21',BASE='https://storage.googleapis.com/mediapipe-models/';
let face,hands;
async function init(){try{
 const v=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`);
 const files=await v.FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`);
 async function create(Type,path,extra){const options={baseOptions:{modelAssetPath:BASE+path,delegate:'GPU'},runningMode:'VIDEO',...extra};try{return await Type.createFromOptions(files,options);}catch{options.baseOptions.delegate='CPU';return Type.createFromOptions(files,options);}}
 postMessage({type:'loading',message:'얼굴 인식 모델 준비 중…'});
 face=await create(v.FaceLandmarker,'face_landmarker/face_landmarker/float16/1/face_landmarker.task',{numFaces:1,minFaceDetectionConfidence:.5});
 postMessage({type:'loading',message:'손 인식 모델 준비 중…'});
 hands=await create(v.HandLandmarker,'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{numHands:2,minHandDetectionConfidence:.5,minTrackingConfidence:.5});
 postMessage({type:'ready'});
}catch(e){postMessage({type:'error',message:'인식 모델을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.',details:String(e)});}}
self.onmessage=({data})=>{if(data.type!=='frame')return;try{
 const f=face.detectForVideo(data.bitmap,data.time),h=hands.detectForVideo(data.bitmap,data.time);
 postMessage({type:'result',face:f.faceLandmarks[0]||null,hands:h.landmarks.map((p,i)=>({points:p,label:h.handedness[i]?.[0]?.categoryName||String(i)}))});
}catch(e){postMessage({type:'error',message:'인식이 중단되었습니다. 다시 시작해 주세요.',details:String(e)});}finally{data.bitmap.close();}};
init();
