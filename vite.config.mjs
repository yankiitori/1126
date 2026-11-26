import {defineConfig} from 'vite';
import {ensureDevelopmentHTTPS} from './watertouch/dev-https.mjs';

export default defineConfig(({command,isPreview})=>{
 const base='/1126/';
 if(command!=='serve'||isPreview)return {base};
 return {base,server:{
  host:'0.0.0.0',
  https:ensureDevelopmentHTTPS(),
  port:5173,
  fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.certs/**','**/.tools/**','**/*.{key,p12,pfx}']},
 }};
});
