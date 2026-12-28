import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadAllowlist,scanCpfs} from './cpf-scan.ts';
import {httpsUrl} from './news.ts';
import {newestStories,readBlocked,readNewsPublication} from './news-publication.ts';
import {NEWS_KEY,newsTime} from '../worker/news.ts';

export type Wrangler=(args:string[])=>Promise<{code:number;stdout:string;stderr:string}>;
const REPO=path.join(import.meta.dirname,'..');

export const installedWrangler:Wrangler=args=>new Promise(resolve=>{
  execFile(process.execPath,[path.join(REPO,'node_modules','wrangler','bin','wrangler.js'),...args],{cwd:REPO,timeout:120e3,windowsHide:true},
    (error,stdout,stderr)=>resolve({code:!error?0:typeof error.code==='number'?error.code:1,stdout,stderr:stderr||(error?.message??'')}));
});

export type PublishOptions={root:string;dryRun?:boolean;clear?:boolean;block?:string;wrangler?:Wrangler;now?:number};
export async function publishNews({root,dryRun=false,clear=false,block,wrangler=installedWrangler,now=Date.now()}:PublishOptions):Promise<string>{
  // wrangler 4 reads and writes a local store unless --remote is given.
  const kv=(action:string,...rest:string[])=>wrangler(['kv','key',action,NEWS_KEY,...rest,'--binding','NEWS','--remote','--preview=false','--config',path.join(REPO,'wrangler.jsonc')]);
  const failure=(action:string,{code,stdout,stderr}:{code:number;stdout:string;stderr:string})=>{
    const lines=`${stderr}\n${stdout}`.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    return new Error(`wrangler kv key ${action} falhou (código ${code}): ${lines.find(line=>line.includes('ERROR'))??lines[0]??'sem mensagem'}`);
  };
  const takedown=clear||block!==undefined;
  if(takedown&&dryRun)throw new Error('--dry-run não pode ser usado com --clear ou --block');
  // A missing key is an error for wrangler; any other failure must stop before writing.
  const read=async()=>{const found=await kv('get');if(found.code&&!/404: Not Found/.test(found.stderr+found.stdout))throw failure('get',found);return found;};
  let blocked='',early:Awaited<ReturnType<typeof read>>|undefined;
  if(block!==undefined){
    const asked=httpsUrl(block),bare=(url:string)=>url.replace(/[?#].*$/,'').replace(/\/$/,'');
    if(!asked)throw new Error('--block pede o endereço https da notícia');
    const list=await readBlocked(root),same=(url:string)=>bare(url)===bare(asked);
    // The whole story is blocked: the next collection may show it with the address of another outlet.
    let urls=(await newestStories(root)).filter(story=>story.some(same)).flat();
    if(!urls.length){
      early=await read();
      try{urls=(JSON.parse(early.stdout).items as {url:string}[]).map(i=>i.url).filter(same);}catch{urls=[];}
    }
    if(!urls.length&&!list.some(same))throw new Error('esse endereço não está na publicação nem na última coleta; nada foi bloqueado. Copie o link do item');
    blocked=urls.find(same)??asked;
    await fs.writeFile(path.join(root,'blocked.json'),JSON.stringify([...new Set([...list,...urls])],null,2)+'\n');
  }
  const publication=clear?{reason:'faixa retirada'}:await readNewsPublication(root,now);
  if('reason' in publication&&publication.reason.startsWith('blocked.json'))throw new Error(publication.reason);
  if('reason' in publication&&!takedown)return `Nada a publicar: ${publication.reason}. O que já está publicado foi mantido.`;
  // Without two items left, a takedown publishes an empty list: the file of the last deploy may still have the item.
  const news='reason' in publication?{generatedAt:new Date(now).toISOString(),items:[]}:publication.news,payload=JSON.stringify(news);
  if(scanCpfs(payload,new Set(),await loadAllowlist(path.join(REPO,'config','cpf-allowlist.json'))))throw new Error('a publicação contém o que parece ser um CPF; nada foi gravado');
  const time=newsTime(payload,now);
  if(time===null)throw new Error('o Worker recusaria esta publicação (tamanho, data ou formato); nada foi gravado');
  if(dryRun)return news.items.map(item=>`${item.topic} | ${item.outlet} | ${item.title}`).join('\n');
  const current=early??await read(),note=blocked?` Bloqueado: ${blocked}`:'',live=current.code?null:newsTime(current.stdout,now);
  if(!current.code&&current.stdout===payload)return `Sem mudança: a coleta de ${news.generatedAt} já está publicada.${note}`;
  // Taking one item down must not bring back a strip the owner took down whole.
  if(!clear&&live!==null&&live>=time&&!JSON.parse(current.stdout).items.length)return `Sem mudança: Em pauta já está fora do ar até a próxima coleta.${note}`;
  if(!takedown&&live!==null&&live>time)return `Sem mudança: o que está publicado é mais novo que a coleta de ${news.generatedAt}.`;
  // A block that arrived while this run was working wins.
  if(!takedown&&JSON.stringify(await readNewsPublication(root,now))!==JSON.stringify(publication))throw new Error('a coleta ou a lista de bloqueio mudou durante a publicação; rode de novo');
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
  return `${news.items.length?`Publicado: ${news.items.length} itens da coleta de ${news.generatedAt}.`:'Em pauta saiu do ar até a próxima coleta.'}${note}`;
}
