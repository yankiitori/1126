import {mkdir,writeFile,chmod} from 'node:fs/promises';
import {dirname} from 'node:path';
import {mkcertExecutable,localMkcert,runMkcert,ensureDevelopmentHTTPS,networkAddresses,certificateDirectory} from './dev-https.mjs';

try{
 try{mkcertExecutable();}catch{
  const platforms={darwin:'darwin',linux:'linux',win32:'windows'},architectures={arm64:'arm64',x64:'amd64'},platform=platforms[process.platform],architecture=architectures[process.arch];
  if(!platform||!architecture)throw new Error('이 시스템에서는 mkcert를 직접 설치한 뒤 다시 실행해 주세요.');
  const name=`mkcert-v1.4.4-${platform}-${architecture}${process.platform==='win32'?'.exe':''}`;
  const response=await fetch(`https://github.com/FiloSottile/mkcert/releases/download/v1.4.4/${name}`);
  if(!response.ok)throw new Error(`mkcert 다운로드 실패: HTTP ${response.status}`);
  await mkdir(dirname(localMkcert),{recursive:true,mode:0o700});await writeFile(localMkcert,new Uint8Array(await response.arrayBuffer()),{mode:0o755});await chmod(localMkcert,0o755);
  console.log('공식 mkcert v1.4.4를 프로젝트 .tools 폴더에 설치했습니다.');
 }
 // Generate the certificate even if local trust installation needs an administrator.
 ensureDevelopmentHTTPS();
 if(process.argv.includes('--trust')){
  try{runMkcert(['-install']);}catch{console.warn('인증서는 생성됐습니다. 이 PC에서 신뢰 설정이 필요하면 터미널에서 npm run https:trust를 실행해 주세요.');}
 }
 console.log(`인증서 폴더: ${certificateDirectory}`);
 console.log(`인증서에 포함된 이름: localhost, 127.0.0.1, ::1, ${networkAddresses().join(', ')}`);
 console.log('개발 서버는 시작하지 않았습니다. npm run dev로 실행하세요.');
}catch(error){console.error(error.message);process.exitCode=1;}
