import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import {existsSync} from 'node:fs';
import {loadEnvFile} from 'node:process';
import {parseEnv} from 'node:util';
import assistant from '../api/assistente.js';
const envFile=resolve(import.meta.dirname,'../.env.local');
let keySource='variável do sistema';
if(existsSync(envFile)){
  loadEnvFile(envFile);
  const localEnv=parseEnv((await readFile(envFile,'utf8')).replace(/^\uFEFF/,''));
  // No servidor local, a configuração do projeto prevalece sobre a do Windows.
  for(const name of ['GEMINI_API_KEY','GEMINI_MODEL']){
    if(Object.hasOwn(localEnv,name))process.env[name]=localEnv[name].trim();
  }
  if(Object.hasOwn(localEnv,'GEMINI_API_KEY'))keySource='.env.local';
}else if(existsSync(envFile+'.txt')){
  console.warn('Gemini: renomeie .env.local.txt para .env.local na pasta furnas_app.');
}
console.log(process.env.GEMINI_API_KEY?.trim()?`Gemini: chave carregada de ${keySource}.`:'Gemini: chave não configurada. Confira .env.local na pasta furnas_app.');
const root = resolve(import.meta.dirname, '../site');
const args=process.argv.slice(2);
/** Lê o valor da opção informada na linha de comando. */
const arg=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
const port=Number(arg('--port')||process.env.PORT||5173);
const host=arg('--host')||'0.0.0.0';
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.geojson':'application/geo+json; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.csv':'text/csv; charset=utf-8'};
createServer(async(req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/api/assistente')return await assistant(req,res);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
    let file=resolve(root,'.'+pathname);
    if(file!==root && !file.startsWith(root+sep)){res.writeHead(403).end();return;}
    if((await stat(file)).isDirectory()) file=resolve(file,'index.html');
    const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'}).end(bytes);
  }catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Página não encontrada.');}
}).listen(port,host,()=>console.log(`Local: http://localhost:${port}`));
