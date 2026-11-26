import {defineConfig} from 'vite';
import {ensureDevelopmentHTTPS} from './watertouch/dev-https.mjs';

export default defineConfig(({command,isPreview})=>{
 if(command!=='serve'||isPreview)return {};
 return {server:{
  host:'0.0.0.0',
  https:ensureDevelopmentHTTPS(),
  port:5173,
  fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.certs/**','**/.tools/**','**/*.{key,p12,pfx}']},
 }};
});
