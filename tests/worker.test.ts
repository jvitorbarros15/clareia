import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import worker,{serve,serveData} from '../worker/index.ts';
import {servePoll} from '../worker/polls.ts';

const immutable={'Cache-Control':'public, max-age=31536000, immutable','X-Test':'kept'};
const assets=(status:number)=>({fetch:async()=>new Response(status===200?'ok':status===304?null:'Not found',{status,headers:immutable})});
const request=new Request('https://clareia.example/data/abc/index.json');

test('a missing data file is never cached',async()=>{
  const r=await serveData(request,assets(404));
  assert.equal(r.status,404);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(r.headers.get('X-Test'),'kept');assert.equal(await r.text(),'Not found');
});
test('a data file that exists keeps the headers from the assets',async()=>{
  const r=await serveData(request,assets(200));
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),immutable['Cache-Control']);assert.equal(await r.text(),'ok');
});
test('revalidation answers are passed through untouched',async()=>{
  const r=await serveData(request,assets(304));
  assert.equal(r.status,304);assert.equal(r.headers.get('Cache-Control'),immutable['Cache-Control']);
});
test('the default export serves through the ASSETS binding',async()=>{
  const r=await worker.fetch(request,{ASSETS:assets(404)});
  assert.equal(r.headers.get('Cache-Control'),'no-store');
});
const site=(prerendered:string[]=[])=>{const seen:string[]=[];return {seen,fetch:async(r:Request)=>{const p=new URL(r.url).pathname;seen.push(p);
  if(p==='/')return new Response('<html>home',{status:200,headers:{'Cache-Control':'max-age=0, must-revalidate'}});
  if(p==='/404')return new Response('<html>404 page',{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'max-age=0'}});
  if(prerendered.includes(p))return new Response('<html>deputy',{status:200});
  return new Response('Not found',{status:404,headers:immutable});}};};
test('a prerendered page is served as an asset',async()=>{
  const a=site(['/deputado/1-a']),r=await worker.fetch(new Request('https://clareia.example/deputado/1-a'),{ASSETS:a});
  assert.equal(r.status,200);assert.equal(await r.text(),'<html>deputy');assert.deepEqual(a.seen,['/deputado/1-a']);
});
test('the home page is served as an asset',async()=>{
  const r=await worker.fetch(new Request('https://clareia.example/'),{ASSETS:site()});
  assert.equal(r.status,200);assert.equal(await r.text(),'<html>home');
});
test('unknown deputy and state routes get the app shell with 404 and no-store',async()=>{
  for(const path of ['/deputado/999-x','/deputado/62881','/deputado/62881-gabriel-mota','/estado/ZZ','/estado/sp']){
    const a=site(),r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);assert.equal(await r.text(),'<html>home',path);
    assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.deepEqual(a.seen,[path,'/'],path);
  }
});
test('unknown senator routes get the app shell with 404 and no-store',async()=>{
  for(const path of ['/senador/123','/senador/123-fulano']){
    const a=site(),r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);assert.equal(await r.text(),'<html>home',path);
    assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.deepEqual(a.seen,[path,'/'],path);
  }
});
test('HEAD on an unknown senator route answers 404 with no body and no-store',async()=>{
  const a=site(),r=await worker.fetch(new Request('https://clareia.example/senador/123-fulano',{method:'HEAD'}),{ASSETS:a});
  assert.equal(r.status,404);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(await r.text(),'');
  assert.deepEqual(a.seen,['/senador/123-fulano','/']);
});
test('a malformed senator route gets the branded 404',async()=>{
  const a=site(),r=await worker.fetch(new Request('https://clareia.example/senador/a/b'),{ASSETS:a});
  assert.equal(r.status,404);assert.equal(await r.text(),'<html>404 page');assert.deepEqual(a.seen,['/senador/a/b','/404']);
});
test('HEAD on an unknown deputy route answers 404 with no body and no-store',async()=>{
  const r=await worker.fetch(new Request('https://clareia.example/deputado/999-x',{method:'HEAD'}),{ASSETS:site()});
  assert.equal(r.status,404);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(await r.text(),'');
});
test('unknown pages get the branded 404 and are never cached',async()=>{
  for(const path of ['/naoexiste','/estado/SPX','/deputado/a/b']){
    const a=site(),r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.equal(await r.text(),'<html>404 page',path);assert.deepEqual(a.seen,[path,'/404'],path);
  }
});
test('app routes only answer reads; other methods get the branded 404',async()=>{
  const a=site(),r=await worker.fetch(new Request('https://clareia.example/deputado/1',{method:'POST'}),{ASSETS:a});
  assert.equal(r.status,404);assert.equal(await r.text(),'<html>404 page');assert.equal(a.seen.includes('/'),false);
});
test('a missing data file keeps the plain 404 and never reaches the 404 page',async()=>{
  for(const path of ['/data/abc/nao-existe.json','/data/abc/deputados/1/despesas.json']){
    const a=site(),r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.equal(await r.text(),'Not found',path);assert.deepEqual(a.seen,[path],path);
  }
});

