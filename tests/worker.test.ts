import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import worker,{serve,serveData} from '../worker/index.ts';
import {NEWS_MAX_BYTES} from '../worker/news.ts';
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
const site=(prerendered:string[]=[],slugs?:()=>Response)=>{const seen:string[]=[];return {seen,fetch:async(r:Request)=>{const p=new URL(r.url).pathname;seen.push(p);
  if(p==='/')return new Response('<html>home',{status:200,headers:{'Cache-Control':'max-age=0, must-revalidate'}});
  if(p==='/404')return new Response('<html>404 page',{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'max-age=0'}});
  if(p==='/slugs.json'&&r.method==='GET'&&slugs)return slugs();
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
    assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.deepEqual(a.seen,path==='/deputado/62881'?[path,'/slugs.json','/']:[path,'/'],path);
  }
});
test('unknown senator routes get the app shell with 404 and no-store',async()=>{
  for(const path of ['/senador/123','/senador/123-fulano']){
    const a=site(),r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);assert.equal(await r.text(),'<html>home',path);
    assert.equal(r.headers.get('Cache-Control'),'no-store',path);assert.deepEqual(a.seen,path==='/senador/123'?[path,'/slugs.json','/']:[path,'/'],path);
  }
});
test('slugless deputy and senator URLs redirect to the canonical page',async()=>{
  for(const [method,path,location] of [
    ['GET','/deputado/1','/deputado/1-ana'],
    ['GET','/senador/1','/senador/1-jose'],
    ['GET','/deputado/1?utm_source=x','/deputado/1-ana?utm_source=x'],
    ['HEAD','/deputado/1','/deputado/1-ana'],
    ['GET','/deputado/1/','/deputado/1-ana'],
  ]){
    const a=site([],()=>Response.json({deputado:{1:'ana'},senador:{1:'jose'}}));
    const r=await worker.fetch(new Request(`https://clareia.example${path}`,{method}),{ASSETS:a});
    assert.equal(r.status,301,path);
    assert.equal(r.headers.get('Location'),location,path);
    assert.equal(r.headers.get('Cache-Control'),'public, max-age=3600',path);
    assert.equal(r.body,null,path);
  }
});
test('unknown IDs and unusable slug maps keep the app shell with 404 and no-store',async()=>{
  const cases:[string,(()=>Response)?][]=[
    ['unknown ID',()=>Response.json({deputado:{2:'ana'}})],
    ['missing map'],
    ['malformed JSON',()=>new Response('{')],
    ['array section',()=>Response.json({deputado:[]})],
    ['slash in slug',()=>Response.json({deputado:{1:'a/b'}})],
    ['uppercase slug',()=>Response.json({deputado:{1:'Ana'}})],
    ['non-string slug',()=>Response.json({deputado:{1:123}})],
    ['failed fetch',()=>{throw new Error('asset fetch failed');}],
  ];
  for(const [label,slugs] of cases){
    const a=site([],slugs),r=await worker.fetch(new Request('https://clareia.example/deputado/1'),{ASSETS:a});
    assert.equal(r.status,404,label);
    assert.equal(r.headers.get('Cache-Control'),'no-store',label);
    assert.equal(await r.text(),'<html>home',label);
    assert.deepEqual(a.seen,['/deputado/1','/slugs.json','/'],label);
  }
});
test('prototype names never trigger a slug map lookup',async()=>{
  for(const path of ['/deputado/__proto__','/deputado/constructor']){
    const a=site([],()=>new Response('{"deputado":{"__proto__":"ana","constructor":"ana"}}'));
    const r=await worker.fetch(new Request(`https://clareia.example${path}`),{ASSETS:a});
    assert.equal(r.status,404,path);
    assert.deepEqual(a.seen,[path,'/'],path);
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
  ['/data/x/index.json','<html>data'],['/api/outra','<html>api'],['/embed/estado/SP','<html>embed'],[longPath,'<html>long path'],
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
  assert.deepEqual(config.assets.run_worker_first,['/*']);
});

test('a successful HTML request records one visit with only the selected fields',async()=>{
  const env=visitFixture();
  const agent='Example Browser/1.0';
  const source='1234567890'.repeat(5);
  const req=new Request(`https://clareia.example/deputado/1-a?utm_source=${source}&email=a`,{
    headers:{Referer:'https://l.instagram.com/x?secret=1','User-Agent':agent,'Accept-Language':'pt-BR','CF-Connecting-IP':'192.0.2.12',Cookie:'session=private'},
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
  const verified=new Request('https://clareia.example/',{headers:{'Accept-Language':'pt-BR'}});
  Object.defineProperty(verified,'cf',{value:{country:'US',botManagement:{verifiedBot:true}}});
  await worker.fetch(verified,env);
  const agents=['Googlebot','Crawler','SPIDER','HeadlessChrome'];
  for(const agent of agents){
    await worker.fetch(new Request('https://clareia.example/',{headers:{'User-Agent':agent,'Accept-Language':'pt-BR'}}),env);
  }
  assert.deepEqual(env.points.map(point=>[point.blobs[1],point.blobs[4]]),[
    ['US','bot'],...agents.map(()=>['XX','bot']),
  ]);
});

test('ASN and browser headers classify visits',async()=>{
  for(const [asn,language,mode,classification] of [
    [16509,'pt-BR','navigate','bot'],
    [28573,null,'navigate','bot'],
    [28573,'  ','navigate','bot'],
    [28573,'pt-BR','cors','bot'],
    [28573,'pt-BR','navigate','human'],
    [28573,'pt-BR',null,'human'],
  ] as const){
    const env=visitFixture();
    const headers=new Headers({'User-Agent':'Example Browser/1.0'});
    if(language!==null)headers.set('Accept-Language',language);
    if(mode!==null)headers.set('Sec-Fetch-Mode',mode);
    const req=new Request('https://clareia.example/',{headers});
    Object.defineProperty(req,'cf',{value:{country:'BR',asn}});
    const response=await worker.fetch(req,env);
    assert.equal(response.status,200);
    assert.deepEqual(env.points.map(point=>point.blobs[4]),[classification],JSON.stringify([asn,language,mode]));
  }
});

test('the path blob stays complete while the percent-encoded index is limited to 96 bytes',async()=>{
  const env=visitFixture();
  await worker.fetch(new Request(`https://clareia.example${longPath}?ignored=1`,{headers:{'Accept-Language':'pt-BR'}}),env);
  assert.deepEqual(env.points,[{blobs:[longPath,'XX','','','human'],indexes:[longPath.slice(0,96)],doubles:[1]}]);
  assert.equal(Buffer.byteLength(env.points[0].indexes[0]),96);
});

test('excluded requests never record visits',async()=>{
  const env=visitFixture();
  for(const [method,path,status,contentType,body] of [
    ['GET','/data/x/index.json',200,htmlType,'<html>data'],
    ['GET','/api/outra',200,htmlType,'<html>api'],
    ['GET','/embed/estado/SP',200,htmlType,'<html>embed'],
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

const feed=(age=0,extra:object={})=>{
  const at=new Date(Date.now()-age).toISOString();
  const item=(n:number)=>({topic:'votacao',title:`Câmara vota projeto ${n}`,outlet:'G1',url:`https://g1.example/${n}`,publishedAt:at,outlets:['G1','Folha']});
  return JSON.stringify({generatedAt:at,items:[item(1),item(2)],...extra});
};
const newsAssets=(body:string|null)=>({fetch:async(r:Request)=>{
  const p=new URL(r.url).pathname;
  if(p==='/404')return new Response('<html>404 page',{status:200});
  if(p==='/news.json'&&body!==null)return new Response(r.method==='HEAD'?null:body,{headers:{'X-From':'asset'}});
  return new Response('Not found',{status:404});
}});
const getNews=(stored:string|null|Error|undefined,file:string|null,method='GET')=>worker.fetch(new Request('https://clareia.example/news.json',{method}),
  {ASSETS:newsAssets(file),...stored===undefined?{}:{NEWS:{get:async(key:string)=>{assert.equal(key,'news.json');if(stored instanceof Error)throw stored;return stored;}}}});

test('a stored publication answers /news.json with a short cache, with and without a static file',async()=>{
  const stored=feed();
  for(const file of [null,feed(3600e3),stored,'{broken']){
    const r=await getNews(stored,file);
    assert.equal(r.status,200);assert.equal(await r.text(),stored);assert.equal(r.headers.get('X-From'),null);
    assert.equal(r.headers.get('Cache-Control'),'public, max-age=300');assert.equal(r.headers.get('Content-Type'),'application/json; charset=utf-8');
  }
});
test('a stored publication carries the headers of the /* block of _headers',async()=>{
  const lines=(await fs.readFile(new URL('../real/_headers',import.meta.url),'utf8')).split(/\r?\n/);
  const block=lines.slice(lines.indexOf('/*')+1,lines.indexOf('',lines.indexOf('/*')));
  const r=await getNews(feed(),null);
  assert.ok(block.length>=5);
  for(const line of block){const i=line.indexOf(':');assert.equal(r.headers.get(line.slice(0,i).trim()),line.slice(i+1).trim(),line);}
});
test('HEAD on a stored publication has the headers and no body',async()=>{
  const r=await getNews(feed(),null,'HEAD');
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'public, max-age=300');assert.equal(r.body,null);
});
test('a static file newer than the stored publication wins, for GET and HEAD',async()=>{
  const file=feed();
  const r=await getNews(feed(3600e3),file);
  assert.equal(r.headers.get('X-From'),'asset');assert.equal(await r.text(),file);
  assert.equal((await getNews(feed(3600e3),file,'HEAD')).headers.get('X-From'),'asset');
});
test('an empty stored publication hides the strip even when the file of the deploy has items',async()=>{
  const empty=feed(0,{items:[]}),r=await getNews(empty,feed(3600e3));
  assert.equal(r.headers.get('X-From'),null);assert.equal(await r.text(),empty);
});
test('/news.json behaves as before when the stored publication cannot be served',async()=>{
  const valid=JSON.parse(feed());
  const bad:[string,string|null|Error|undefined][]=[
    ['no binding',undefined],['empty',null],['blank',''],['read failure',new Error('kv')],['broken JSON','{'],['null','null'],
    ['too old',feed(72*3600e3+1000)],['from the future',feed(-2*3600e3)],['bad date',feed(0,{generatedAt:'ontem'})],
    ['one item',feed(0,{items:valid.items.slice(0,1)})],['seven items',feed(0,{items:Array(7).fill(valid.items[0])})],
    ['http link',feed(0,{items:[valid.items[0],{...valid.items[1],url:'http://g1.example/2'}]})],
    ['one outlet',feed(0,{items:[valid.items[0],{...valid.items[1],outlets:['G1','G1']}]})],
    ['oversize',feed(0,{padding:'x'.repeat(NEWS_MAX_BYTES)})],
  ];
  const file=feed(100*3600e3);
  for(const [label,stored] of bad){
    const r=await getNews(stored,file);
    assert.equal(r.status,200,label);assert.equal(r.headers.get('X-From'),'asset',label);assert.equal(await r.text(),file,label);
    const missing=await getNews(stored,null);
    assert.equal(missing.status,404,label);assert.equal(missing.headers.get('Cache-Control'),'no-store',label);assert.equal(await missing.text(),'<html>404 page',label);
  }
});
