import {networkInterfaces} from 'node:os';
import {X509Certificate} from 'node:crypto';
import {existsSync,readFileSync,mkdirSync,chmodSync,copyFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

export const certificateDirectory=fileURLToPath(new URL('./.certs/',import.meta.url));
export const certificateFile=fileURLToPath(new URL('./.certs/dev-cert.pem',import.meta.url));
export const privateKeyFile=fileURLToPath(new URL('./.certs/dev-key.pem',import.meta.url));
export const localMkcert=fileURLToPath(new URL(`./.tools/mkcert${process.platform==='win32'?'.exe':''}`,import.meta.url));

export function networkAddresses(){
 return [...new Set(Object.values(networkInterfaces()).flat().filter(address=>address&&!address.internal&&address.family==='IPv4').map(address=>address.address))];
}
export function mkcertExecutable(){
 const installed=spawnSync('mkcert',['-version'],{stdio:'ignore'});
 if(installed.status===0)return 'mkcert';
 if(existsSync(localMkcert))return localMkcert;
 throw new Error('mkcert가 없습니다. 먼저 npm run https:setup을 실행해 주세요.');
}
export function runMkcert(args,{capture=false}={}){
 const result=spawnSync(mkcertExecutable(),args,{encoding:'utf8',stdio:capture?['ignore','pipe','pipe']:'inherit'});
 if(result.error||result.status!==0)throw new Error(capture?(result.stderr||result.error?.message||'mkcert 실행 실패'):'mkcert 실행 실패. npm run https:setup으로 인증서를 설정해 주세요.');
 return result.stdout?.trim();
}
export function ensureDevelopmentHTTPS(){
 const addresses=networkAddresses(),names=['localhost','127.0.0.1','::1',...addresses];let valid=false;
 try{
  const certificate=new X509Certificate(readFileSync(certificateFile));
  valid=existsSync(privateKeyFile)&&Date.parse(certificate.validTo)>Date.now()+7*24*60*60*1000&&certificate.checkHost('localhost')&&names.slice(1).every(address=>certificate.checkIP(address));
 }catch{/* First setup, expiration, or an IP change requires a fresh leaf certificate. */}
 if(!valid){
  mkdirSync(certificateDirectory,{recursive:true,mode:0o700});
  runMkcert(['-cert-file',certificateFile,'-key-file',privateKeyFile,...names]);
 }
 chmodSync(privateKeyFile,0o600);
 // Export only the public root certificate for importing on other computers.
 const caRoot=runMkcert(['-CAROOT'],{capture:true});
 copyFileSync(join(caRoot,'rootCA.pem'),join(certificateDirectory,'rootCA.pem'));
 return {cert:readFileSync(certificateFile),key:readFileSync(privateKeyFile)};
}