const globalHeaders=new Headers((await fs.readFile(new URL('../real/_headers',import.meta.url),'utf8'))
  .split(/\r?\n\r?\n/)[0].split(/\r?\n/).slice(1).map((line):[string,string]=>{
    const colon=line.indexOf(':');
    return [line.slice(0,colon).trim(),line.slice(colon+1).trim()];
  }));
const embedCsp="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *; sandbox allow-popups allow-popups-to-escape-sandbox";

test('only /embed/ routes change the asset framing headers',async()=>{
  const existing=['/','/404','/estado/SP','/deputado/1-a','/data/x/y.json'];
  const ASSETS={fetch:async(r:Request)=>{
    const path=new URL(r.url).pathname;
    return new Response(existing.includes(path)?`<html>${path}`:'Not found',{status:existing.includes(path)?200:404,headers:globalHeaders});
  }};
  for(const path of [...existing.filter(p=>p!=='/404'),'/missing','/embed']){
    const request=new Request(`https://clareia.example${path}`);
    const expected=await serve(request,ASSETS),actual=await worker.fetch(request,{ASSETS});
    assert.equal(actual.status,expected.status,path);
    assert.deepEqual([...actual.headers],[...expected.headers],path);
    assert.match(actual.headers.get('Content-Security-Policy')??'',/frame-ancestors 'none'/);
    if(!existing.includes(path)){
      assert.equal(actual.status,404,path);
      assert.equal(actual.headers.get('Cache-Control'),'no-store',path);
      assert.equal(await actual.text(),'<html>/404',path);
    }
  }
});
test('embed responses preserve security headers and turn other asset statuses into plain 404s',async()=>{
  const seen:string[]=[];
  const ASSETS={fetch:async(r:Request)=>{
    const path=new URL(r.url).pathname;
    seen.push(path);
    const status=path==='/embed/estado/SP'?(r.headers.has('If-None-Match')?304:200):path.endsWith('/')?307:404;
    const headers=new Headers(globalHeaders);
    headers.set('X-Frame-Options','DENY');
    headers.set('Cache-Control','max-age=600');
    headers.set('Content-Type','text/html');
    return new Response(status===304||r.method==='HEAD'?null:'<html>asset',{status,headers});
  }};
  for(const {path,status,body,init} of [
    {path:'/embed/estado/SP',status:200,body:'<html>asset'},
    {path:'/embed/estado/SP',status:304,body:'',init:{headers:{'If-None-Match':'"card"'}}},
    {path:'/embed/estado/ZZ',status:404,body:'Não encontrado'},
    {path:'/embed/estado/sp',status:404,body:'Não encontrado'},
    {path:'/embed/estado/SP/',status:404,body:'Não encontrado'},
    {path:'/embed/estado/xx',status:404,body:'',init:{method:'HEAD'}},
  ]){
    const r=await worker.fetch(new Request(`https://clareia.example${path}`,init),{ASSETS});
    assert.equal(r.status,status,path);
    assert.equal(await r.text(),body,path);
    assert.deepEqual(seen.splice(0),[path]);
    assert.equal(r.headers.get('Content-Security-Policy'),embedCsp);
    assert.equal(r.headers.has('X-Frame-Options'),false);
    for(const name of ['Strict-Transport-Security','X-Content-Type-Options','Referrer-Policy','Permissions-Policy']){
      assert.equal(r.headers.get(name),globalHeaders.get(name),name);
    }
    assert.equal(r.headers.get('Cache-Control'),status===404?'no-store':'max-age=600');
    assert.equal(r.headers.get('Content-Type'),status===404?'text/plain; charset=utf-8':'text/html');
  }
});
test('the poll API still goes to servePoll',async()=>{
  const request=new Request('https://clareia.example/api/enquetes/v1',{method:'POST'});
  const env={ASSETS:{fetch:async()=>{assert.fail('unexpected asset fetch');}}};
  const expected=await servePoll(request,env),actual=await worker.fetch(request,env);
  assert.equal(actual.status,expected.status);
  assert.deepEqual([...actual.headers],[...expected.headers]);
  assert.equal(await actual.text(),await expected.text());
});
