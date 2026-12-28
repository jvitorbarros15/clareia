import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadAllowlist,scanCpfs} from './cpf-scan.ts';
import {readNewsPublication} from './news-publication.ts';
import {NEWS_KEY,newsTime} from '../worker/index.ts';

export type Wrangler=(args:string[])=>Promise<{code:number;stdout:string;stderr:string}>;
const REPO=path.join(import.meta.dirname,'..');

export const installedWrangler:Wrangler=args=>new Promise(resolve=>{
  execFile(process.execPath,[path.join(REPO,'node_modules','wrangler','bin','wrangler.js'),...args],{cwd:REPO,timeout:120e3,windowsHide:true},
    (error,stdout,stderr)=>resolve({code:!error?0:typeof error.code==='number'?error.code:1,stdout,stderr:stderr||(error?.message??'')}));
});

export async function publishNews({root,dryRun=false,clear=false,wrangler=installedWrangler}:{root:string;dryRun?:boolean;clear?:boolean;wrangler?:Wrangler}):Promise<string>{
  // wrangler 4 reads and writes a local store unless --remote is given.
  const kv=(action:string,...rest:string[])=>wrangler(['kv','key',action,NEWS_KEY,...rest,'--binding','NEWS','--remote','--preview=false','--config',path.join(REPO,'wrangler.jsonc')]);
  const failure=(action:string,{code,stdout,stderr}:{code:number;stdout:string;stderr:string})=>{
    const lines=`${stderr}\n${stdout}`.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    return new Error(`wrangler kv key ${action} falhou (código ${code}): ${lines.find(line=>line.includes('ERROR'))??lines[0]??'sem mensagem'}`);
  };
  if(clear){
    if(dryRun)throw new Error('--clear e --dry-run não podem ser usados juntos');
    const removed=await kv('delete');
    if(removed.code)throw failure('delete',removed);
    return `Chave ${NEWS_KEY} removida; o site volta ao arquivo estático.`;
  }
  const publication=await readNewsPublication(root);
  if('reason' in publication)return `Nada a publicar: ${publication.reason}. O que já está publicado foi mantido.`;
  const {generatedAt,items}=publication.news,payload=JSON.stringify(publication.news);
  if(scanCpfs(payload,new Set(),await loadAllowlist(path.join(REPO,'config','cpf-allowlist.json'))))throw new Error('a publicação contém o que parece ser um CPF; nada foi gravado');
  if(newsTime(payload)===null)throw new Error('o Worker recusaria esta publicação (tamanho, data ou formato); nada foi gravado');
  if(dryRun)return items.map(item=>`${item.topic} | ${item.outlet} | ${item.title}`).join('\n');
  const current=await kv('get');
  // A missing key is an error for wrangler; any other failure must stop before writing.
  if(current.code&&!/404: Not Found/.test(current.stderr+current.stdout))throw failure('get',current);
  if(!current.code&&current.stdout===payload)return `Sem mudança: a coleta de ${generatedAt} já está publicada.`;
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-news-publish-'));
  try{
    const file=path.join(temp,NEWS_KEY);
    await fs.writeFile(file,payload);
    const put=await kv('put','--path',file);
    if(put.code)throw failure('put',put);
  }finally{await fs.rm(temp,{recursive:true,force:true});}
  const readback=await kv('get');
  if(readback.code)throw failure('get',readback);
  if(readback.stdout!==payload)throw new Error('a leitura depois da gravação não confere com o que foi enviado');
  return `Publicado: ${items.length} itens da coleta de ${generatedAt}.`;
}
