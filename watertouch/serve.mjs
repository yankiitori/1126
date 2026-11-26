import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {ensureDevelopmentHTTPS,networkAddresses} from './dev-https.mjs';
const files={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css'],'/tracking-worker.js':['tracking-worker.js','text/javascript']};
for(const name of ['water.html','snow.html','nature.css','snow.js','snow-physics.js','snow-worker.js','cap.html','cap.css','cap.js','cap-model.js','cap-gestures.js','cap-worker.js','cap-slime.js','cap-interaction.js','cap-slime-play.js','rubber.html','rubber.css','rubber-gallery.css','rubber.js','rubber-physics.js','rubber-worker.js','mine.html','mine.css','mine.js','mine-tools.js','mine-worker.js','mine-round.js'])files['/'+name]=[name,name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css':'text/javascript'];
const port=Number(process.env.PORT||5178);
const server=createServer(ensureDevelopmentHTTPS(),async(req,res)=>{const file=files[new URL(req.url,'https://localhost').pathname];if(!file){res.writeHead(404);res.end();return;}try{res.setHeader('Content-Type',file[1]);res.end(await readFile(new URL(file[0],import.meta.url)));}catch{res.writeHead(500);res.end('Unable to load file');}});
server.on('error',error=>{console.error(`개발 서버를 시작하지 못했습니다: ${error.message}`);process.exitCode=1;});
server.listen(port,'0.0.0.0',()=>{console.log('\n  Digital Nature · HTTPS\n');console.log(`  Local:   https://localhost:${port}/`);for(const address of networkAddresses())console.log(`  Network: https://${address}:${port}/`);console.log('\n  같은 네트워크의 다른 PC에서 Network 주소로 접속하세요.\n');});
