import {createHash,randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

type Fetch=(url:string,headers?:Record<string,string>)=>Promise<Response>;

export async function smokeSite(url:string,dir:string,get:Fetch=(u,headers)=>fetch(u,{cache:'no-store',redirect:'manual',headers}),index=false):Promise<string[]>{
  const site=url.replace(/\/+$/,''),failures:string[]=[];
  const local=JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8')) as {base:string};
  const person=(await fs.readdir(path.join(dir,local.base,'deputados')))[0];
  const check=async(label:string,fn:()=>Promise<void>)=>{try{await fn();}catch(e){failures.push(`${label}: ${(e as Error).message}`);}};
  await check('/',async()=>{
    const r=await get(site+'/');await r.arrayBuffer();
    if(r.status!==200)throw new Error(`status ${r.status}`);
    for(const h of ['content-security-policy','strict-transport-security'])if(!r.headers.get(h))throw new Error(`sem ${h}`);
    // Cloudflare adds X-Robots-Tag: noindex to every preview URL, so an indexed build is checked by its robots.txt and sitemap instead.
    if(!index&&!/noindex/i.test(r.headers.get('x-robots-tag')??''))throw new Error('sem x-robots-tag noindex');
  });
  await check('/embed/estado/SP',async()=>{
    const r=await get(site+'/embed/estado/SP'),body=await r.text();
    if(r.status!==200)throw new Error(`status ${r.status}, esperado 200`);
    const csp=r.headers.get('content-security-policy')??'';
    if(!/(?:^|;)\s*frame-ancestors\s+\*\s*(?:;|$)/i.test(csp))throw new Error('content-security-policy sem frame-ancestors *');
    if(!/(?:^|;)\s*sandbox(?:\s|;|$)/i.test(csp))throw new Error('content-security-policy sem sandbox');
    if(r.headers.has('x-frame-options'))throw new Error('x-frame-options presente');
    if(/<script/i.test(body))throw new Error('HTML contém <script');
  });
  await check('/embed/estado/xx',async()=>{
    const r=await get(site+'/embed/estado/xx');await r.arrayBuffer();
    if(r.status!==404)throw new Error(`status ${r.status}, esperado 404`);
    if(!/(?:^|,)\s*no-store\s*(?:,|$)/i.test(r.headers.get('cache-control')??''))throw new Error('cache-control sem no-store');
  });
  if(index)await check('/robots.txt',async()=>{
    const r=await get(site+'/robots.txt'),body=await r.text();
    if(r.status!==200)throw new Error(`status ${r.status}`);
    if(!/^Allow: \/$/m.test(body)||/^Disallow: \/$/m.test(body))throw new Error('robots.txt não libera a indexação');
    const s=await get(site+'/sitemap.xml');await s.arrayBuffer();
    if(s.status!==200)throw new Error(`sitemap.xml status ${s.status}`);
  });
  await check('/manifest.json',async()=>{
    const r=await get(site+'/manifest.json');
    if(r.status!==200)throw new Error(`status ${r.status}`);
    const remote=await r.json() as {base?:string};
    if(remote.base!==local.base)throw new Error(`base ${remote.base} diferente da local ${local.base}`);
  });
  for(const file of ['index.json','summary.json',`deputados/${person}/despesas.json`])await check(`${local.base}/${file}`,async()=>{
    const r=await get(`${site}/${local.base}/${file}`);
    if(r.status!==200)throw new Error(`status ${r.status}`);
    const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
    if(sha(new Uint8Array(await r.arrayBuffer()))!==sha(await fs.readFile(path.join(dir,local.base,file))))throw new Error('sha256 diferente do arquivo local');
    if(!/immutable/.test(r.headers.get('cache-control')??''))throw new Error('cache-control sem immutable');
  });
  await check(`${local.base}/nao-existe.json`,async()=>{
    const r=await get(`${site}/${local.base}/nao-existe.json`);await r.arrayBuffer();
    if(r.status!==404)throw new Error(`status ${r.status}, esperado 404`);
    if(!/no-store/.test(r.headers.get('cache-control')??''))throw new Error('cache-control sem no-store');
  });
  // A token makes the Worker read the poll database, so a missing table or binding shows here before the version goes live.
  const votes=await fs.readFile(path.join(dir,local.base,'votacoes','index.json'),'utf8').then(text=>(JSON.parse(text) as {votes?:{id:string}[]}).votes??[],()=>[]);
  if(votes.length)await check(`/api/enquetes/${votes[0].id}`,async()=>{
    const r=await get(`${site}/api/enquetes/${votes[0].id}`,{'X-Poll-Token':randomBytes(32).toString('hex')});await r.arrayBuffer();
    if(r.status!==200&&r.status!==204)throw new Error(`status ${r.status}, esperado 200 ou 204`);
  });
  return failures;
}
