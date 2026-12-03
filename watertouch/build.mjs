import {mkdir,copyFile,cp} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
for(const file of ['guestbook.html','guestbook.css','guestbook.js','guestbook-data.js','guestbook-drawing.js','guestbook-config.js','index.html','water.html','snow.html','nature.css','style.css','app.js','tracking-worker.js','snow.js','snow-physics.js','snow-worker.js','cap.html','cap.css','cap.js','cap-model.js','cap-gestures.js','cap-worker.js','cap-slime.js','cap-interaction.js','cap-slime-play.js','rubber.html','rubber.css','rubber-gallery.css','rubber.js','rubber-physics.js','rubber-worker.js','mine.html','mine.css','mine.js','mine-tools.js','mine-worker.js','mine-round.js'])await copyFile(file,`dist/${file}`);
await cp('vendor','dist/vendor',{recursive:true});
console.log('Digital Nature: WaterTouch + Snow + cap + Rubber Human + MineCraft static build ready.');
