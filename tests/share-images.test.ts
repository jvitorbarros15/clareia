import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {deputyDescription,renderDeputy,renderState,resolveOptions,senatorDescription,writePrerendered} from '../src/prerender.ts';
import type {Deputy,PartyVote,Period,Senator} from '../src/prerender.ts';
import {ceilingUse,ufStandings} from '../src/ceiling-use.ts';
import type {CeilingUse} from '../src/ceiling-use.ts';
import {PORTAL_2026_NOTE} from '../src/cota-ceiling-2026-portal.ts';
import {buildSiteCeiling} from '../src/ceiling-site.ts';
import {ceilingLine,DISCLAIMER,FORMATS,SENATOR_SOURCE,SOURCE,monogram,monogramColors,nameSize,senatorShareFactOf,shareFactOf,shareHash,shareName,stateShareFactOf,valueSize,voteShareFactOf} from '../src/share-facts.ts';
import {generateSenatorShareImages,generateShareImages,generateVoteShareImages,loadShareAssets,openRenderer,shareBody,shareDocument} from '../src/share-images.ts';
import {jpegSize} from '../src/prerender.ts';
import type {Renderer} from '../src/share-images.ts';
import {scanCpfs} from '../src/cpf-scan.ts';
import {openDB} from '../src/store.ts';
import {publishDomain,recordDomainAudit} from '../src/publications.ts';
import {buildSite} from '../src/build-site.ts';
import {canonical,hash,snapshotId} from '../src/model.ts';
import type {Expense,Snapshot} from '../src/model.ts';
import {storeSenatorsVersion} from '../src/senado-publication.ts';
import type {SenatorYearRecord,SenatorsVersion} from '../src/senado-publication.ts';
import {checkShareImages} from '../src/share-check.ts';
import {mixedCeiling2026,reportFor} from './fixtures/cota-ceiling.ts';

const PAGE=path.join(import.meta.dirname,'..','real');
const shell=await fs.readFile(path.join(PAGE,'index.html'),'utf8');
const period:Period={year:'2025',coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6};
const normal:Deputy={id:100,name:'Maria da Silva',uf:'SP',ufNote:null,party:'PL (atual)',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,sourceUrl:'https://www.camara.leg.br/deputados/100',exercisedMonths:12,noExercise:false,comparable:true,heldMonths:[],exerciseReviewMonths:[],cents:123456789,hasCells:true,projects:7};
const partial:Deputy={...normal,id:101,heldMonths:[2],cents:-5000};
const none:Deputy={...normal,id:102,noExercise:true,exercisedMonths:0,cents:0};
const assets=await loadShareAssets(PAGE);
const jpeg=Buffer.from([0xff,0xd8,0xff,0xd9]);

test('the state share fact uses the exact total and period printed on the state page',()=>{
  const deputies=[normal,partial,{...normal,id:103,uf:'RJ'},{...none,cents:8000}];
  const fact=stateShareFactOf('SP',deputies,period)!;
  const html=renderState(shell,'SP',deputies,period,'https://example.test');
  assert.ok(html.includes(`Cota total em Jan–Dez 2025: ${fact.value} (valor exato).`));
  assert.equal(fact.value,'R$\u00a01.234.517,89');
  assert.equal(fact.context,'2 deputados federais · Jan–Dez 2025');
  const caveat='Inclui 1 deputado com total parcial; meses em revisão ficam fora da soma.';
  assert.ok(html.includes(caveat));
  assert.deepEqual(fact.notes,[caveat,DISCLAIMER]);
  assert.equal(fact.status,'partial');
  assert.ok(fact.alt.includes(caveat));
  assert.deepEqual(stateShareFactOf('RJ',deputies,period)!.notes,[DISCLAIMER]);
  assert.match(shareBody(fact,'wide',assets,null),/class="mono"[^>]*>SP<\/div>/);
  assert.equal(stateShareFactOf('AC',deputies,period),null);
});

test('votes without a result or rejected with more Sim than Não get no share card',()=>{
  const base:PartyVote={id:'v1',date:'2025-11-20',description:'PEC 1/2025',objects:[{billId:1,title:'PEC 1/2025'}],declared:{yes:300,no:150,other:0},approved:'1',matchesDeclared:true};
  assert.equal(voteShareFactOf(base)!.value,'Aprovado 300 a 150');
  assert.equal(voteShareFactOf({...base,approved:'0'}),null);
  assert.equal(voteShareFactOf({...base,approved:null}),null);
  assert.equal(voteShareFactOf({...base,approved:'0',declared:{yes:100,no:300,other:0}})!.value,'Rejeitado 100 a 300');
});

