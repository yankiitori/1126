import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {ensureDevelopmentHTTPS,networkAddresses} from './dev-https.mjs';
const files=new Set(['index.html','style.css','app.js','camera-pipeline.js','art.js','render.js','room-motion.js','gestures.js','eye-state.js','vision-worker.js']);
const port=5188;
const server=createServer(ensureDevelopmentHTTPS(),async(req,res)=>{let path=decodeURIComponent(new URL(req.url,'https://localhost').pathname).slice(1)||'index.html';if(!files.has(path)&&!/^assets\/[\w.-]+\.(svg|png|jpg|webp|ttf)$/.test(path)){res.writeHead(404);res.end();return;}try{const data=await readFile(new URL(path,import.meta.url));res.setHeader('Content-Type',path.endsWith('.webp')?'image/webp':path.endsWith('.ttf')?'font/ttf':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.png')?'image/png':'image/jpeg');res.end(data);}catch{res.writeHead(404);res.end();}});
server.on('error',e=>{console.error(e.message);process.exitCode=1;});server.listen(port,'0.0.0.0',()=>{console.log(`Local: https://localhost:${port}/`);for(const ip of networkAddresses())console.log(`Network: https://${ip}:${port}/`);});
