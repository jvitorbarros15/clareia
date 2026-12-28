import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {publishNews} from '../src/news-publish.ts';
import type {Wrangler} from '../src/news-publish.ts';

const generatedAt=new Date().toISOString();
const item={topic:'votacao',title:'Câmara vota projeto',outlet:'Agência Câmara',url:'https://camara.example/noticia',publishedAt:generatedAt,outlets:['Agência Câmara','Agência Brasil']};
const another={...item,topic:'politica',title:'Planalto anuncia reforma ministerial',url:'https://brasil.example/reforma'};
const payload=JSON.stringify({generatedAt,items:[item,another]});

async function collection(t:import('node:test').TestContext,items:object[]=[item,another]){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-news-publish-test-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'news-20261210-1200'));
  await fs.writeFile(path.join(root,'news-20261210-1200','carousel.json'),JSON.stringify({generatedAt,items}));
  return root;
}
// An in-memory namespace that answers like wrangler kv key get and put.
function fakeWrangler(stored:string|null=null,fail:{get?:string;put?:string}={},corrupt=false){
  const calls:string[][]=[],state={stored};
  const run:Wrangler=async args=>{
    calls.push(args);
    const action=args[2] as 'get'|'put';
    if(fail[action])return {code:1,stdout:'',stderr:fail[action]};
    if(action==='put')state.stored=(await fs.readFile(args[args.indexOf('--path')+1],'utf8'))+(corrupt?' ':'');
    if(action==='get'&&state.stored===null)return {code:1,stdout:'',stderr:'✘ [ERROR] Failed to fetch https://api.example/values/news.json - 404: Not Found'};
    return {code:0,stdout:action==='get'?state.stored!:'',stderr:''};
  };
  return {run,calls,state,actions:()=>calls.map(args=>args[2])};
}

