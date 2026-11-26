// MediaPipe's WASM loader requires a classic worker.
let segmenter;
async function start() {
 try {
  const version = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  const {FilesetResolver, ImageSegmenter} = await import(version + '/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(version + '/wasm');
  const options = {
   runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true,
   baseOptions: {modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite', delegate: 'GPU'},
  };
  try {segmenter = await ImageSegmenter.createFromOptions(files, options);}
  catch {options.baseOptions.delegate = 'CPU'; segmenter = await ImageSegmenter.createFromOptions(files, options);}
  postMessage({type: 'ready'});
 } catch (error) {postMessage({type: 'error', details: String(error)});}
}
self.onmessage = ({data: {bitmap, time}}) => {
 try {
  segmenter.segmentForVideo(bitmap, time, ({confidenceMasks}) => {
   const foreground = confidenceMasks[1] ?? confidenceMasks[0];
   const {width, height} = foreground;
   const bytes = Uint8ClampedArray.from(foreground.getAsFloat32Array(), value => value * 255);
   postMessage({type: 'mask', width, height, bytes}, [bytes.buffer]);
  });
 } catch (error) {postMessage({type: 'error', details: String(error)});}
 finally {bitmap.close();}
};
start();