test('the fact of a normal deputy states the period and the exact total',()=>{
  const f=shareFactOf(normal,period);
  assert.equal(f.status,'full');
  assert.equal(f.label,'Despesas no recorte (Jan–Dez 2025)');
  assert.equal(f.value,'R$ 1.234.567,89');
  assert.equal(f.context,'Deputado(a) federal · SP · PL (atual)');
  assert.deepEqual(f.notes,[]);
  assert.ok(deputyDescription(normal,period).includes(`${f.label}: ${f.value}.`));
  const switched:Deputy={...normal,party:'PP',partyBefore:'antes UNIÃO, até mar/2026'};
  assert.equal(shareFactOf(switched,period).context,'Deputado(a) federal · SP · PP');
  assert.ok(deputyDescription(switched,period).startsWith('Deputado(a) federal · SP · PP.'));
});
test('a partial total carries the exclusion note of the page and a negative value keeps its sign',()=>{
  const f=shareFactOf(partial,period);
  assert.equal(f.status,'partial');
  assert.equal(f.value,'−R$ 50,00');
  assert.deepEqual(f.notes,['Total parcial: março de 2025 está em revisão e fora da soma. Não entra em rankings nem comparações.']);
  assert.ok(deputyDescription(partial,period).includes(f.notes[0]));
  assert.equal(shareFactOf({...partial,hasCells:false},period).value,'Em revisão');
  assert.equal(shareFactOf({...partial,hasCells:false},period).status,'review');
  const few=shareFactOf({...normal,exercisedMonths:3},period);
  assert.equal(few.status,'few-months');
  assert.ok(few.notes[0].startsWith('Exerceu o mandato em 3 de 12 meses'));
});
test('someone with no confirmed exercise never gets a zero',()=>{
  const f=shareFactOf(none,period);
  assert.equal(f.status,'no-exercise');
  assert.equal(f.value,'Sem exercício confirmado em 2025');
  assert.equal(f.label,'');
  assert.ok(!f.value.includes('R$'));
  assert.ok(deputyDescription(none,period).includes(f.value));
});
test('the image always carries the source line and the irregularity caveat, and no ranking words',()=>{
  for(const d of [normal,partial,none]){
    const html=shareBody(shareFactOf(d,period),'wide',assets,null);
    assert.ok(html.includes(DISCLAIMER)&&html.includes(SOURCE));
    assert.ok(!/melhor|pior|ranking:|posição|[0-9]º/i.test(html.replace(/Não entra em rankings nem comparações\./,'')));
  }
});
test('every text from data is escaped in the template',()=>{
  const evil={...normal,name:'<img src=x onerror=alert(1)>&"\'',party:'<b>X</b>'};
  const html=shareBody(shareFactOf(evil,period),'square',assets,null);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<b>X</b>'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&amp;&quot;&#39;'));
  const doc=shareDocument(shareFactOf(evil,period),'wide',assets,jpeg);
  assert.ok(doc.includes("default-src 'none'"));
  assert.ok(!/https?:\/\//.test(doc.replace(/xmlns="[^"]*"/g,'')));
});
test('a long name picks a smaller size and never a larger one',()=>{
  const order=['xl','l','m','s','xs'];
  for(const format of ['wide','square'] as const){
    let last=0;
    for(let n=1;n<=120;n++){const i=order.indexOf(nameSize('a'.repeat(n),format));assert.ok(i>=last);last=i;}
    assert.equal(nameSize('Ana Lima',format),'xl');
    assert.equal(nameSize('a'.repeat(90),format),'xs');
  }
  assert.equal(valueSize('R$ 1.234.567,89'),'big');
  assert.equal(valueSize('R$ 123.456.789,00'),'mid');
  assert.equal(valueSize('Sem exercício confirmado em 2025'),'small');
});
test('the monogram is deterministic, skips particles and survives odd names',()=>{
  assert.equal(monogram('Maria da Silva'),'MS');
  assert.equal(monogram('Ângela D\'Ávila'),'ÂD');
  assert.equal(monogram('Zé'),'Z');
  assert.equal(monogram('  '),'?');
  assert.equal(monogram('de da'),'DD');
  assert.deepEqual(monogramColors(7),monogramColors(7));
  assert.notDeepEqual(monogramColors(1),monogramColors(2));
  const html=shareBody(shareFactOf(normal,period),'wide',assets,null);
  assert.ok(html.includes('class="mono"')&&html.includes('>MS<'));
  assert.ok(shareBody(shareFactOf(normal,period),'wide',assets,jpeg).includes('data:image/jpeg;base64,'));
});
test('the content hash changes only when an input changes',()=>{
  const f=shareFactOf(normal,period),h=shareHash(f,jpeg,assets.sha);
  assert.equal(h,shareHash(shareFactOf({...normal,projects:99,sourceUrl:'https://x.test',heldMonths:[]},period),jpeg,assets.sha));
  assert.notEqual(h,shareHash(shareFactOf({...normal,cents:normal.cents+1},period),jpeg,assets.sha));
  assert.notEqual(h,shareHash(shareFactOf(partial,period),jpeg,assets.sha));
  assert.notEqual(h,shareHash(shareFactOf(normal,{...period,year:'2026'}),jpeg,assets.sha));
  assert.notEqual(h,shareHash(f,Buffer.from([0xff,0xd8,0x00,0xff,0xd9]),assets.sha));
  assert.notEqual(h,shareHash(f,null,assets.sha));
  assert.notEqual(h,shareHash(f,jpeg,'outro'));
  assert.equal(shareName(100,h,'wide'),`100-${h.slice(0,12)}.jpg`);
  assert.equal(shareName(100,h,'square'),`100-${h.slice(0,12)}-square.jpg`);
});
test('the deputy page points og:image at the horizontal image and falls back to the portrait',()=>{
  const meta=(html:string,key:string)=>new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)?.[1];
  const share={url:'https://example.test/data/p/share/100-abc.jpg',alt:'Imagem'};
  const html=renderDeputy(shell,normal,period,'https://example.test',{url:'https://example.test/p.jpg',width:10,height:20},share);
  assert.equal(meta(html,'og:image'),share.url);
  assert.equal(meta(html,'og:image:width'),'1200');
  assert.equal(meta(html,'og:image:height'),'630');
  assert.equal(meta(html,'og:image:type'),'image/jpeg');
  assert.equal(meta(html,'twitter:card'),'summary_large_image');
  assert.equal(meta(html,'twitter:image'),share.url);
  const plain=renderDeputy(shell,normal,period,'https://example.test',{url:'https://example.test/p.jpg',width:10,height:20});
  assert.equal(meta(plain,'og:image'),'https://example.test/p.jpg');
  assert.equal(meta(plain,'twitter:card'),'summary');
});