test('a new collection is written to the remote NEWS binding and read back',async t=>{
  const root=await collection(t),kv=fakeWrangler();
  assert.equal(await publishNews({root,wrangler:kv.run}),`Publicado: 2 itens da coleta de ${generatedAt}.`);
  assert.equal(kv.state.stored,payload);
  assert.deepEqual(kv.actions(),['get','put','get']);
  for(const args of kv.calls){
    assert.deepEqual(args.slice(0,2),['kv','key']);assert.equal(args[3],'news.json');
    assert.equal(args[args.indexOf('--binding')+1],'NEWS');assert.ok(args.includes('--remote'));
  }
});
test('content that is already published is not written again',async t=>{
  const root=await collection(t),kv=fakeWrangler(payload);
  assert.match(await publishNews({root,wrangler:kv.run}),/^Sem mudança/);
  assert.deepEqual(kv.actions(),['get']);
});
test('with nothing publishable the published key is left alone',async t=>{
  const root=await collection(t,[item,{...another,title:'PF prende deputado'}]),kv=fakeWrangler('old');
  assert.match(await publishNews({root,wrangler:kv.run}),/^Nada a publicar: menos de 2 itens válidos\./);
  assert.deepEqual(kv.calls,[]);assert.equal(kv.state.stored,'old');
});
test('a payload that carries a CPF is refused before any call',async t=>{
  const root=await collection(t,[item,{...another,title:'Planalto anuncia reforma 529.982.247-25'}]),kv=fakeWrangler();
  await assert.rejects(publishNews({root,wrangler:kv.run}),/CPF/);
  assert.deepEqual(kv.calls,[]);
});
test('a dry run lists topic, outlet and title and calls nothing',async t=>{
  const root=await collection(t),kv=fakeWrangler();
  assert.equal(await publishNews({root,dryRun:true,wrangler:kv.run}),'votacao | Agência Câmara | Câmara vota projeto\npolitica | Agência Câmara | Planalto anuncia reforma ministerial');
  assert.deepEqual(kv.calls,[]);
});
test('clear publishes an empty list that a later collection replaces, and does not read the collections',async t=>{
  const root=await collection(t),kv=fakeWrangler(payload),now=Date.parse(generatedAt)+3600e3;
  assert.equal(await publishNews({root:'does-not-exist',clear:true,now,wrangler:kv.run}),'Em pauta saiu do ar até a próxima coleta.');
  assert.deepEqual(JSON.parse(kv.state.stored!),{generatedAt:new Date(now).toISOString(),items:[]});
  assert.match(await publishNews({root,now,wrangler:kv.run}),/já está fora do ar/);
  await fs.mkdir(path.join(root,'news-20261210-1300'));
  await fs.writeFile(path.join(root,'news-20261210-1300','carousel.json'),JSON.stringify({generatedAt:new Date(now+1).toISOString(),items:[item,another]}));
  assert.match(await publishNews({root,now:now+2,wrangler:kv.run}),/^Publicado: 2 itens/);
  await assert.rejects(publishNews({root:'does-not-exist',clear:true,dryRun:true,wrangler:kv.run}),/--dry-run não pode/);
});
test('an older collection never replaces a newer publication',async t=>{
  const root=await collection(t),newer=JSON.stringify({generatedAt:new Date(Date.parse(generatedAt)+60e3).toISOString(),items:[another,item]}),kv=fakeWrangler(newer);
  assert.match(await publishNews({root,wrangler:kv.run}),/^Sem mudança: o que está publicado é mais novo/);
  assert.equal(kv.state.stored,newer);assert.deepEqual(kv.actions(),['get']);
  const stale=fakeWrangler(JSON.stringify({generatedAt:new Date(Date.parse(generatedAt)-73*3600e3).toISOString(),items:[another,item]}));
  assert.match(await publishNews({root,wrangler:stale.run}),/^Publicado/);
});
test('block takes one item off the air now and in every later publication',async t=>{
  const third={...item,topic:'agenda',title:'Pauta da semana',url:'https://camara.example/pauta'},root=await collection(t,[item,another,third]),kv=fakeWrangler();
  await publishNews({root,wrangler:kv.run});
  assert.equal(await publishNews({root,block:`${another.url}?utm_source=x#topo`,wrangler:kv.run}),`Publicado: 2 itens da coleta de ${generatedAt}. Bloqueado: ${another.url}`);
  assert.deepEqual(JSON.parse(kv.state.stored!).items.map((i:{url:string})=>i.url),[item.url,third.url]);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(root,'blocked.json'),'utf8')),[another.url]);
  assert.match(await publishNews({root,wrangler:kv.run}),/^Sem mudança/);
  // One item left is not a strip: the empty list hides it, and the file of the last deploy does not come back.
  assert.equal(await publishNews({root,block:item.url,wrangler:kv.run}),`Em pauta saiu do ar até a próxima coleta. Bloqueado: ${item.url}`);
  assert.deepEqual(JSON.parse(kv.state.stored!).items,[]);
  await assert.rejects(publishNews({root,block:'https://camara.example/outra',wrangler:kv.run}),/nada foi bloqueado/);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(root,'blocked.json'),'utf8')),[another.url,item.url]);
  await assert.rejects(publishNews({root,block:'javascript:alert(1)',wrangler:kv.run}),/endereço https/);
  await assert.rejects(publishNews({root,block:item.url,dryRun:true,wrangler:kv.run}),/--dry-run não pode/);
});
test('blocking one address blocks the whole story, however the address was copied',async t=>{
  const third={...item,topic:'agenda',title:'Pauta da semana',url:'https://camara.example/pauta'},folha='https://folha.example/reforma',root=await collection(t,[item,{...another,sources:[{outlet:'G1',url:another.url},{outlet:'Folha',url:folha}]},third]),kv=fakeWrangler();
  await publishNews({root,block:`${another.url}/?fbclid=1`,wrangler:kv.run});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(root,'blocked.json'),'utf8')),[another.url,folha]);
  await fs.mkdir(path.join(root,'news-20261210-1300'));
  await fs.writeFile(path.join(root,'news-20261210-1300','carousel.json'),JSON.stringify({generatedAt,items:[item,{...another,url:folha},third]}));
  await publishNews({root,wrangler:kv.run});
  assert.deepEqual(JSON.parse(kv.state.stored!).items.map((i:{url:string})=>i.url),[item.url,third.url]);
});
test('a block after clear does not bring the strip back, and an unreadable block list fails',async t=>{
  const third={...item,topic:'agenda',title:'Pauta da semana',url:'https://camara.example/pauta'},root=await collection(t,[item,another,third]),kv=fakeWrangler(),now=Date.parse(generatedAt)+3600e3;
  await publishNews({root,clear:true,now,wrangler:kv.run});
  assert.match(await publishNews({root,block:another.url,now:now+1,wrangler:kv.run}),/já está fora do ar.*Bloqueado/);
  assert.deepEqual(JSON.parse(kv.state.stored!).items,[]);
  await fs.writeFile(path.join(root,'blocked.json'),'{');
  await assert.rejects(publishNews({root,wrangler:kv.run}),/blocked\.json ilegível/);
});
test('a readback that differs from what was sent fails',async t=>{
  const root=await collection(t);
  await assert.rejects(publishNews({root,wrangler:fakeWrangler(null,{},true).run}),/não confere/);
});
test('a wrangler failure stops the run, and a failed read never leads to a write',async t=>{
  const root=await collection(t),kv=fakeWrangler(null,{get:'✘ [ERROR] Authentication error'});
  await assert.rejects(publishNews({root,wrangler:kv.run}),/get falhou.*Authentication error/);
  assert.deepEqual(kv.actions(),['get']);
  await assert.rejects(publishNews({root,wrangler:fakeWrangler(null,{put:'✘ [ERROR] limite'}).run}),/put falhou.*limite/);
});
