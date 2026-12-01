import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{serveData} from '../worker/index.ts';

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

const longPath=new URL(`/${'é'.repeat(20)}`,'https://clareia.example').pathname;
const visitPages=new Map([
  ['/','<html>home'],['/404','<html>404 page'],['/deputado/1-a','<html>deputy'],
  ['/data/x/index.json','<html>data'],['/api/outra','<html>api'],[longPath,'<html>long path'],
]);
const htmlType='text/html; charset=utf-8';
const visitAssets={fetch:async(request:Request)=>{
  const path=new URL(request.url).pathname;
  if(path==='/plain.txt')return new Response('plain text',{headers:{'Content-Type':'text/plain'}});
  const headers={'Content-Type':htmlType};
  if(path==='/revalidated')return new Response(null,{status:304,headers});
  const body=visitPages.get(path);
  if(body===undefined)return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:body,{headers});
}};
function visitFixture(){
  const points:{blobs:string[];indexes:string[];doubles:number[]}[]=[];
  return {points,ASSETS:visitAssets,VISITS:{writeDataPoint:(point:(typeof points)[number])=>{points.push(point);}}};
}

test('Wrangler routes page assets through the Worker and binds the visits dataset',()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
  assert.deepEqual(config.analytics_engine_datasets,[{binding:'VISITS',dataset:'clareia_visits'}]);
  assert.deepEqual(config.assets.run_worker_first,['/*','!/data/*']);
});

test('a successful HTML request records one visit with only the selected fields',async()=>{
  const env=visitFixture();
  const agent='Example Browser/1.0';
  const source='1234567890'.repeat(5);
  const req=new Request(`https://clareia.example/deputado/1-a?utm_source=${source}&email=a`,{
    headers:{Referer:'https://l.instagram.com/x?secret=1','User-Agent':agent,'CF-Connecting-IP':'192.0.2.12',Cookie:'session=private'},
  });
  Object.defineProperty(req,'cf',{value:{country:'BR'}});
  const response=await worker.fetch(req,env);
  assert.equal(response.status,200);
  assert.equal(await response.text(),'<html>deputy');
  assert.deepEqual(env.points,[{
    blobs:['/deputado/1-a','BR','l.instagram.com',source.slice(0,40),'human'],indexes:['/deputado/1-a'],doubles:[1],
  }]);
  const serialized=JSON.stringify(env.points[0]);
  for(const value of ['secret','email',agent,'192.0.2.12','session=private'])assert.equal(serialized.includes(value),false,value);
});

test('utm_source is limited to 40 whole Unicode code points and defaults to empty',async()=>{
  const env=visitFixture();
  const emoji='😀';
  await worker.fetch(new Request(`https://clareia.example/?utm_source=${emoji.repeat(41)}`),env);
  await worker.fetch(new Request('https://clareia.example/'),env);
  assert.deepEqual(env.points.map(point=>point.blobs[3]),[emoji.repeat(40),'']);
});

test('missing, malformed, same-host and IP referrers are recorded as empty',async()=>{
  const env=visitFixture();
  for(const referer of [undefined,'not a url','https://clareia.example:8443/x','http://192.0.2.1/','http://[2001:db8::1]/']){
    const req=new Request('https://clareia.example/',{headers:referer===undefined?{}:{Referer:referer}});
    await worker.fetch(req,env);
  }
  assert.deepEqual(env.points.map(point=>point.blobs[2]),['','','','','']);
});

test('missing country defaults to XX and either bot signal classifies the visit',async()=>{
  const env=visitFixture();
  const verified=new Request('https://clareia.example/');
  Object.defineProperty(verified,'cf',{value:{country:'US',botManagement:{verifiedBot:true}}});
  await worker.fetch(verified,env);
  const agents=['Googlebot','Crawler','SPIDER','HeadlessChrome'];
  for(const agent of agents){
    await worker.fetch(new Request('https://clareia.example/',{headers:{'User-Agent':agent}}),env);
  }
  assert.deepEqual(env.points.map(point=>[point.blobs[1],point.blobs[4]]),[
    ['US','bot'],...agents.map(()=>['XX','bot']),
  ]);
});

test('the path blob stays complete while the percent-encoded index is limited to 96 bytes',async()=>{
  const env=visitFixture();
  await worker.fetch(new Request(`https://clareia.example${longPath}?ignored=1`),env);
  assert.deepEqual(env.points,[{blobs:[longPath,'XX','','','human'],indexes:[longPath.slice(0,96)],doubles:[1]}]);
  assert.equal(Buffer.byteLength(env.points[0].indexes[0]),96);
});

test('excluded requests never record visits',async()=>{
  const env=visitFixture();
  for(const [method,path,status,contentType,body] of [
    ['GET','/data/x/index.json',200,htmlType,'<html>data'],
    ['GET','/api/outra',200,htmlType,'<html>api'],
    ['HEAD','/deputado/1-a',200,htmlType,''],
    ['POST','/deputado/1-a',200,htmlType,'<html>deputy'],
    ['GET','/plain.txt',200,'text/plain','plain text'],
    ['GET','/naoexiste',404,htmlType,'<html>404 page'],
    ['GET','/deputado/999-x',404,htmlType,'<html>home'],
    ['GET','/revalidated',304,htmlType,''],
  ] as const){
    const response=await worker.fetch(new Request(`https://clareia.example${path}`,{method}),env);
    assert.equal(response.status,status,path);
    assert.equal(response.headers.get('Content-Type'),contentType,path);
    assert.equal(await response.text(),body,path);
    assert.equal(env.points.length,0,`${method} ${path}`);
  }
});

test('the page is served when analytics throws or the binding is missing',async()=>{
  const throwing={writeDataPoint:()=>{throw new Error('Analytics unavailable');}};
  for(const env of [{ASSETS:visitAssets,VISITS:throwing},{ASSETS:visitAssets}]){
    const response=await worker.fetch(new Request('https://clareia.example/'),env);
    assert.equal(response.status,200);
    assert.equal(await response.text(),'<html>home');
  }
});

test('the Worker serves the page without awaiting the analytics write',async()=>{
  let awaited=false;
  const VISITS={writeDataPoint:()=>({then:(resolve:()=>void)=>{awaited=true;resolve();}})};
  const response=await worker.fetch(new Request('https://clareia.example/'),{ASSETS:visitAssets,VISITS});
  assert.equal(response.status,200);
  assert.equal(awaited,false);
});
