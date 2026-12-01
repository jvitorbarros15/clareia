import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {smokeSite} from '../src/site-smoke.ts';

const files:Record<string,string>={'manifest.json':'{"base":"data/abc"}','data/abc/index.json':'{"i":1}','data/abc/summary.json':'{"s":1}','data/abc/deputados/7/despesas.json':'[1]'};
const made:string[]=[];
after(()=>Promise.all(made.map(dir=>fs.rm(dir,{recursive:true,force:true}))));
const setup=async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'smoke-'));made.push(dir);for(const [f,c] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(dir,f)),{recursive:true});await fs.writeFile(path.join(dir,f),c);}return dir;};
const embedCsp="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *; sandbox allow-popups allow-popups-to-escape-sandbox";
const good=async(u:string,headers?:Record<string,string>)=>{
  const p=new URL(u).pathname.slice(1);
  if(p.startsWith('api/'))return /^[0-9a-f]{64}$/.test(headers?.['X-Poll-Token']??'')?Response.json({choice:null}):new Response(null,{status:400});
  if(p==='')return new Response('<html>',{headers:{'content-security-policy':'x','strict-transport-security':'x','x-robots-tag':'noindex, nofollow'}});
  if(p==='embed/estado/SP')return new Response('<html>card',{headers:{'content-security-policy':embedCsp}});
  if(p in files)return new Response(files[p],{headers:{'cache-control':p.startsWith('data/')?'public, immutable':'max-age=0'}});
  return new Response('no',{status:404,headers:{'cache-control':'no-store'}});
};

test('a correct deployment passes',async()=>{assert.deepEqual(await smokeSite('https://x.dev',await setup(),good),[]);});
test('each embed smoke failure is reported',async()=>{
  const dir=await setup();
  for(const [path,response,failure] of [
    ['/embed/estado/SP',new Response(null,{status:404}),'status 404, esperado 200'],
    ['/embed/estado/SP',new Response('<html>card',{headers:{'content-security-policy':embedCsp.replace('frame-ancestors *',"frame-ancestors 'none'")}}),'content-security-policy sem frame-ancestors *'],
    ['/embed/estado/SP',new Response('<html>card',{headers:{'content-security-policy':'frame-ancestors *'}}),'content-security-policy sem sandbox'],
    ['/embed/estado/SP',new Response('<html>card',{headers:{'content-security-policy':embedCsp,'x-frame-options':'DENY'}}),'x-frame-options presente'],
    ['/embed/estado/SP',new Response('<script src="/app.js"></script>',{headers:{'content-security-policy':embedCsp}}),'HTML contém <script'],
    ['/embed/estado/xx',new Response('<html>card'),'status 200, esperado 404'],
    ['/embed/estado/xx',new Response(null,{status:404,headers:{'cache-control':'public, max-age=600'}}),'cache-control sem no-store'],
  ] as const){
    const get=(u:string,headers?:Record<string,string>)=>new URL(u).pathname===path?Promise.resolve(response):good(u,headers);
    assert.deepEqual(await smokeSite('https://x.dev',dir,get),[`${path}: ${failure}`]);
  }
});
test('missing headers, changed bytes and cached 404 are reported',async()=>{
  const bad=async(u:string)=>{
    const p=new URL(u).pathname.slice(1);
    if(p==='')return new Response('x');
    if(p.endsWith('summary.json'))return new Response('changed',{headers:{'cache-control':'immutable'}});
    if(p.endsWith('nao-existe.json'))return new Response('no',{status:404,headers:{'cache-control':'immutable'}});
    return good(u);
  };
  const failures=await smokeSite('https://x.dev',await setup(),bad);
  assert.equal(failures.length,3);
  assert.match(failures.join('|'),/content-security-policy[\s\S]*sha256[\s\S]*no-store/);
});
test('the poll API of a published key vote must answer 200 or 204',async()=>{
  const withVotes=async(votes:string)=>{const dir=await setup();await fs.mkdir(path.join(dir,'data/abc/votacoes'));await fs.writeFile(path.join(dir,'data/abc/votacoes/index.json'),votes);return dir;};
  const asked:string[]=[];
  const site=(status:number)=>async(u:string,headers?:Record<string,string>)=>{
    if(!new URL(u).pathname.startsWith('/api/'))return good(u);
    asked.push(new URL(u).pathname);
    return status===200?good(u,headers):new Response(null,{status});
  };
  const dir=await withVotes('{"votes":[{"id":"v9"},{"id":"v8"}]}');
  assert.deepEqual(await smokeSite('https://x.dev',dir,site(200)),[]);
  assert.deepEqual(await smokeSite('https://x.dev',dir,site(204)),[]);
  assert.deepEqual(asked,['/api/enquetes/v9','/api/enquetes/v9']);
  assert.deepEqual(await smokeSite('https://x.dev',dir,site(503)),['/api/enquetes/v9: status 503, esperado 200 ou 204']);
  asked.length=0;
  assert.deepEqual(await smokeSite('https://x.dev',await withVotes('{"votes":[]}'),site(503)),[]);
  assert.deepEqual(await smokeSite('https://x.dev',await setup(),site(503)),[]);
  assert.deepEqual(asked,[]);
});
test('an indexed build is checked by robots.txt and sitemap, even when the preview host sends noindex',async()=>{
  const site=(robots:string,sitemap=200)=>async(u:string)=>{
    const p=new URL(u).pathname;
    if(p==='/robots.txt')return new Response(robots);
    if(p==='/sitemap.xml')return new Response('<urlset/>',{status:sitemap});
    return good(u);
  };
  const allow='User-agent: *\nAllow: /\n\nSitemap: https://clareia.org/sitemap.xml\n';
  assert.deepEqual(await smokeSite('https://x.dev',await setup(),site(allow),true),[]);
  assert.deepEqual(await smokeSite('https://x.dev',await setup(),site('User-agent: *\nDisallow: /\n'),true),['/robots.txt: robots.txt não libera a indexação']);
  assert.deepEqual(await smokeSite('https://x.dev',await setup(),site(allow,404),true),['/robots.txt: sitemap.xml status 404']);
  const noHeader=async(u:string)=>new URL(u).pathname==='/'?new Response('<html>',{headers:{'content-security-policy':'x','strict-transport-security':'x'}}):good(u);
  assert.deepEqual(await smokeSite('https://x.dev',await setup(),noHeader),['/: sem x-robots-tag noindex']);
});
