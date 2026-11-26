import {mkdir,copyFile,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const file of ['index.html','style.css','app.js','camera-pipeline.js','art.js','render.js','room-motion.js','gestures.js','eye-state.js','vision-worker.js'])await copyFile(file,`dist/${file}`);
await mkdir('dist/assets',{recursive:true});
for(const asset of ['entry.webp','room.webp','bubbles.png','noooo.png','magnifier.png','eyes.webp','floozy.ttf','spiral.webp','srry-stream.png','beam.png','eyes-closed.png'])await copyFile('assets/'+asset,'dist/assets/'+asset);
console.log('Pink Parlour static build ready.');