const png=(width:number,height:number)=>{const b=Buffer.alloc(40);b.writeUInt16BE(0xffd8,0);b.writeUInt16BE(0xffc0,2);b.writeUInt16BE(11,4);b.writeUInt8(8,6);b.writeUInt16BE(height,7);b.writeUInt16BE(width,9);return b;};
function stub(log:string[]):Renderer{
  return {async render(job){log.push(`${job.fact.deputyId}:${job.format}`);const {width,height}=FORMATS[job.format];return png(width,height);},async close(){}};
}
test('a long vote title uses the clamped template and renders with a string id and no portrait',async()=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'share-vote-'));
  try{
    const name=`PL 42/2025 — ${'Proposta de alteração legislativa '.repeat(30).trim()}`;
    const vote:PartyVote={id:'v_42.1',date:'2025-11-20',description:'Substitutivo',objects:[{billId:42,title:name.replace(' — ','\n —  ')}],declared:{yes:361,no:122,other:0},approved:'1',matchesDeclared:true};
    const log:string[]=[],renderer=stub(log),render=renderer.render;
    renderer.render=async job=>{
      assert.equal(job.portrait,null);
      assert.equal(job.fact.name,name);
      assert.equal(job.fact.context,'20/11/2025 · Câmara dos Deputados');
      assert.equal(job.fact.value,'Aprovado 361 a 122');
      assert.deepEqual(job.fact.notes,[]);
      const html=shareDocument(job.fact,job.format,assets,job.portrait);
      assert.match(html,/-webkit-line-clamp:3/);
      assert.match(html,/<h1 class="name xs clamp">/);
      assert.match(html,/>Sim 361\nNão 122<\/div>/);
      return render(job);
    };
    const outDir=path.join(tmp,'out');
    const options={outDir,votes:[vote],pageDir:PAGE,cacheDir:path.join(tmp,'cache'),renderer};
    const result=await generateVoteShareImages(options);
    assert.deepEqual(log,[`${vote.id}:wide`,`${vote.id}:square`]);
    const share=result.names.get(vote.id)!;
    assert.match(share.name,/^v_42\.1-[a-f0-9]{12}$/);
    assert.equal((await generateVoteShareImages(options)).reused,2);
    await assert.rejects(generateVoteShareImages({...options,votes:[{...vote,id:'../unsafe'}]}),/Identificador de votação inválido/);

    const siteUrl='https://example.test';
    await fs.writeFile(path.join(outDir,'index.html'),shell);
    await writePrerendered(outDir,'pub',[],period,resolveOptions({siteUrl,shareImages:true}),new Map(),[],[],[vote],undefined,undefined,false,{votes:result.names});
    const page=await fs.readFile(path.join(outDir,'votacao',`${vote.id}.html`),'utf8');
    assert.ok(page.includes(`<meta property="og:image" content="${siteUrl}/votacao/share/${share.name}.jpg">`));
    assert.ok(page.includes(`<h1>${name}</h1>`));

    await fs.writeFile(path.join(outDir,'manifest.json'),JSON.stringify({base:'data/pub'}));
    await generateShareImages({outDir,publicationId:'pub',deputies:[normal],period,portraitsDir:tmp,pageDir:PAGE,cacheDir:path.join(tmp,'deputy-cache'),renderer:stub([])});
    await checkShareImages(outDir);
    const jpegPath=path.join(outDir,'votacao','share',`${share.name}.jpg`);
    await fs.writeFile(jpegPath,png(10,10));
    await assert.rejects(checkShareImages(outDir),/fora do tamanho 1200x630/);
    await fs.unlink(jpegPath);
    await assert.rejects(checkShareImages(outDir),/ausente.*votacao/);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
test('images are cached by content and only changed deputies render again',async()=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'share-'));
  try{
    const portraits=path.join(tmp,'portraits');await fs.mkdir(portraits);await fs.writeFile(path.join(portraits,'100.jpg'),jpeg);
    const run=async(deputies:Deputy[],log:string[])=>generateShareImages({outDir:path.join(tmp,'out'),publicationId:'pub',deputies,period,portraitsDir:portraits,pageDir:PAGE,cacheDir:path.join(tmp,'cache'),renderer:stub(log)});
    const first:string[]=[],a=await run([normal,partial],first);
    assert.equal(first.length,4);assert.equal(a.rendered,4);assert.equal(a.reused,0);
    const index=JSON.parse(await fs.readFile(path.join(tmp,'out','data','pub','share','index.json'),'utf8'));
    assert.deepEqual(Object.keys(index),['100','101']);
    for(const id of ['100','101']){
      for(const f of ['','-square'])assert.ok(jpegSize(await fs.readFile(path.join(tmp,'out','data','pub','share',`${index[id]}${f}.jpg`))));
    }
    assert.equal(a.names.get(100)!.alt,shareFactOf(normal,period).alt);
    const second:string[]=[],b=await run([normal,partial],second);
    assert.deepEqual(second,[]);assert.equal(b.reused,4);
    const third:string[]=[],c=await run([normal,{...partial,cents:-6000}],third);
    assert.deepEqual(third.sort(),['101:square','101:wide']);
    assert.equal(c.reused,2);
    assert.equal((await fs.readdir(path.join(tmp,'cache'))).length,4);
    assert.equal((await fs.readdir(path.join(tmp,'out','data','pub','share'))).length,5);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
test('a render with the wrong size stops the build',async()=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'share-'));
  try{
    const bad:Renderer={async render(){return png(10,10);},async close(){}};
    await assert.rejects(generateShareImages({outDir:path.join(tmp,'out'),publicationId:'pub',deputies:[normal],period,portraitsDir:tmp,pageDir:PAGE,cacheDir:path.join(tmp,'cache'),renderer:bad}),/fora do tamanho 1200x630/);
    assert.deepEqual(await fs.readdir(path.join(tmp,'cache')),[]);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

const okUse=(tenths:number,uf='AC'):CeilingUse=>({status:'ok',counted:[{month:1,uf,expenseCents:1,ceilingCents:1,records:1}],excluded:[],outside:[],expenseCents:1,ceilingCents:1,tenths});

test('real renderer: exact sizes, long name, no portrait, and a layout that does not fit is refused',async t=>{
  let renderer:Renderer;
  try{renderer=await openRenderer(assets,1);}catch(e){t.skip(String((e as Error).message));return;}
  try{
    const long={...normal,id:103,name:'Francisco Pereira Gonçalves de Albuquerque Montenegro Cavalcanti da Rocha Lima Sobrinho',heldMonths:[2,3]};
    const merged={...long,id:104,ufNote:'UF dos eventos da legislatura',party:'SOLIDARIEDADE',partyNote:'PROS registrado em fev/2023; partido extinto, sucedido pelo SOLIDARIEDADE (fev/2023)'};
    for(const d of [normal,partial,none,long,merged])for(const format of ['wide','square'] as const){
      const bytes=await renderer.render({fact:shareFactOf(d,period),format,portrait:null});
      assert.deepEqual(jpegSize(bytes),{width:FORMATS[format].width,height:FORMATS[format].height});
    }
    const longCeiling={...long,id:105,heldMonths:[],use:okUse(818,'SP')};
    const mergedCeiling={...merged,id:106,heldMonths:[],use:okUse(1048,'SP')};
    const standing={uf:'SP',rank:12,total:70};
    for(const d of [longCeiling,mergedCeiling])for(const format of ['wide','square'] as const){
      const bytes=await renderer.render({fact:shareFactOf(d,{...period,year:'2026'},standing,PORTAL_2026_NOTE),format,portrait:null});
      assert.deepEqual(jpegSize(bytes),{width:FORMATS[format].width,height:FORMATS[format].height});
    }
    const absurd={...normal,name:'W'.repeat(400)};
    await assert.rejects(renderer.render({fact:shareFactOf(absurd,period),format:'wide',portrait:null}),/não cabe no modelo/);
  }finally{await renderer.close();}
});

test('the ceiling line states the share and the position among comparable deputies of the state',()=>{
  assert.equal(ceilingLine(okUse(818),{uf:'AC',rank:1,total:7}),'81,8% do teto da cota do AC · maior uso entre 7 deputados comparáveis do estado');
  assert.equal(ceilingLine(okUse(818),{uf:'AC',rank:3,total:7}),'81,8% do teto da cota do AC · 3º maior uso entre 7 deputados comparáveis do estado');
  assert.equal(ceilingLine(okUse(1048),{uf:'AC',rank:7,total:7}),'104,8% do teto da cota do AC · menor uso entre 7 deputados comparáveis do estado');
  assert.equal(ceilingLine(okUse(1000),{uf:'AC',rank:1,total:1}),'100,0% do teto da cota do AC');
  assert.equal(ceilingLine(okUse(500),null),'50,0% do teto da cota do AC');
  assert.equal(ceilingLine(okUse(500,'SP'),null),'50,0% do teto da cota de SP');
  assert.equal(ceilingLine(okUse(500,'BA'),null),'50,0% do teto da cota da BA');
  const unconfirmed:CeilingUse={status:'unconfirmed',counted:[],excluded:[],outside:[],missing:[1]};
  assert.equal(ceilingLine(unconfirmed,{uf:'AC',rank:1,total:7}),'');
  assert.equal(ceilingLine(undefined,null),'');
});
test('the position counts only comparable deputies whose counted months are all in one state',()=>{
  const mixed:CeilingUse={...okUse(900),counted:[{month:1,uf:'AC',expenseCents:1,ceilingCents:1,records:1},{month:2,uf:'SP',expenseCents:1,ceilingCents:1,records:1}]} as CeilingUse;
  const s=ufStandings([
    {id:1,name:'Ana',comparable:true,use:okUse(900)},
    {id:2,name:'Bia',comparable:true,use:okUse(950)},
    {id:3,name:'Caio',comparable:false,use:okUse(990)},
    {id:4,name:'Davi',comparable:true,use:mixed},
    {id:5,name:'Eva',comparable:true,use:{status:'unconfirmed',counted:[],excluded:[],outside:[],missing:[1]}},
    {id:6,name:'Fabio',comparable:true,use:okUse(900)},
    {id:7,name:'Gil',comparable:true,use:okUse(100,'SP')}
  ]);
  assert.deepEqual(s.get(2),{uf:'AC',rank:1,total:3});
  assert.deepEqual(s.get(1),{uf:'AC',rank:2,total:3});
  assert.deepEqual(s.get(6),{uf:'AC',rank:3,total:3});
  assert.deepEqual(s.get(7),{uf:'SP',rank:1,total:1});
  for(const id of [3,4,5])assert.equal(s.has(id),false);
});
test('the line reaches the fact and the alt text only for a full or few-months total with a confirmed share',()=>{
  const withUse={...normal,use:okUse(818,'SP')},st={uf:'SP',rank:2,total:5};
  const f=shareFactOf(withUse,period,st);
  assert.equal(f.ceiling,'81,8% do teto da cota de SP · 2º maior uso entre 5 deputados comparáveis do estado');
  assert.ok(f.alt.includes(f.ceiling));
  assert.ok(shareBody(f,'wide',assets,null).includes(f.ceiling));
  assert.equal(shareFactOf({...withUse,heldMonths:[2]},period,st).ceiling,'');
  assert.equal(shareFactOf({...withUse,hasCells:false,heldMonths:[2]},period,st).ceiling,'');
  assert.equal(shareFactOf({...withUse,noExercise:true},period,st).ceiling,'');
  assert.equal(shareFactOf(normal,period).ceiling,'');
});

test('2026 mixed ceiling appends the note in the share text while 2025 has no note',async()=>{
  const site2026=mixedCeiling2026(),{report:r2025,audit:a2025}=reportFor(2025),site2025=buildSiteCeiling(r2025,a2025,2025);
  assert.equal(site2025.note,undefined);
  const m=(month:number,cents:number)=>({month,cents,records:1,exercise:'full',held:false,ufStatus:'single',uf:'SP'});
  const use2026=ceilingUse([m(1,1000000),m(2,9999999),m(3,2000000)],site2026,true);
  const use2025=ceilingUse([m(1,1000000),m(2,2000000),m(3,2000000)],site2025,true);
  assert.equal(use2026.status,'ok');assert.equal(use2025.status,'ok');
  const period2026:Period={year:'2026',coverage:[0,1,2],minMonths:3};
  const st={uf:'SP',rank:1,total:2};
  assert.ok(ceilingLine(use2026,st,site2026.note).endsWith(` · ${PORTAL_2026_NOTE}`));
  assert.ok(ceilingLine(use2026,null,site2026.note).endsWith(` · ${PORTAL_2026_NOTE}`));
  assert.equal(ceilingLine({status:'unconfirmed',counted:[],excluded:[],outside:[],missing:[1]},st,site2026.note),'');
  const d2026:Deputy={...normal,id:201,use:use2026},d2025:Deputy={...normal,id:202,use:use2025};
  const f2026=shareFactOf(d2026,period2026,st,site2026.note);
  const f2025=shareFactOf(d2025,period,st,site2025.note);
  assert.ok(f2026.ceiling.includes(PORTAL_2026_NOTE)&&f2026.alt.includes(PORTAL_2026_NOTE));
  assert.ok(shareBody(f2026,'wide',assets,null).includes(PORTAL_2026_NOTE));
  assert.ok(!f2025.ceiling.includes(PORTAL_2026_NOTE)&&!f2025.alt.includes(PORTAL_2026_NOTE));
  assert.notEqual(shareHash(f2026,null,assets.sha),shareHash(shareFactOf(d2026,period2026,st),null,assets.sha));

  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'share-note-'));
  try{
    const seen2026:string[]=[],seen2025:string[]=[];
    const capture=(out:string[]):Renderer=>({async render(job){out.push(job.fact.ceiling);const {width,height}=FORMATS[job.format];return png(width,height);},async close(){}});
    const r26=await generateShareImages({outDir:path.join(tmp,'out26'),publicationId:'p',deputies:[d2026],period:period2026,portraitsDir:tmp,pageDir:PAGE,cacheDir:path.join(tmp,'c26'),ceilingNote:site2026.note,renderer:capture(seen2026)});
    const r25=await generateShareImages({outDir:path.join(tmp,'out25'),publicationId:'p',deputies:[d2025],period,portraitsDir:tmp,pageDir:PAGE,cacheDir:path.join(tmp,'c25'),ceilingNote:site2025.note,renderer:capture(seen2025)});
    assert.ok(seen2026.length>0&&seen2026.every(c=>c.includes(PORTAL_2026_NOTE)));
    assert.ok(r26.names.get(201)!.alt.includes(PORTAL_2026_NOTE));
    assert.ok(seen2025.length>0&&seen2025.every(c=>!c.includes(PORTAL_2026_NOTE)));
    assert.ok(!r25.names.get(202)!.alt.includes(PORTAL_2026_NOTE));
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

const senator:Senator={
  senatorId:5899,
  year:2025,
  name:'Vanderlan Cardoso',
  totalCents:913383,
  records:2,
  months:[
    {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
    {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
  ],
  review:{'empty-type':1,'kept-company':0,withheld:0,'possible-duplicate':0},
};

test('senator share fact matches senatorDescription, uses the Senado source, keeps deputy facts unchanged and has no CPF',()=>{
  assert.equal('source' in shareFactOf(normal,period),false);
  const f=senatorShareFactOf(senator);
  assert.equal(f.deputyId,5899);
  assert.equal(f.name,'Vanderlan Cardoso');
  assert.equal(f.context,'Senador(a) · MDB · GO');
  assert.equal(f.label,'Despesas da CEAPS em 2025');
  assert.equal(f.value,'R$\u00a09.133,83');
  assert.equal(f.ceiling,'');
  assert.deepEqual(f.notes,['1 lançamento sem tipo de despesa fica fora dos totais.']);
  assert.equal(f.source,SENATOR_SOURCE);
  assert.ok(senatorDescription(senator).includes(`${f.context}.`));
  assert.ok(senatorDescription(senator).includes(`${f.label}: ${f.value}`));
  assert.ok(senatorDescription(senator).includes(f.notes[0]));

  assert.equal(senatorShareFactOf({...senator,year:2024,months:[
    {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
    {month:2,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
  ]}).context,'Senador(a) · MDB · GO');
  assert.equal(senatorShareFactOf({...senator,months:[{month:1,exercise:'full',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'}]}).context,'Senador(a) · MDB · GO');

  assert.deepEqual(senatorShareFactOf({...senator,review:{...senator.review,'empty-type':0}}).notes,[]);
  assert.deepEqual(senatorShareFactOf({...senator,review:{...senator.review,'empty-type':2}}).notes,['2 lançamentos sem tipo de despesa ficam fora dos totais.']);

  const html=shareBody(f,'wide',assets,null);
  assert.ok(html.includes(SENATOR_SOURCE));
  assert.ok(html.includes(DISCLAIMER));
  assert.ok(!html.includes(SOURCE));
  assert.ok(html.includes('class="mono"')&&html.includes('>VC<'));
  assert.equal(scanCpfs(shareDocument(f,'wide',assets,null),new Set()),0);
  assert.equal(scanCpfs(shareDocument(f,'square',assets,jpeg),new Set()),0);
});

test('senator share images write under senadores/share, reuse their cache, use monogram without portrait and skip unnamed senators',async()=>{
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'share-sen-'));
  try{
    const portraits=path.join(tmp,'portraits');await fs.mkdir(portraits);
    await fs.writeFile(path.join(portraits,'5899.jpg'),jpeg);
    const other:Senator={...senator,senatorId:5917,name:'Fernando Dueire',totalCents:10000,months:[{month:1,exercise:'full',uf:'PE',party:'MDB',codigoMandato:'526',participation:'1º Suplente'}],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0}};
    const unnamed:Senator={...other,senatorId:9999,name:null};
    const seen:{id:string|number;format:string;hasPortrait:boolean}[]=[];
    const fake:Renderer={
      async render(job){
        seen.push({id:job.fact.deputyId,format:job.format,hasPortrait:job.portrait!==null});
        const {width,height}=FORMATS[job.format];
        return png(width,height);
      },
      async close(){},
    };
    const run=(list:Senator[])=>generateSenatorShareImages({outDir:path.join(tmp,'out'),senators:list,portraitsDir:portraits,pageDir:PAGE,cacheDir:path.join(tmp,'cache'),renderer:fake});

    const a=await run([senator,other,unnamed]);
    assert.equal(a.rendered,4);assert.equal(a.reused,0);
    assert.equal(seen.filter(s=>s.id===5899).every(s=>s.hasPortrait),true);
    assert.equal(seen.filter(s=>s.id===5917).every(s=>!s.hasPortrait),true);
    assert.equal(seen.some(s=>s.id===9999),false);

    const index=JSON.parse(await fs.readFile(path.join(tmp,'out','senadores','share','index.json'),'utf8')) as Record<string,string>;
    assert.deepEqual(Object.keys(index),['5899','5917']);
    for(const id of ['5899','5917']){
      assert.deepEqual(jpegSize(await fs.readFile(path.join(tmp,'out','senadores','share',`${index[id]}.jpg`))),{width:1200,height:630});
      assert.deepEqual(jpegSize(await fs.readFile(path.join(tmp,'out','senadores','share',`${index[id]}-square.jpg`))),{width:1080,height:1080});
    }

    seen.length=0;
    const b=await run([senator,other,unnamed]);
    assert.deepEqual(seen,[]);assert.equal(b.reused,4);

    const c=await run([senator,{...other,totalCents:20000},unnamed]);
    assert.equal(c.rendered,2);assert.equal(c.reused,2);
    assert.equal((await fs.readdir(path.join(tmp,'cache'))).length,4);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('buildSite keeps deputy and senator share caches separate and never reads a deputy portrait for a senator',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'share-both-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  const validJpeg=Buffer.from([0xff,0xd8,0xff,0xc0,0x00,0x0b,0x08,0x01,0x90,0x01,0x2c,0x01,0x01,0x11,0x00,0xff,0xd9]);
  await fs.writeFile(path.join(portraits,'1.jpg'),validJpeg);
  await fs.writeFile(path.join(portraits,'sen-5899.jpg'),validJpeg);
  try{
    const rec:Expense={id:'r1-0',personId:1,year:2025,month:1,category:'TEST',supplier:'EMPRESA TESTE LTDA',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents:100,documentCents:100,disallowedCents:0,source:{url:'https://dadosabertos.camara.leg.br/api/v2/x',sha256:'s',row:0,fetchedAt:'2025-03-01T00:00:00Z'}};
    const depBody={metric:'test.metric',scope:{year:2025,months:[1],ids:[1],legislature:57},people:[{id:1,name:'Ana Souza',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/1',profileFetchedAt:'2025-03-01T00:00:00Z',uf:'SP',party:'PL'}],records:[rec],collectedAt:'2025-03-01T00:00:00Z',publishedAt:'2025-03-01T00:00:00Z',pages:[],validation:{stablePasses:2,recordCount:1,totalCents:100,independentTotalCents:'100',duplicatePolicy:'x',limitations:[]}};
    const dep:Snapshot={...depBody,id:snapshotId(depBody)};
    await publishDomain(db,'despesas',dep);
    await recordDomainAudit(db,dep.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const senRows:SenatorYearRecord[]=[
      {
        senatorId:1,year:2025,name:'Senador Mesmo Id',totalCents:50000,unassignedCents:0,records:1,ceiling:[],
        byType:{Passagens:50000},byMonth:{'1':{Passagens:50000}},suppliers:{'EMPRESA LTDA':50000},
        months:[{month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'500',participation:'Titular'}],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:375000,unassignedCents:0,records:1,ceiling:[],
        byType:{'Aluguel de imóveis':375000},byMonth:{'1':{'Aluguel de imóveis':375000}},suppliers:{'Fornecedor pessoa física':375000},
        months:[{month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'}],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
    ];
    const senBody={schema:'clareia.senators-version.v1' as const,metric:'senado.ceaps.v1' as const,scope:{years:[2025],senators:2,records:2},rows:senRows};
    const senVer:SenatorsVersion={...senBody,id:hash(canonical(senBody)),sources:[{year:2025,parsedSha256:hash('p'),evidenceSha256:hash('e'),checkedAt:'2026-11-26T12:00:00.000Z'}],collectedAt:'2026-11-26T12:00:00.000Z',publishedAt:'2026-11-26T13:00:00.000Z'};
    await storeSenatorsVersion(db,senVer);
    await recordDomainAudit(db,senVer.id,'passed',{checkedAt:'2026-11-26T12:00:00.000Z'});

    const jobs:{id:string|number;source:string|undefined;hasPortrait:boolean}[]=[];
    const renderer:Renderer={
      async render(job){
        jobs.push({id:job.fact.deputyId,source:job.fact.source,hasPortrait:job.portrait!==null});
        const {width,height}=FORMATS[job.format];
        return png(width,height);
      },
      async close(){},
    };
    const dist=path.join(dir,'dist');
    const plan={defaultYear:2025,years:[{year:2025,publicationId:dep.id,ceiling:null}],senators:{publicationId:senVer.id}};
    await buildSite(db,dist,portraits,{siteUrl:'https://example.test',shareImages:true,approvedNames:[]},plan,renderer);

    assert.equal(jobs.length,6+1*2,'3 people and the one state with deputies, in both formats; empty states keep the icon');
    assert.deepEqual(jobs.filter(j=>j.source===undefined&&j.id===1).map(j=>j.hasPortrait),[true,true],'deputy 1 uses its portrait');
    assert.deepEqual(jobs.filter(j=>j.source===SENATOR_SOURCE&&j.id===1).map(j=>j.hasPortrait),[false,false],'senator 1 never reads deputy 1 portrait');
    assert.deepEqual(jobs.filter(j=>j.source===SENATOR_SOURCE&&j.id===5899).map(j=>j.hasPortrait),[true,true],'senator 5899 uses its senator portrait');

    assert.equal((await fs.readdir(dist+'.share-cache')).length,2,'deputy cache keeps its 2 JPEGs');
    assert.equal((await fs.readdir(dist+'.share-cache-senadores')).length,4,'senator cache keeps its 4 JPEGs');
    assert.equal((await fs.readdir(dist+'.share-cache-estados')).length,1*2);
    assert.equal(jobs.filter(j=>j.source===SOURCE&&!j.hasPortrait).length,1*2);
    const state=await fs.readFile(path.join(dist,'estado','SP.html'),'utf8');
    assert.match(state,/<meta property="og:image" content="https:\/\/example\.test\/estado\/share\/SP-[a-f0-9]{12}\.jpg">/);
    await checkShareImages(dist);

    jobs.length=0;
    await buildSite(db,dist,portraits,{siteUrl:'https://example.test',shareImages:true,approvedNames:[]},plan,renderer);
    assert.deepEqual(jobs,[],'second build reuses all caches');
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});
