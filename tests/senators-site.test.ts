import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {openDB} from '../src/store.ts';
import {publishDomain,recordDomainAudit} from '../src/publications.ts';
import {buildSite} from '../src/build-site.ts';
import {canonical,hash,snapshotId} from '../src/model.ts';
import type {Expense,Snapshot} from '../src/model.ts';
import {scanCpfs} from '../src/cpf-scan.ts';
import * as ClareiaView from '../src/view.ts';
import {senatorExercisedMonths,senatorMonthlyCents} from '../src/view.ts';
import {deputyPath,loadStaticPages,renderSenator,resolveOptions,senatorDescription,senatorParty,senatorPartyNote,senatorPath,sitemapXml,writePrerendered,writeStaticPages} from '../src/prerender.ts';
import type {Deputy,Senator} from '../src/prerender.ts';
import {storeSenatorsVersion} from '../src/senado-publication.ts';
import type {SenatorYearRecord,SenatorsVersion} from '../src/senado-publication.ts';

const SITE='https://example.test';
const shell=await fs.readFile(path.join(import.meta.dirname,'..','real','index.html'),'utf8');
const meta=(html:string,key:string)=>new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)?.[1];

test('senator monthly spend divides totalCents by full and partial months, returning null with zero exercised months',()=>{
  const months=[
    {exercise:'full'},
    {exercise:'partial'},
    {exercise:'outside'},
    {exercise:'unknown'},
    {exercise:'conflict'},
  ];
  assert.equal(senatorExercisedMonths(months),2);
  assert.equal(senatorMonthlyCents({totalCents:100000,months}),50000);
  assert.equal(senatorMonthlyCents({totalCents:0,months:[{exercise:'partial'}]}),0);
  assert.equal(senatorMonthlyCents({totalCents:-300,months:[{exercise:'full'},{exercise:'full'},{exercise:'partial'}]}),-100);
  assert.equal(senatorExercisedMonths([]),0);
  assert.equal(senatorMonthlyCents({totalCents:50000,months:[]}),null);
  assert.equal(senatorMonthlyCents({totalCents:50000,months:[{exercise:'outside'},{exercise:'unknown'},{exercise:'conflict'}]}),null);
});

test('senatorPath uses the same slug rule as deputyPath',()=>{
  for(const [id,name,expected] of [
    [5899,'Vanderlan Cardoso','/senador/5899-vanderlan-cardoso'],
    [204,'Zé Trovão','/senador/204-ze-trovao'],
    [77,'José D\'Ávila Filho','/senador/77-jose-d-avila-filho'],
    [12,'  Ângela --  Çedilha!! ','/senador/12-angela-cedilha'],
  ] as const){
    assert.equal(senatorPath(id,name),expected);
    assert.equal(senatorPath(id,name).replace('/senador/','/deputado/'),deputyPath(id,name));
  }
});

test('renderSenator produces title, description, canonical, noscript and no CPF, and refuses name: null',()=>{
  const senator:Senator={
    senatorId:5899,
    year:2025,
    name:'Vanderlan Cardoso',
    totalCents:913383,
    records:2,
    months:[
      {month:1,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'},
      {month:2,exercise:'partial',uf:'GO',codigoMandato:'538',participation:'1º Suplente'},
    ],
    review:{'empty-type':1,'kept-company':0,withheld:0,'possible-duplicate':0},
    collectedAt:'2026-11-26T12:00:00Z',
  };
  const html=renderSenator(shell,senator,SITE);
  assert.ok(html.includes('<title>Vanderlan Cardoso (GO): gastos no Senado | Clareia</title>'));
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/senador/5899-vanderlan-cardoso">`));
  assert.equal(meta(html,'og:url'),`${SITE}/senador/5899-vanderlan-cardoso`);
  assert.equal(meta(html,'og:type'),'profile');
  assert.equal(meta(html,'description'),meta(html,'og:description'));
  assert.ok(senatorDescription(senator).includes('Senador(a) · GO.'));
  assert.ok(senatorDescription(senator).includes('1 lançamento sem tipo de despesa fica fora dos totais.'));
  assert.ok(html.includes('<main id="main" class="boot-content"><h1>Vanderlan Cardoso</h1>'));
  assert.ok(html.includes('<noscript>Ative o JavaScript para explorar os dados.</noscript>'));
  assert.equal(scanCpfs(html,new Set()),0);

  const escaped=renderSenator(shell,{...senator,name:'A $& <script>"\'B'},SITE);
  assert.ok(!escaped.includes('<script>'));
  assert.ok(escaped.includes('<title>A $&amp; &lt;script&gt;&quot;&#39;B (GO): gastos no Senado | Clareia</title>'));

  assert.throws(()=>renderSenator(shell,{...senator,name:null},SITE),/sem nome/);
});

test('sitemapXml lists named senators sorted by id, skips name: null, and keeps deputy entries unchanged',()=>{
  const deputy:Deputy={id:100,name:'Maria da Silva',uf:'SP',ufNote:null,party:'PL',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,sourceUrl:'https://www.camara.leg.br/deputados/100',exercisedMonths:12,noExercise:false,comparable:true,heldMonths:[],exerciseReviewMonths:[],cents:1000,hasCells:true,projects:1};
  const senators:Senator[]=[
    {senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:1000,records:1,months:[],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0}},
    {senatorId:475,year:2025,name:'Átila Lins',totalCents:500,records:1,months:[],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0}},
    {senatorId:999,year:2025,name:null,totalCents:200,records:1,months:[],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0}},
  ];
  const without=sitemapXml(SITE,[deputy]);
  const withSenators=sitemapXml(SITE,[deputy],senators);
  assert.equal(withSenators.match(/<loc>/g)?.length,(without.match(/<loc>/g)?.length??0)+2);
  assert.ok(withSenators.includes(`<loc>${SITE}/deputado/100-maria-da-silva</loc>`));
  assert.ok(withSenators.includes(`<loc>${SITE}/senador/475-atila-lins</loc>`));
  assert.ok(withSenators.includes(`<loc>${SITE}/senador/5899-vanderlan-cardoso</loc>`));
  assert.ok(!withSenators.includes('/senador/999'));
  assert.ok(withSenators.indexOf('/senador/475-')<withSenators.indexOf('/senador/5899-'));
});

test('real/pages.js has the Senado methodology section and prerendered metodologia.html carries the Senado noscript sentence',async()=>{
  const pages=await loadStaticPages();
  const senado=pages.pages.metodologia.senado;
  assert.ok(senado.includes('<h3>Senado</h3>'));
  assert.match(senado,/Senado Federal \(CEAPS\)/);
  assert.match(senado,/sem tipo de despesa.*fora dos totais/i);
  assert.match(senado,/2026.*parcial: o mês em curso.*ainda recebem lançamentos/i);
  assert.ok(!senado.includes('Não exibimos porcentagem do teto para senadores.'));
  assert.ok(senado.includes('O % do teto dos senadores é calculado por assento: titular e suplentes somam os gastos contra um único teto mensal da UF, e só entram os meses com teto conhecido (de março de 2023 a dezembro de 2025). Os meses de fevereiro de 2024 a fevereiro de 2025 usam teto calculado pela Clareia a partir do ATC 2/2023. Janeiro e fevereiro de 2023 e todo o ano de 2026 ficam sem %.'));
  assert.doesNotMatch(senado,/reembols/i);

  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-metodologia-senado-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    await writeStaticPages(dir,resolveOptions({siteUrl:SITE}));
    const html=await fs.readFile(path.join(dir,'metodologia.html'),'utf8');
    const content=/<main id="main" class="boot-content">[\s\S]*?<\/main>/.exec(html)?.[0]??'';
    assert.match(content,/Senado Federal \(CEAPS\)/);
  }finally{
    await fs.rm(dir,{recursive:true,force:true});
  }
});

function deputyRecord(cents:number,personId:number,index:number):Expense{
  return {id:`r${personId}-${index}`,personId,year:2025,month:1,category:'TEST',supplier:'EMPRESA TESTE LTDA',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents,documentCents:cents,disallowedCents:0,source:{url:'https://dadosabertos.camara.leg.br/api/v2/x',sha256:'s',row:index,fetchedAt:'2025-03-01T00:00:00Z'}};
}
function deputyVersion():Snapshot{
  const records=[deputyRecord(100,1,0)];
  const body={metric:'test.metric',scope:{year:2025,months:[1],ids:[1],legislature:57},people:[{id:1,name:'Ana Souza',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/1',profileFetchedAt:'2025-03-01T00:00:00Z',uf:'SP',party:'PL'}],records,collectedAt:'2025-03-01T00:00:00Z',publishedAt:'2025-03-01T00:00:00Z',pages:[],validation:{stablePasses:2,recordCount:1,totalCents:100,independentTotalCents:'100',duplicatePolicy:'x',limitations:[]}};
  return {...body,id:snapshotId(body)};
}
function makeSenatorsVersion(rows:SenatorYearRecord[]):SenatorsVersion{
  const years=[...new Set(rows.map(r=>r.year))].sort((a,b)=>a-b);
  const scope={years,senators:new Set(rows.map(r=>r.senatorId)).size,records:rows.reduce((s,r)=>s+r.records,0)};
  const body={schema:'clareia.senators-version.v1' as const,metric:'senado.ceaps.v1' as const,scope,rows};
  return {
    ...body,
    id:hash(canonical(body)),
    sources:years.map(year=>({year,parsedSha256:hash(`p-${year}`),evidenceSha256:hash(`e-${year}`),checkedAt:'2026-11-26T12:00:00.000Z'})),
    collectedAt:'2026-11-26T12:00:00.000Z',
    publishedAt:'2026-11-26T13:00:00.000Z',
  };
}

test('buildSite writes senadores/, manifest.senators, senator pages and sitemap entries only when plan.senators is set',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-build-senators-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  try{
    const dep=deputyVersion();
    await publishDomain(db,'despesas',dep);
    await recordDomainAudit(db,dep.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const senRows:SenatorYearRecord[]=[
      {
        senatorId:5899,year:2024,name:'Vanderlan Cardoso',totalCents:250000,unassignedCents:0,records:2,
        byType:{'Passagens':250000},
        byMonth:{'3':{'Passagens':250000}},
        suppliers:{'COMPANHIA AEREA LTDA':250000},
        months:[{month:3,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'}],
        ceiling:[{codigoMandato:'538',uf:'GO',senatorIds:[5899],spentCents:250000,ceilingCents:2364638,monthsWithCeiling:1,computedMonths:1,note:'teto calculado pela Clareia a partir do ATC 2/2023'}],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:375000,unassignedCents:0,records:1,
        byType:{'Aluguel de imóveis':375000},
        byMonth:{'1':{'Aluguel de imóveis':375000}},
        suppliers:{'Fornecedor pessoa física':375000},
        months:[{month:1,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'}],
        ceiling:[{codigoMandato:'538',uf:'GO',senatorIds:[5899],spentCents:375000,ceilingCents:2364638,monthsWithCeiling:1,computedMonths:1,note:'teto calculado pela Clareia a partir do ATC 2/2023'}],
        review:{'empty-type':2,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:9999,year:2025,name:null,totalCents:10000,unassignedCents:10000,records:1,
        byType:{'Passagens':10000},
        byMonth:{'1':{'Passagens':10000}},
        suppliers:{'EMPRESA AEREA LTDA':10000},
        months:[{month:1,exercise:'outside',uf:null,codigoMandato:null,participation:null}],
        ceiling:[],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      // The Senado lists the whole year of the mandate while the expenses stop in the month collected.
      {
        senatorId:9999,year:2026,name:null,totalCents:10000,unassignedCents:10000,records:1,
        byType:{'Passagens':10000},
        byMonth:{'11':{'Passagens':10000}},
        suppliers:{'EMPRESA AEREA LTDA':10000},
        months:[11,12].map(month=>({month,exercise:'full' as const,uf:'GO',codigoMandato:'539',participation:'Titular'})),
        ceiling:[],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
    ];
    const senVer=makeSenatorsVersion(senRows);
    await storeSenatorsVersion(db,senVer);
    await recordDomainAudit(db,senVer.id,'passed',{checkedAt:'2026-11-26T12:00:00.000Z'});

    const distWithout=path.join(dir,'without');
    const without=await buildSite(db,distWithout,portraits,{siteUrl:SITE,sitemap:true,approvedNames:[]},{defaultYear:2025,years:[{year:2025,publicationId:dep.id,ceiling:null}]});
    const manifestWithout=JSON.parse(await fs.readFile(path.join(distWithout,'manifest.json'),'utf8')) as Record<string,unknown>;
    assert.equal('senators' in manifestWithout,false);
    await assert.rejects(fs.access(path.join(distWithout,'senadores')));
    await assert.rejects(fs.access(path.join(distWithout,'senador')));

    const distWith=path.join(dir,'with');
    const withSen=await buildSite(db,distWith,portraits,{siteUrl:SITE,sitemap:true,approvedNames:[]},{defaultYear:2025,years:[{year:2025,publicationId:dep.id,ceiling:null}],senators:{publicationId:senVer.id}});
    const manifestWith=JSON.parse(await fs.readFile(path.join(distWith,'manifest.json'),'utf8')) as Record<string,unknown>;
    assert.equal(manifestWith.senators,true);
    // 4 files in senadores/ (index.json + 2024.json + 2025.json + 2026.json) + 1 named senator page (name: null gets none)
    assert.equal(withSen.files,without.files+5);
    const llms=await fs.readFile(path.join(distWith,'llms.txt'),'utf8');
    assert.match(llms,/Despesas de senadores: Dados até novembro de 2026/);
    assert.doesNotMatch(llms,/dezembro de 2026/);

    await fs.access(path.join(distWith,'senadores','index.json'));
    await fs.access(path.join(distWith,'senadores','2024.json'));
    await fs.access(path.join(distWith,'senadores','2025.json'));
    const senatorHtml=await fs.readFile(path.join(distWith,'senador','5899-vanderlan-cardoso.html'),'utf8');
    assert.ok(senatorHtml.includes('<title>Vanderlan Cardoso (GO): gastos no Senado | Clareia</title>'));
    assert.ok(senatorHtml.includes(`<link rel="canonical" href="${SITE}/senador/5899-vanderlan-cardoso">`));
    assert.equal(senatorHtml.match(/rel="canonical"/g)?.length,1);
    assert.ok(senatorHtml.includes('<h2>Despesas por ano</h2><ul><li>2025: R$\u00a03.750,00 (1 registro)</li><li>2024: R$\u00a02.500,00 (2 registros)</li></ul>'));
    assert.ok(senatorHtml.includes('<h2>Principais tipos de despesa</h2><ul><li>Aluguel de imóveis: R$\u00a03.750,00</li></ul>'));
    assert.ok(senatorHtml.includes('<h2>Principais fornecedores</h2><ul><li>Fornecedor pessoa física: R$\u00a03.750,00</li></ul>'));
    assert.ok(senatorHtml.includes('<caption>Despesas mensais em 2025</caption>'));
    assert.ok(senatorHtml.includes('<tr><th scope="row">Janeiro</th><td>R$\u00a03.750,00</td></tr>'));
    assert.ok(senatorHtml.includes('2 lançamentos sem tipo de despesa ficam fora dos totais.'));
    assert.equal(scanCpfs(senatorHtml,new Set()),0);
    assert.deepEqual(await fs.readdir(path.join(distWith,'senador')),['5899-vanderlan-cardoso.html']);

    const sitemap=await fs.readFile(path.join(distWith,'sitemap.xml'),'utf8');
    assert.ok(sitemap.includes(`<loc>${SITE}/deputado/1-ana-souza</loc>`));
    assert.ok(sitemap.includes(`<loc>${SITE}/senador/5899-vanderlan-cardoso</loc>`));
    assert.ok(!sitemap.includes('/senador/9999'));
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});

const DATA_JS=await fs.readFile(path.join(import.meta.dirname,'..','real','data.js'),'utf8');
const APP_JS=await fs.readFile(path.join(import.meta.dirname,'..','real','app.js'),'utf8');
const PAGES_JS=await fs.readFile(path.join(import.meta.dirname,'..','real','pages.js'),'utf8');
const PORTAL_JS=await fs.readFile(path.join(import.meta.dirname,'..','real','portal.js'),'utf8');
const flush=async()=>{for(let i=0;i<6;i++)await new Promise<void>(r=>setImmediate(r));};

async function bootDataJs(manifestSenators:unknown):Promise<boolean>{
  const responses:Record<string,unknown>={
    '/manifest.json':{
      base:'data/pub1',
      defaultYear:2025,
      years:[{year:2025,months:[1],partial:true}],
      ...(manifestSenators===undefined?{}:{senators:manifestSenators}),
    },
    '/data/pub1/index.json':{
      scope:{year:2025,months:[1],ids:[1]},
      validation:{heldMonths:{}},
      people:[{id:1,name:'Ana Souza',photo:null,sourceUrl:'',uf:'SP',profileFetchedAt:'2025-03-01T00:00:00Z'}],
      collectedAt:'2025-03-01T00:00:00Z',
      snapshotId:'snap1234567890',
    },
    '/data/pub1/summary.json':{
      publicationId:'pub1',
      minMonths:1,
      ceiling:null,
      coverageId:null,
      billsId:null,
      votesId:null,
      categories:['TEST'],
      people:[{
        id:1,
        cents:100,
        categories:[{category:'TEST',cents:100,records:1}],
        party:'PL',
        partyBefore:null,
        partyNote:null,
        partyInReview:false,
        lastConfirmedParty:null,
        exercisedMonths:1,
        noExercise:false,
        heldMonths:[],
        exerciseReviewMonths:[],
        comparable:true,
        months:[{month:1,cents:100,records:1,held:false,exercise:'full',ufStatus:'single',uf:'SP'}],
        bills:null,
      }],
    },
  };
  let done!:()=>void;
  const finished=new Promise<void>(r=>{done=r;});
  const win:Record<string,unknown>={};
  win.window=win;
  const sandbox:Record<string,unknown>={
    window:win,
    ClareiaView,
    URLSearchParams,
    location:{search:'',pathname:'/',hash:''},
    setTimeout,
    fetch:async(url:string)=>Object.hasOwn(responses,url)?{ok:true,json:async()=>responses[url]}:{ok:false,status:404,json:async()=>({})},
    document:{
      getElementById:(id:string)=>id==='main'?{append(){}}:{innerHTML:''},
      createElement:()=>({className:'',innerHTML:'',src:'',onload:null as (()=>void)|null,onerror:null as (()=>void)|null,setAttribute(){},remove(){}}),
      body:{
        prepend(){},
        appendChild(el:{src?:string;onload?:(()=>void)|null}){
          queueMicrotask(()=>{el.onload?.();if(el.src==='/portal.js')done();});
        },
      },
    },
  };
  vm.runInNewContext(DATA_JS,sandbox);
  await finished;
  const data=win.ClareiaData as {senators:boolean}|undefined;
  assert.ok(data,'ClareiaData initialized');
  return data.senators;
}

type AppFetch=(url:string)=>Promise<{ok:boolean;status?:number;json:()=>Promise<unknown>}>;
function bootAppJs(opts:{
  senators?:boolean;
  deputyPhoto?:string|null;
  deputyOverrides?:Record<string,unknown>[];
  pathname?:string;
  search?:string;
  years?:number[];
  withoutData?:number[];
  title?:string;
  portal?:boolean;
  suppliersLoaded?:()=>boolean;
  loadSuppliers?:()=>Promise<void>;
  fetchImpl?:AppFetch;
}={}){
  const origin='https://clareia.test';
  const replacements:string[]=[];
  const loc={origin,pathname:opts.pathname??'/',search:opts.search??'',href:'',assign(input:URL){setUrl(input);},replace(input:string){replacements.push(input);setUrl(input);}};
  const setUrl=(input:string|URL)=>{const u=new URL(String(input),origin);loc.pathname=u.pathname;loc.search=u.search;loc.href=u.href;};
  setUrl((opts.pathname??'/')+(opts.search??''));
  const years=(opts.years??[2025,2024]).map(year=>({year,months:[1],partial:year===2025}));
  const year=String(ClareiaView.yearFolder({base:'data/pub1',defaultYear:2025,years},new URLSearchParams(loc.search).get('ano')).year);
  const historyStack:{state:unknown;href:string}[]=[{state:null,href:loc.href}];
  let historyIdx=0;
  const winListeners=new Map<string,{fn:(ev?:unknown)=>void;once?:boolean}[]>();
  const docListeners=new Map<string,((ev:unknown)=>void)[]>();
  const fireWin=(type:string)=>{
    const list=winListeners.get(type)??[];
    winListeners.set(type,list.filter(x=>!x.once));
    for(const item of list)item.fn();
  };
  const history={
    get state(){return historyStack[historyIdx]?.state??null;},
    replaceState(st:unknown,_t:string,url?:string|URL|null){if(url!=null)setUrl(url);historyStack[historyIdx]={state:st,href:loc.href};},
    pushState(st:unknown,_t:string,url?:string|URL|null){if(url!=null)setUrl(url);historyStack.length=historyIdx+1;historyStack.push({state:st,href:loc.href});historyIdx=historyStack.length-1;},
    go(delta:number){historyIdx=Math.max(0,Math.min(historyStack.length-1,historyIdx+delta));setUrl(historyStack[historyIdx].href);queueMicrotask(()=>fireWin('popstate'));},
    back(){history.go(-1);},
  };
  const dialogListeners=new Map<string,(()=>void)[]>();
  const dialog={
    open:false,
    scrollTop:0,
    classList:{remove(){},add(){},toggle(){}},
    showModal(){this.open=true;},
    close(){if(!this.open)return;this.open=false;for(const fn of dialogListeners.get('close')??[])fn();},
    contains(){return false;},
    addEventListener(type:string,fn:()=>void){const list=dialogListeners.get(type)??[];list.push(fn);dialogListeners.set(type,list);},
  };
  const makeBox=()=>({
    id:'',className:'',innerHTML:'',textContent:'',hidden:false,value:'',
    attrs:{} as Record<string,string>,
    classList:{remove(){},toggle(){}},
    dataset:{} as Record<string,string>,
    setAttribute(k:string,v:string){this.attrs[k]=String(v);},
    focus(_opts?:unknown){},
    scrollIntoView(){},
    insertAdjacentHTML(_position:string,html:string){this.innerHTML+=html;},
    before(){},
    getBoundingClientRect(){return {left:0,top:0,width:100,height:40};},
  });
  type MockBox=ReturnType<typeof makeBox>;
  const bodyEl=makeBox();
  let activeEl:MockBox|null=bodyEl;
  let houseButtons:Record<string,MockBox>={};
  const makeHouseButton=(house:'camara'|'senado'):MockBox=>{
    const b=makeBox();
    b.dataset={house};
    b.focus=()=>{activeEl=b;};
    return b;
  };
  const rebuildHouseButtons=(html:string)=>{
    if(activeEl&&Object.values(houseButtons).includes(activeEl))activeEl=bodyEl;
    houseButtons={};
    if(html.includes('data-house="camara"'))houseButtons.camara=makeHouseButton('camara');
    if(html.includes('data-house="senado"'))houseButtons.senado=makeHouseButton('senado');
  };
  let ceilingSectionHtml='';
  let ceilingRows:(MockBox&{querySelector:(sel:string)=>MockBox|null})[]=[];
  let ceilingMoreBtn:MockBox|null=null;
  const parseCeilingSection=(html:string)=>{
    const m=/<section class="senator-ceiling-section" id="senator-ceiling">[\s\S]*?<\/section>/.exec(html);
    ceilingSectionHtml=m?m[0]:'';
    ceilingRows=[];
    ceilingMoreBtn=null;
    if(!ceilingSectionHtml)return;
    const rowRe=/<li class="senator-ceiling-row"([^>]*)>([\s\S]*?)<\/li>/g;
    let rm:RegExpExecArray|null;
    while((rm=rowRe.exec(ceilingSectionHtml))!==null){
      const attrs=rm[1],inner=rm[2];
      const row=makeBox() as MockBox&{querySelector:(sel:string)=>MockBox|null};
      const mand=/data-mandato="([^"]*)"/.exec(attrs);
      if(mand)row.dataset={mandato:mand[1]};
      const tab=/tabindex="([^"]*)"/.exec(attrs);
      if(tab)row.attrs.tabindex=tab[1];
      row.focus=()=>{if('tabindex' in row.attrs)activeEl=row;};
      const linkMatch=/<a\b[^>]*data-senator-id="([^"]*)"[^>]*>/.exec(inner);
      let linkEl:MockBox|null=null;
      if(linkMatch){
        linkEl=makeBox();
        linkEl.dataset={senatorId:linkMatch[1]};
        linkEl.focus=()=>{activeEl=linkEl;};
      }
      row.querySelector=(sel:string)=>sel==='a'?linkEl:null;
      ceilingRows.push(row);
    }
    if(ceilingSectionHtml.includes('data-action="senator-ceiling-more"')){
      ceilingMoreBtn=makeBox();
      ceilingMoreBtn.dataset={action:'senator-ceiling-more'};
      ceilingMoreBtn.focus=()=>{activeEl=ceilingMoreBtn;};
    }
  };
  const withHouseHtml=(box:MockBox,parseCeiling=false)=>{
    let html='';
    Object.defineProperty(box,'innerHTML',{
      get(){return html;},
      set(v:string){html=v;rebuildHouseButtons(v);if(parseCeiling)parseCeilingSection(v);},
      enumerable:true,
      configurable:true,
    });
    return box;
  };
  const elements:Record<string,MockBox>={
    '#app':withHouseHtml(makeBox()),'#universo':makeBox(),'#answer-slot':makeBox(),'#rank-slot':withHouseHtml(makeBox(),true),
    '#editorial-feature':makeBox(),'#hero-portrait':makeBox(),'#query':makeBox(),'#suggestions':makeBox(),
    '.search-wrap':makeBox(),'.editorial-search-examples':makeBox(),'.header-search':makeBox(),
    '#detail-title':makeBox(),'#detail-body':makeBox(),'#detail .close-button':makeBox(),'#toast':makeBox(),'.footer':makeBox(),
  };
  let scopeChip:ReturnType<typeof makeBox>|null=null;
  const basePeople=[
    {id:'1',officialId:1,name:'Ana Souza',photo:opts.deputyPhoto??null,sourceUrl:'',social:[],uf:'SP',ufNote:null,party:'PL',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,profileFetchedAt:'2025-03-01T00:00:00Z',months:1,exercisedMonths:1,noExercise:false,heldMonths:[],exerciseReviewMonths:[],comparable:true,fullExercise:true,use:{status:'unconfirmed',counted:[],excluded:[],outside:[],missing:[1]},projects:null,approved:null,votes:null,cells:[{month:0,category:'TEST',supplier:'EMPRESA LTDA',amount:50000,count:1}],total:50000},
    {id:'2',officialId:2,name:'Bruno Lima',photo:null,sourceUrl:'',social:[],uf:'RJ',ufNote:null,party:'PT',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,profileFetchedAt:'2025-03-01T00:00:00Z',months:1,exercisedMonths:1,noExercise:false,heldMonths:[],exerciseReviewMonths:[],comparable:true,fullExercise:true,use:{status:'unconfirmed',counted:[],excluded:[],outside:[],missing:[1]},projects:null,approved:null,votes:null,cells:[{month:0,category:'TEST',supplier:'EMPRESA LTDA',amount:20000,count:1}],total:20000},
  ];
  const people=basePeople.map((p,i)=>({...p,...(opts.deputyOverrides?.[i]??{})}));
  const clareiaData={
    minMonths:1,ceiling:null,coverageApproved:false,billsApproved:false,votesApproved:false,billsYears:[],votesYears:[],
    label:(c:string)=>c,dataset:()=>people,categories:['TEST'],
    monthNames:['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'],
    index:{snapshotId:'snap1234567890',collectedAt:'2025-03-01T00:00:00Z',publishedAt:'2025-03-01T00:00:00Z',scope:{year:2025,months:[1],ids:[1,2]},withoutData:opts.withoutData,validation:{sourceKind:'annual',limitations:[]}},
    base:'/data/pub1',sharedBase:'/data/pub1',year,defaultYear:'2025',years,
    partial:true,partialLabel:'parcial · jan 2025',provisional:[],provisionalNote:'',ceilingPending:false,shareImages:false,
    senators:opts.senators??true,yearBase:(y:string)=>y==='2025'?'/data/pub1':`/data/pub1/${y}`,coverage:[0],
    suppliersLoaded:opts.suppliersLoaded??(()=>true),
    loadSuppliers:opts.loadSuppliers??(()=>Promise.resolve()),
  };
  const win:Record<string,unknown>={
    ClareiaData:clareiaData,
    addEventListener(type:string,fn:(ev?:unknown)=>void,options?:{once?:boolean}){const list=winListeners.get(type)??[];list.push({fn,once:options?.once});winListeners.set(type,list);},
  };
  win.window=win;
  const downloads:{href:string;download:string}[]=[];
  const doc={
    title:opts.title??'Clareia: o poder, em números',
    body:bodyEl,
    get activeElement(){return activeEl;},
    set activeElement(v:MockBox|null){activeEl=v;},
    createElement(tag?:string){
      const box=makeBox();
      if(tag==='div')scopeChip=box;
      if(tag==='a'){
        const a:MockBox&{href:string;download:string;click:()=>void}=Object.assign(box,{href:'',download:'',click(){downloads.push({href:a.href,download:a.download});}});
        return a;
      }
      return box;
    },
    querySelector(sel:string){
      if(sel==='#detail')return dialog;
      if(sel==='#scope-chip')return scopeChip;
      if(sel==='#detail [data-senator-run]'){
        const m=/data-senator-run="(\d+)"/.exec(elements['#detail-body'].innerHTML);
        return m?{dataset:{senatorRun:m[1]}}:null;
      }
      const houseMatch=/^\[data-house="(camara|senado)"\]$/.exec(sel);
      if(houseMatch)return houseButtons[houseMatch[1]]??null;
      if(sel==='#senator-ceiling'){
        if(!ceilingSectionHtml)return null;
        return {
          get outerHTML(){return ceilingSectionHtml;},
          set outerHTML(v:string){activeEl=bodyEl;parseCeilingSection(v);},
        };
      }
      if(sel==='[data-action=senator-ceiling-more]')return ceilingMoreBtn;
      return elements[sel]??null;
    },
    querySelectorAll(sel:string){
      if(sel==='#senator-ceiling .senator-ceiling-row')return ceilingRows;
      return [];
    },
    addEventListener(type:string,fn:(ev:unknown)=>void){const list=docListeners.get(type)??[];list.push(fn);docListeners.set(type,list);},
    dispatchEvent(event:{type:string}){for(const fn of docListeners.get(event.type)??[])fn(event);},
  };
  class CustomEvent{type:string;constructor(type:string){this.type=type;}}
  const unrefTimeout=(fn:()=>void,ms?:number)=>{
    if(ms===0){queueMicrotask(fn);return;}
    const t=setTimeout(fn,ms);t.unref?.();return t;
  };
  const sandbox:Record<string,unknown>={
    window:win,document:doc,location:loc,history,ClareiaView,URL,URLSearchParams,CustomEvent,
    matchMedia:()=>({matches:true,addEventListener(){}}),setTimeout:unrefTimeout,clearTimeout,
    requestAnimationFrame:(fn:()=>void)=>setImmediate(fn),
    fetch:opts.fetchImpl??(async()=>({ok:false,status:404,json:async()=>({})})),
  };
  vm.runInNewContext(PAGES_JS,sandbox);
  vm.runInNewContext(APP_JS,sandbox);
  if(opts.portal)vm.runInNewContext(PORTAL_JS,{...sandbox,ResizeObserver:class{},addEventListener:win.addEventListener});
  const clickHouse=(house:'camara'|'senado')=>{
    const target={tagName:'BUTTON',dataset:{house},closest(sel:string){return sel.includes('[data-house]')?target:null;}};
    for(const fn of docListeners.get('click')??[])fn({target,preventDefault(){}});
  };
  const fireDoc=(type:string,ev:unknown)=>{for(const fn of docListeners.get(type)??[])fn(ev);};
  const clickAction=(action:string,id?:string)=>{
    const target={tagName:'BUTTON',dataset:{action,id},closest(sel:string){return sel.includes('[data-action]')?target:null;}};
    for(const fn of docListeners.get('click')??[])fn({target,preventDefault(){}});
  };
  return {
    clareia:win.Clareia as {
      state:{house:string;query:string;tab:string;featured:string;answer:{type:string}|null};
      ask:(q:string,scroll?:boolean)=>void;
      openRoute:(route:{type:string;id?:string;slug?:string},opts?:{initial?:boolean})=>void;
      closeDialog:()=>Promise<void>;
    },
    dialog,elements,document:doc,location:loc,replacements,downloads,clickHouse,fireDoc,clickAction,
    activeElement:()=>activeEl,
    focusHouse:(house:'camara'|'senado')=>{houseButtons[house]?.focus();},
  };
}

const VALID_SENATORS_INDEX={schema:'clareia.senators-index.v1',years:[{year:2025,file:'2025.json'}]};
const VALID_SENATORS_YEAR={
  schema:'clareia.senators-year.v1',publicationId:'pub1234567890',year:2025,collectedAt:'2026-11-26T12:00:00Z',
  totalCents:375000,records:1,
  senators:[{
    senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:375000,unassignedCents:0,records:1,
    byType:{'Aluguel de imóveis':375000},byMonth:{'1':{'Aluguel de imóveis':375000}},
    suppliers:{'Fornecedor pessoa física':375000},
    months:[{month:1,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'}],
    ceiling:[{codigoMandato:'538',uf:'GO',senatorIds:[5899],spentCents:375000,ceilingCents:2364638,monthsWithCeiling:1,computedMonths:1,note:'teto calculado pela Clareia a partir do ATC 2/2023'}],
    review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
  }],
};

test('the home hero and footer follow Senado data and restore the Câmara highlight',async()=>{
  const sample=VALID_SENATORS_YEAR.senators[0];
  const leader={...sample,name:'Átila Lins',senatorId:475,photo:'/senadores/portraits/475.jpg'};
  const unnamed={...sample,name:null,senatorId:800,totalCents:200000};
  const year={...VALID_SENATORS_YEAR,senators:[sample,leader,unnamed,{...sample,senatorId:900,totalCents:100000}]};
  const previous={...year,year:2024,senators:[{...leader,year:2024,months:[{...leader.months[0],month:12}]}]};
  const index={...VALID_SENATORS_INDEX,years:[...VALID_SENATORS_INDEX.years,{year:2024,file:'2024.json'}]};
  const options={
    portal:true,
    loadSuppliers:()=>new Promise<void>(()=>{}),
    fetchImpl:async(url:string)=>({ok:true,json:async()=>url.endsWith('index.json')?index:url.endsWith('2024.json')?previous:year}),
  };
  const app=bootAppJs({...options,search:'?casa=senado&destaque=2'});
  const feature=app.elements['#editorial-feature'], portrait=app.elements['#hero-portrait'], footer=app.elements['.footer'];
  assert.match(app.elements['#app'].innerHTML,/<div class="editorial-feature" id="editorial-feature"><p role="status">Carregando dados do Senado…<\/p>/);
  assert.match(footer.innerHTML,/<p>Dados oficiais do Senado Federal<\/p>/);
  assert.match(footer.innerHTML,/<a href="mailto:contato@clareia.org">contato@clareia.org<\/a>/);
  assert.doesNotMatch(footer.innerHTML,/Câmara|Versão Jan/);

  await flush();
  assert.match(feature.innerHTML,/R\$\s3,8 mil/);
  assert.match(feature.innerHTML,/foi o total de despesas de Átila Lins na CEAPS em Jan–Jan 2025\./);
  assert.match(feature.innerHTML,/href="\/senador\/475-atila-lins" data-action="senator-profile" data-senator-id="475">Como chegamos nisso\? →/);
  assert.match(portrait.innerHTML,/src="\/senadores\/portraits\/475.jpg"/);
  assert.match(portrait.innerHTML,/<picture><source type="image\/webp" srcset="\/senadores\/portraits\/475-lg.webp">/);
  assert.deepEqual([...feature.innerHTML.matchAll(/data-action="feature" data-id="(\d+)"/g)].map(m=>m[1]),['475','5899','800']);
  assert.match(footer.innerHTML,/<span>Versão Jan–Jan 2025<\/span><p>Dados oficiais do Senado Federal \(CEAPS\), Jan–Jan 2025<\/p>/);
  assert.doesNotMatch(footer.innerHTML,/Câmara/);

  app.clickAction('feature','5899');
  assert.match(feature.innerHTML,/Vanderlan Cardoso na CEAPS/);
  assert.match(portrait.innerHTML,/>VC<\/span>/);
  app.clickAction('feature','800');
  assert.match(feature.innerHTML,/Senador\(a\) sem nome cadastrado \(ID 800\) na CEAPS/);
  assert.doesNotMatch(feature.innerHTML,/senator-profile/);
  assert.match(portrait.innerHTML,/<span class="initials"[^>]*><\/span>/);
  assert.equal(app.clareia.state.featured,'2');

  app.clickHouse('camara');
  assert.match(feature.innerHTML,/Bruno Lima na cota parlamentar em Jan–Jan 2025/);
  assert.match(portrait.innerHTML,/>BL<\/span>/);
  assert.match(footer.innerHTML,/<span>Versão Jan–Jan 2025<\/span><p>Dados oficiais da Câmara dos Deputados, Jan–Jan 2025\.<\/p>/);

  app.clickHouse('senado');
  app.fireDoc('change',{target:{value:'2024',matches:(sel:string)=>sel==='[data-year-select]'}});
  assert.equal(new URLSearchParams(app.location.search).get('casa'),'senado');
  assert.equal(new URLSearchParams(app.location.search).get('ano'),'2024');
  const reloaded=bootAppJs({...options,search:app.location.search});
  await flush();
  assert.match(reloaded.elements['#editorial-feature'].innerHTML,/na CEAPS em Dez–Dez 2024.*href="\/senador\/475-atila-lins\?ano=2024"/);
  assert.match(reloaded.elements['.footer'].innerHTML,/<span>Versão Dez–Dez 2024<\/span><p>Dados oficiais do Senado Federal \(CEAPS\), Dez–Dez 2024<\/p>/);
});

test('hero featured person follows tab, metric and year changes in Câmara and Senado (#239)',async()=>{
  const sample=VALID_SENATORS_YEAR.senators[0];
  const highTotal={...sample,name:'Átila Lins',senatorId:475,totalCents:600000,months:[{...sample.months[0],month:1},{...sample.months[0],month:2},{...sample.months[0],month:3}]};
  const highMonthly={...sample,name:'Vanderlan Cardoso',senatorId:5899,totalCents:400000,months:[{...sample.months[0],month:1}]};
  const lowest={...sample,name:'Renzo Braz',senatorId:900,totalCents:100000,months:[{...sample.months[0],month:1}]};
  const year={...VALID_SENATORS_YEAR,senators:[highTotal,highMonthly,lowest]};
  const index={...VALID_SENATORS_INDEX,years:[...VALID_SENATORS_INDEX.years,{year:2024,file:'2024.json'}]};
  const options={
    loadSuppliers:()=>new Promise<void>(()=>{}),
    fetchImpl:async(url:string)=>({ok:true,json:async()=>url.endsWith('index.json')?index:year}),
  };

  // Senado: switching tab and metric updates hero + Destaques
  const sen=bootAppJs({...options,search:'?casa=senado'});
  await flush();
  assert.match(sen.elements['#editorial-feature'].innerHTML,/foi o total de despesas de Átila Lins na CEAPS/);
  sen.fireDoc('click',{target:{closest:()=>({tagName:'BUTTON',dataset:{tab:'menos'}})}});
  assert.match(sen.elements['#editorial-feature'].innerHTML,/foi o total de despesas de Renzo Braz na CEAPS/);
  assert.deepEqual([...sen.elements['#editorial-feature'].innerHTML.matchAll(/data-action="feature" data-id="(\d+)"/g)].map(m=>m[1]),['900','5899','475']);
  sen.fireDoc('click',{target:{closest:()=>({tagName:'BUTTON',dataset:{tab:'gastos'}})}});
  assert.match(sen.elements['#editorial-feature'].innerHTML,/Átila Lins na CEAPS/);
  sen.fireDoc('click',{target:{closest:()=>({tagName:'BUTTON',dataset:{metric:'mensal'}})}});
  assert.match(sen.elements['#editorial-feature'].innerHTML,/é a média mensal de despesas de Vanderlan Cardoso na CEAPS/);

  // Câmara: switching tab updates hero + Destaques, and switching year drops destaque
  const cam=bootAppJs({...options,search:''});
  assert.equal(cam.clareia.state.featured,'1');
  assert.match(cam.elements['#app'].innerHTML,/Ana Souza na cota parlamentar/);
  cam.fireDoc('click',{target:{closest:()=>({tagName:'BUTTON',dataset:{tab:'menos'}})}});
  assert.equal(cam.clareia.state.featured,'2');
  assert.match(cam.elements['#editorial-feature'].innerHTML,/Bruno Lima na cota parlamentar/);
  assert.deepEqual([...cam.elements['#editorial-feature'].innerHTML.matchAll(/data-action="feature" data-id="(\d+)"/g)].map(m=>m[1]),['2','1']);
  cam.fireDoc('click',{target:{closest:()=>({tagName:'BUTTON',dataset:{tab:'gastos'}})}});
  assert.equal(cam.clareia.state.featured,'1');
  cam.fireDoc('change',{target:{value:'2024',matches:(sel:string)=>sel==='[data-year-select]'}});
  await flush();
  assert.equal(new URLSearchParams(cam.location.search).get('ano'),'2024');
  assert.equal(new URLSearchParams(cam.location.search).get('destaque'),null);

  // Câmara: direct load with ?aba=menos starts on lowest spender when no ?destaque=
  const camLow=bootAppJs({...options,search:'?aba=menos'});
  assert.equal(camLow.clareia.state.featured,'2');
  assert.match(camLow.elements['#app'].innerHTML,/Bruno Lima na cota parlamentar/);
});

test('real/data.js enables senators only when manifest.senators is strictly true',async()=>{
  assert.equal(await bootDataJs('false'),false);
  assert.equal(await bootDataJs(1),false);
  assert.equal(await bootDataJs(undefined),false);
  assert.equal(await bootDataJs(true),true);
});

test('real/app.js shows an error for malformed senator exercise months or expense month keys',async()=>{
  const invalid={exercise:'full',uf:'GO',codigoMandato:null,participation:null};
  for(const badFields of [
    {months:[null]},
    {months:[{...invalid,month:'<img src=x>'}]},
    {months:[{...invalid,month:13}]},
    {byMonth:{'01':{'Aluguel de imóveis':375000}}},
  ]){
    const badYear={...VALID_SENATORS_YEAR,senators:[{...VALID_SENATORS_YEAR.senators[0],...badFields}]};
    const app=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json')return {ok:true,json:async()=>badYear};
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    app.clickHouse('senado');
    await flush();
    assert.ok(app.elements['#rank-slot'].innerHTML.includes('senators-error'),`malformed months should show error state`);
    assert.ok(!app.elements['#rank-slot'].innerHTML.includes('senators-status'),`malformed months must not stay loading`);
  }
  assert.match(APP_JS,/Mês \$\{escape\(m\.month\)\}/);
});

test('senator routes choose the latest available year unless the URL specifies a year',async()=>{
  const route={type:'senador',id:'5899',slug:'vanderlan-cardoso'};
  const pathname='/senador/5899-vanderlan-cardoso';
  for(const [search,failedYear,heading] of [
    ['',null,'Perfil do senador'],
    ['?ano=2025',null,'Vanderlan Cardoso: sem dados em 2025'],
    ['',2023,'Perfil do senador'],
    ['',2024,'Vanderlan Cardoso: sem dados em 2025'],
    ['',2025,'Dados indisponíveis'],
  ] as const){
    const app=bootAppJs({pathname,search,title:'Vanderlan Cardoso | Clareia',fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>({...VALID_SENATORS_INDEX,years:[2025,2023,2024].map(year=>({year,file:`${year}.json`}))})};
      const year=Number(/(\d{4})\.json$/.exec(url)?.[1]);
      return {ok:year!==failedYear,json:async()=>({...VALID_SENATORS_YEAR,year,senators:year===2025?[]:VALID_SENATORS_YEAR.senators.map(s=>({...s,year}))})};
    }});
    app.clareia.openRoute(route,{initial:true});
    assert.equal(app.document.title,'Vanderlan Cardoso | Clareia');
    await flush();
    assert.equal(app.elements['#detail-title'].textContent,heading);
    const body=app.elements['#detail-body'].innerHTML;
    if(heading==='Perfil do senador'){
      assert.equal(app.location.search,'?ano=2024');
      assert.equal(app.document.title,'Vanderlan Cardoso (GO): gastos no Senado | Clareia');
      assert.match(body,/<h1>Vanderlan Cardoso<\/h1>/);
      assert.match(body,/CEAPS 2024/);
      assert.doesNotMatch(body,/Sem dados/i);
    }else if(heading==='Dados indisponíveis'){
      assert.equal(app.document.title,'Vanderlan Cardoso | Clareia');
      assert.doesNotMatch(body,/Ver em/);
    }else{
      assert.equal(app.document.title,`${heading} | Clareia`);
      assert.match(body,failedYear? /Ver em 2023/:/Ver em 2024/);
    }
  }
});

test('deputy routes use published expenses and keep the name when an explicit year has none',async()=>{
  const route={type:'deputado',id:'1',slug:'ana-souza'};
  const pathname='/deputado/1-ana-souza';
  for(const [search,skipLatest,failedYear,expectedYear] of [
    ['',false,null,2024],
    ['?ano=2099',true,null,2023],
    ['?ano=2025',false,null,null],
    ['',false,2023,2024],
    ['',false,2024,null],
  ] as const){
    const app=bootAppJs({pathname,search,years:[2025,2023,2024],withoutData:[1],fetchImpl:async url=>({
      ok:!url.includes(`/${failedYear}/`),json:async()=>({scope:{ids:[1]},withoutData:skipLatest&&url.includes('/2024/')?[1]:undefined,people:[{id:1,name:'Ana Maria Souza'}]}),
    })});
    app.clareia.openRoute(route,{initial:true});
    await flush();
    if(expectedYear){
      assert.deepEqual(app.replacements,[`${pathname}?ano=${expectedYear}`]);
      const landed=bootAppJs({pathname,search:app.location.search,years:[2025,2023,2024]});
      landed.clareia.openRoute(route,{initial:true});
      assert.equal(landed.document.title,'Ana Souza (PL-SP): gastos | Clareia');
    }else{
      assert.deepEqual(app.replacements,[]);
      assert.equal(app.elements['#detail-title'].textContent,'Ana Maria Souza: sem dados em 2025');
      assert.equal(app.document.title,'Ana Maria Souza: sem dados em 2025 | Clareia');
      const body=app.elements['#detail-body'].innerHTML;
      assert.match(body,/Ver em 2023/);
      assert.equal(body.includes('Ver em 2024'),failedYear!==2024);
    }
  }
});

test('the deputy registration metadata sentence is inside collapsed profile details',async()=>{
  const app=bootAppJs();
  app.clareia.openRoute({type:'deputado',id:'1',slug:'ana-souza'});
  await flush();
  const html=app.elements['#detail-body'].innerHTML;
  const details=/<details class="profile-details">([\s\S]*?)<\/details>/.exec(html);
  assert.ok(details);
  assert.match(details[1],/Partido atual e UF conforme o cadastro da Câmara consultado em [^<]+\.<\/p>/);
});

test('a pending deputy scan cannot redirect after another route opens',async()=>{
  let resolveYear!:()=>void;
  const yearGate=new Promise<void>(r=>{resolveYear=r;});
  const app=bootAppJs({pathname:'/deputado/3',fetchImpl:async()=>{
    await yearGate;
    return {ok:true,json:async()=>({scope:{ids:[3]},people:[{id:3,name:'Deputado Teste'}]})};
  }});
  app.clareia.openRoute({type:'deputado',id:'3'},{initial:true});
  app.clareia.openRoute({type:'deputado',id:'1'});
  resolveYear();
  await flush();
  assert.deepEqual(app.replacements,[]);
  assert.equal(app.document.title,'Ana Souza (PL-SP): gastos | Clareia');
});

test('closing a senator profile while its year file is loading prevents the late response from reopening the dialog or restoring the URL',async()=>{
  let resolveYear!:()=>void;
  const yearGate=new Promise<void>(r=>{resolveYear=r;});
  const app=bootAppJs({
    senators:true,
    pathname:'/senador/5899-vanderlan-cardoso',
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json'){await yearGate;return {ok:true,json:async()=>VALID_SENATORS_YEAR};}
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  app.clareia.openRoute({type:'senador',id:'5899',slug:'vanderlan-cardoso'},{initial:true});
  assert.equal(app.dialog.open,true);
  assert.equal(app.location.pathname,'/senador/5899-vanderlan-cardoso');

  await app.clareia.closeDialog();
  assert.equal(app.dialog.open,false);
  assert.equal(app.location.pathname,'/');

  resolveYear();
  await flush();
  assert.equal(app.dialog.open,false);
  assert.equal(app.location.pathname,'/');
});

test('starting a Câmara search while suppliers load then switching to Senado keeps the user on Senado when suppliers finish',async()=>{
  let suppliersDone=false;
  let resolveSuppliers!:()=>void;
  const suppliersPromise=new Promise<void>(r=>{resolveSuppliers=()=>{suppliersDone=true;r();};});
  const app=bootAppJs({
    senators:true,
    suppliersLoaded:()=>suppliersDone,
    loadSuppliers:()=>suppliersPromise,
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>VALID_SENATORS_YEAR};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  app.clareia.ask('Quem mais gastou?',false);
  assert.equal(app.clareia.state.house,'camara');
  assert.equal(app.clareia.state.answer?.type,'loading');

  app.clickHouse('senado');
  assert.equal(app.clareia.state.house,'senado');
  assert.equal(new URLSearchParams(app.location.search).get('casa'),'senado');

  resolveSuppliers();
  await flush();
  assert.equal(app.clareia.state.house,'senado');
  assert.equal(new URLSearchParams(app.location.search).get('casa'),'senado');
  assert.equal(app.clareia.state.answer,null);
  assert.ok(app.elements['#rank-slot'].innerHTML.includes('Vanderlan Cardoso'));

  // Replacing a pending Câmara query before suppliers resolve applies only the latest query.
  let done2=false;
  let resolve2!:()=>void;
  const p2=new Promise<void>(r=>{resolve2=()=>{done2=true;r();};});
  const app2=bootAppJs({senators:true,suppliersLoaded:()=>done2,loadSuppliers:()=>p2});
  app2.clareia.ask('Quem mais gastou?',false);
  app2.clareia.ask('Quem gastou menos?',false);
  resolve2();
  await flush();
  assert.equal(app2.clareia.state.house,'camara');
  assert.equal(app2.clareia.state.query,'Quem gastou menos?');
  assert.equal(app2.clareia.state.tab,'menos');
});

test('real/app.js rejects malformed publicationId (numeric, empty, missing) before caching in ranking and profile route',async()=>{
  for(const badPub of [12345,'',null,undefined]){
    const {publicationId:_ignored,...withoutPub}=VALID_SENATORS_YEAR;
    const badYear=badPub===undefined?withoutPub:{...VALID_SENATORS_YEAR,publicationId:badPub};
    let serveValid=false;
    const fetchImpl:AppFetch=async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>serveValid?VALID_SENATORS_YEAR:badYear};
      return {ok:false,status:404,json:async()=>({})};
    };

    const app=bootAppJs({senators:true,fetchImpl});
    app.clickHouse('senado');
    await flush();
    assert.ok(app.elements['#rank-slot'].innerHTML.includes('senators-error'),`bad publicationId ${String(badPub)} shows error`);
    assert.ok(!app.elements['#rank-slot'].innerHTML.includes('Vanderlan Cardoso'));

    // Failed validation was not cached: a subsequent valid response loads cleanly.
    serveValid=true;
    app.clickHouse('camara');
    app.clickHouse('senado');
    await flush();
    assert.ok(app.elements['#rank-slot'].innerHTML.includes('Vanderlan Cardoso'),`retry after bad publicationId ${String(badPub)} succeeds`);

    // Direct senator route also shows an error dialog instead of throwing at .slice().
    serveValid=false;
    const routeApp=bootAppJs({senators:true,pathname:'/senador/5899-vanderlan-cardoso',fetchImpl});
    routeApp.clareia.openRoute({type:'senador',id:'5899',slug:'vanderlan-cardoso'},{initial:true});
    await flush();
    assert.equal(routeApp.dialog.open,true);
    assert.equal(routeApp.elements['#detail-title'].textContent,'Dados indisponíveis');
  }
});

test('keyboard activation of Senado keeps focus on the Senado button after both fetch success and failure',async()=>{
  for(const ok of [true,false]){
    let release!:()=>void;
    const gate=new Promise<void>(r=>{release=r;});
    const app=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json'){
          await gate;
          return ok?{ok:true,json:async()=>VALID_SENATORS_YEAR}:{ok:false,status:500,json:async()=>({})};
        }
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    app.focusHouse('senado');
    assert.equal(app.activeElement()?.dataset.house,'senado');
    app.clickHouse('senado');
    const whileLoading=app.activeElement();
    assert.equal(whileLoading?.dataset.house,'senado','focus kept during loading');

    release();
    await flush();
    assert.equal(app.activeElement()?.dataset.house,'senado',`focus kept after fetch ${ok?'success':'failure'}`);
    assert.notEqual(app.activeElement(),whileLoading,'focus moved to the newly rendered switch button');
    if(ok)assert.ok(app.elements['#rank-slot'].innerHTML.includes('Vanderlan Cardoso'));
    else assert.ok(app.elements['#rank-slot'].innerHTML.includes('senators-error'));
  }
});

test('Câmara-only search and examples are hidden while Senado is selected and restored on Câmara',async()=>{
  const app=bootAppJs({
    senators:true,
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>VALID_SENATORS_YEAR};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  for(const sel of ['.search-wrap','.editorial-search-examples','.header-search','#universo','#answer-slot']){
    assert.equal(app.elements[sel].hidden,false,`${sel} visible on Câmara`);
  }
  app.clickHouse('senado');
  await flush();
  for(const sel of ['.search-wrap','.editorial-search-examples','.header-search','#universo','#answer-slot']){
    assert.equal(app.elements[sel].hidden,true,`${sel} hidden on Senado`);
  }
  app.clickHouse('camara');
  for(const sel of ['.search-wrap','.editorial-search-examples','.header-search','#universo','#answer-slot']){
    assert.equal(app.elements[sel].hidden,false,`${sel} restored on Câmara`);
  }

  const directSenado=bootAppJs({
    senators:true,
    search:'?casa=senado',
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>VALID_SENATORS_YEAR};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  for(const sel of ['.search-wrap','.editorial-search-examples','.header-search','#universo','#answer-slot']){
    assert.equal(directSenado.elements[sel].hidden,true,`${sel} hidden on direct ?casa=senado load`);
  }
});

test('senatorDescription and renderSenator include distinct parties and photo meta/JSON-LD only when set',()=>{
  const base:Senator={
    senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:913383,records:2,
    months:[
      {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
      {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
      {month:8,exercise:'outside',uf:null,party:null,codigoMandato:null,participation:null},
    ],
    review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
  };
  assert.equal(senatorParty(base.months),'MDB');
  assert.equal(senatorPartyNote(base.months,2025),'antes PSD, até jan/2025');
  assert.ok(senatorDescription(base).startsWith('Senador(a) · MDB · GO.'));
  const unsortedMonths=[
    {month:7,exercise:'full' as const,uf:'GO',party:'C',codigoMandato:'538',participation:'Titular'},
    {month:1,exercise:'full' as const,uf:'GO',party:'A',codigoMandato:'538',participation:'Titular'},
    {month:6,exercise:'full' as const,uf:'GO',party:'B',codigoMandato:'538',participation:'Titular'},
    {month:3,exercise:'full' as const,uf:'GO',party:'A',codigoMandato:'538',participation:'Titular'},
  ];
  assert.equal(senatorParty(unsortedMonths),'C');
  assert.equal(senatorPartyNote(unsortedMonths,2024),'antes A, até mar/2024; B, até jun/2024');
  assert.ok(senatorDescription({...base,year:2024,months:unsortedMonths}).startsWith('Senador(a) · C · GO.'));
  assert.equal(senatorPartyNote([{month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'}],2025),null);
  assert.ok(senatorDescription({...base,months:[{month:1,exercise:'full',uf:'GO',party:null,codigoMandato:'538',participation:'Titular'}]}).startsWith('Senador(a) · GO.'));
  assert.ok(senatorDescription({...base,months:[{month:1,exercise:'full',uf:null,party:'PSD',codigoMandato:'538',participation:'Titular'}]}).startsWith('Senador(a) · PSD.'));

  const jsonLd=(html:string)=>{const m=/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html);return m?JSON.parse(m[1]):null;};
  const withoutPhoto=renderSenator(shell,{...base,photo:null},SITE);
  assert.equal(meta(withoutPhoto,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal(meta(withoutPhoto,'twitter:image'),`${SITE}/share-default.jpg`);
  assert.equal(jsonLd(withoutPhoto).image,undefined);

  const withPhoto=renderSenator(shell,{...base,photo:'/senadores/portraits/5899.jpg'},SITE);
  assert.equal(meta(withPhoto,'og:image'),`${SITE}/senadores/portraits/5899.jpg`);
  assert.equal(meta(withPhoto,'twitter:image'),`${SITE}/senadores/portraits/5899.jpg`);
  assert.equal(jsonLd(withPhoto).image,`${SITE}/senadores/portraits/5899.jpg`);
});

test('buildSite copies valid senator JPEGs, skips missing/corrupt files, and wires photo and party to JSON and HTML',async()=>{
  const {default:encodeJpeg,init:initJpeg}=await import('@jsquash/jpeg/encode.js');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-build-sen-photo-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  await initJpeg(await WebAssembly.compile(await fs.readFile(new URL(import.meta.resolve('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm')))));
  const validJpeg=Buffer.from(await encodeJpeg({data:new Uint8ClampedArray(300*400*4).fill(255),width:300,height:400,colorSpace:'srgb'}));
  await fs.writeFile(path.join(portraits,'sen-5899.jpg'),validJpeg);
  await fs.writeFile(path.join(portraits,'sen-5917.jpg'),Buffer.from('not-a-jpeg'));
  const undecodable=Buffer.from([0xff,0xd8,0xff,0xc0,0x00,0x0b,0x08,0x01,0x90,0x01,0x2c,0x01,0x01,0x11,0x00,0xff,0xd9]);
  await fs.writeFile(path.join(portraits,'sen-6000.jpg'),undecodable);
  try{
    const dep=deputyVersion();
    await publishDomain(db,'despesas',dep);
    await recordDomainAudit(db,dep.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});
    const senRows:SenatorYearRecord[]=[
      {
        senatorId:5899,year:2024,name:'Vanderlan Cardoso',totalCents:250000,unassignedCents:0,records:2,
        byType:{'Passagens':250000},
        byMonth:{'3':{'Passagens':250000}},
        suppliers:{'COMPANHIA AEREA LTDA':250000},
        months:[{month:3,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'}],
        ceiling:[{codigoMandato:'538',uf:'GO',senatorIds:[5899],spentCents:250000,ceilingCents:2364638,monthsWithCeiling:1,computedMonths:1,note:'teto calculado pela Clareia a partir do ATC 2/2023'}],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:375000,unassignedCents:0,records:1,ceiling:[],
        byType:{'Aluguel de imóveis':375000},byMonth:{'1':{'Aluguel de imóveis':375000}},
        suppliers:{'Fornecedor pessoa física':375000},
        months:[
          {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
          {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
        ],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:5917,year:2025,name:'Fernando Dueire',totalCents:10000,unassignedCents:0,records:1,ceiling:[],
        byType:{'Passagens':10000},byMonth:{'1':{'Passagens':10000}},
        suppliers:{'EMPRESA AEREA LTDA':10000},
        months:[{month:1,exercise:'full',uf:'PE',party:'MDB',codigoMandato:'526',participation:'1º Suplente'}],
        review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
    ];
    senRows.push({...senRows[1],senatorId:6000,name:'Outro Senador'});
    const senVer=makeSenatorsVersion(senRows);
    await storeSenatorsVersion(db,senVer);
    await recordDomainAudit(db,senVer.id,'passed',{checkedAt:'2026-11-26T12:00:00.000Z'});

    const dist=path.join(dir,'dist');
    await buildSite(db,dist,portraits,{siteUrl:SITE,sitemap:true,approvedNames:[]},{defaultYear:2025,years:[{year:2025,publicationId:dep.id,ceiling:null}],senators:{publicationId:senVer.id}});

    const publishedPortraits=path.join(dist,'senadores','portraits');
    assert.deepEqual((await fs.readdir(publishedPortraits)).sort(),['5899-lg.webp','5899-sm.webp','5899.jpg','6000.jpg']);
    assert.deepEqual(await fs.readFile(path.join(publishedPortraits,'5899.jpg')),validJpeg);
    assert.deepEqual(await fs.readFile(path.join(publishedPortraits,'6000.jpg')),undecodable);

    const yearJson=JSON.parse(await fs.readFile(path.join(dist,'senadores','2025.json'),'utf8')) as {senators:Array<{senatorId:number;photo:string|null}>};
    assert.equal(yearJson.senators.find(s=>s.senatorId===5899)?.photo,'/senadores/portraits/5899.jpg');
    assert.equal(yearJson.senators.find(s=>s.senatorId===5917)?.photo,null);

    const html5899=await fs.readFile(path.join(dist,'senador','5899-vanderlan-cardoso.html'),'utf8');
    assert.equal(meta(html5899,'og:image'),`${SITE}/senadores/portraits/5899.jpg`);
    assert.equal(meta(html5899,'og:image:width'),'300');
    assert.equal(meta(html5899,'og:image:height'),'400');
    assert.ok(meta(html5899,'description')?.startsWith('Senador(a) · MDB · GO.'));
    const ld5899=JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html5899)![1]);
    assert.equal(ld5899.image,`${SITE}/senadores/portraits/5899.jpg`);

    const html5917=await fs.readFile(path.join(dist,'senador','5917-fernando-dueire.html'),'utf8');
    assert.equal(meta(html5917,'og:image'),`${SITE}/share-default.jpg`);
    const ld5917=JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html5917)![1]);
    assert.equal(ld5917.image,undefined);
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('the deputy hero and profile use large portrait variants',async()=>{
  const app=bootAppJs({deputyPhoto:'/data/pub1/portraits/1.jpg'});
  assert.match(app.elements['#app'].innerHTML,/id="hero-portrait"><span class="photo"><picture><source type="image\/webp" srcset="\/data\/pub1\/portraits\/1-lg.webp"/);
  app.clareia.openRoute({type:'deputado',id:'1',slug:'ana-souza'});
  await flush();
  assert.match(app.elements['#detail-body'].innerHTML,/class="profile-head"><span class="avatar"><span class="photo"><picture><source type="image\/webp" srcset="\/data\/pub1\/portraits\/1-lg.webp"/);
});

test('real/app.js validates senator photo and party, renders photos/placeholder/fallback and shows party per month',async()=>{
  // Reject bad photo paths and non-string party
  for(const badFields of [
    {photo:'https://www.senado.leg.br/senador5899.jpg'},
    {photo:'/senadores/portraits/5899.png'},
    {photo:'/senadores/portraits/abc.jpg'},
    {photo:''},
    {photo:123},
    {months:[{month:1,exercise:'full',uf:'GO',party:123,codigoMandato:null,participation:null}]},
  ]){
    const badYear={...VALID_SENATORS_YEAR,senators:[{...VALID_SENATORS_YEAR.senators[0],...badFields}]};
    const app=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json')return {ok:true,json:async()=>badYear};
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    app.clickHouse('senado');
    await flush();
    assert.ok(app.elements['#rank-slot'].innerHTML.includes('senators-error'),`invalid ${JSON.stringify(badFields)} should error`);
  }

  const richYear={
    ...VALID_SENATORS_YEAR,
    senators:[
      {
        ...VALID_SENATORS_YEAR.senators[0],
        photo:'/senadores/portraits/5899.jpg',
        months:[
          {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
          {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
          {month:8,exercise:'outside',uf:null,party:null,codigoMandato:null,participation:null},
        ],
      },
      {
        ...VALID_SENATORS_YEAR.senators[0],
        senatorId:5917,name:'Fernando Dueire',totalCents:100000,photo:null,
        months:[{month:1,exercise:'full',uf:'PE',party:null,codigoMandato:'526',participation:'1º Suplente'}],
      },
    ],
  };
  const app=bootAppJs({
    senators:true,
    deputyPhoto:'/portraits/1.jpg',
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>richYear};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  // Deputy portraits must not receive the senator-only fallback marker
  const deputyHtml=app.elements['#app'].innerHTML;
  assert.ok(deputyHtml.includes('<span class="photo"><img src="/portraits/1.jpg"'));
  assert.ok(!deputyHtml.includes('data-fallback-name'));

  app.clickHouse('senado');
  await flush();

  const rankHtml=app.elements['#rank-slot'].innerHTML;
  assert.match(rankHtml,/<span class="photo" data-fallback-name="Vanderlan Cardoso"><picture><source type="image\/webp" srcset="\/senadores\/portraits\/5899-sm.webp"><img src="\/senadores\/portraits\/5899.jpg" [^>]* width="240" height="320" loading="lazy"><\/picture>/);
  assert.match(rankHtml,/Senador\(a\) · <button [^>]*>MDB<\/button><span [^>]*> Era PSD até jan\/2025\. Agora MDB\.<\/span> · GO/);
  assert.ok(rankHtml.includes('Senador(a) · PE'));
  assert.ok(rankHtml.includes('class="initials" aria-label="Fernando Dueire, sem retrato">FD</span>'));

  // Open profile for 5899 and verify header photo, context line and per-month party
  app.clareia.openRoute({type:'senador',id:'5899',slug:'vanderlan-cardoso'});
  await flush();
  const detailHtml=app.elements['#detail-body'].innerHTML;
  assert.match(detailHtml,/<div class="profile-head"><span class="avatar"><span class="photo" data-fallback-name="Vanderlan Cardoso"><picture><source type="image\/webp" srcset="\/senadores\/portraits\/5899-lg.webp"><img src="\/senadores\/portraits\/5899.jpg" [^>]* width="640" height="853" loading="lazy"><\/picture>/);
  assert.match(detailHtml,/Senador\(a\) · <button [^>]*>MDB<\/button><span [^>]*> Era PSD até jan\/2025\. Agora MDB\.<\/span> · GO/);
  assert.ok(detailHtml.includes('<strong>Janeiro · PSD · GO</strong>'));
  assert.ok(detailHtml.includes('<strong>Julho · MDB · GO</strong>'));
  assert.ok(detailHtml.includes('<strong>Agosto</strong>'));

  // Image load error swaps senator photo wrappers for initials, but leaves deputy portraits untouched
  const replaced:{className:string;textContent:string;attrs:Record<string,string>}[]=[];
  const wrap={
    dataset:{fallbackName:'Vanderlan Cardoso'},
    replaceWith(el:{className:string;textContent:string;attrs:Record<string,string>}){replaced.push(el);},
  };
  let removed=false;
  const picture={querySelectorAll:()=>[{remove(){removed=true;}}]};
  const img={tagName:'IMG',currentSrc:'https://clareia.org/senadores/portraits/5899-lg.webp',src:'',dataset:{jpegRetry:''},
    closest:(sel:string)=>sel==='picture'?picture:sel==='.photo[data-fallback-name]'?wrap:null,
    getAttribute:()=>'/senadores/portraits/5899.jpg'};
  app.fireDoc('error',{target:img});
  assert.equal(replaced.length,0);
  assert.equal(removed,true);
  assert.equal(img.src,'/senadores/portraits/5899.jpg');
  assert.equal(img.dataset.jpegRetry,'1');
  img.currentSrc=img.src;
  app.fireDoc('error',{target:img});
  assert.equal(replaced.length,1,'senator image error replaces photo wrapper');
  assert.equal(replaced[0].className,'initials');
  assert.equal(replaced[0].textContent,'VC');
  assert.equal(replaced[0].attrs['aria-label'],'Vanderlan Cardoso, sem retrato');

  const deputyReplaced:unknown[]=[];
  const deputyWrap={dataset:{},replaceWith(el:unknown){deputyReplaced.push(el);}};
  app.fireDoc('error',{target:{tagName:'IMG',closest:(sel:string)=>sel==='.photo'?deputyWrap:null}});
  assert.equal(deputyReplaced.length,0,'deputy image error does not swap to initials');
});

test('real/app.js renders separate per-seat % do teto only in Senado view, ranks seats, deduplicates titular+suplente, hides 2026 and validates integer ceiling fields',async()=>{
  assert.ok(!APP_JS.includes('Não exibimos porcentagem do teto para senadores.'));
  assert.ok(APP_JS.includes('O % do teto é calculado por assento (titular e suplentes somados) e só nos meses com teto conhecido.'));

  const sharedSeat={
    codigoMandato:'701',uf:'SE',senatorIds:[100,200],
    spentCents:5000000,ceilingCents:10000000,monthsWithCeiling:2,computedMonths:2,
    note:'teto calculado pela Clareia a partir do ATC 2/2023',
  };
  const higherSeat={
    codigoMandato:'702',uf:'AM',senatorIds:[300],
    spentCents:4000000,ceilingCents:5000000,monthsWithCeiling:1,computedMonths:0,
    note:null,
  };
  const year2025={
    schema:'clareia.senators-year.v1',publicationId:'pub1234567890',year:2025,collectedAt:'2026-11-26T12:00:00Z',
    totalCents:9000000,records:3,
    senators:[
      {
        senatorId:100,year:2025,name:'Titular Sergipe',totalCents:3000000,unassignedCents:0,records:1,
        byType:{Aluguel:3000000},byMonth:{'1':{Aluguel:3000000}},suppliers:{'EMPRESA A LTDA':3000000},
        months:[{month:1,exercise:'full',uf:'SE',codigoMandato:'701',participation:'Titular'}],
        ceiling:[sharedSeat],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:200,year:2025,name:'Suplente Sergipe',totalCents:2000000,unassignedCents:0,records:1,
        byType:{Aluguel:2000000},byMonth:{'2':{Aluguel:2000000}},suppliers:{'EMPRESA B LTDA':2000000},
        months:[{month:2,exercise:'full',uf:'SE',codigoMandato:'701',participation:'1º Suplente'}],
        ceiling:[sharedSeat],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
      {
        senatorId:300,year:2025,name:'Senadora Amazonas',totalCents:4000000,unassignedCents:0,records:1,
        byType:{Aluguel:4000000},byMonth:{'3':{Aluguel:4000000}},suppliers:{'EMPRESA C LTDA':4000000},
        months:[{month:3,exercise:'full',uf:'AM',codigoMandato:'702',participation:'Titular'}],
        ceiling:[higherSeat],review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
      },
    ],
  };

  const app=bootAppJs({
    senators:true,
    suppliersLoaded:()=>false,
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>year2025};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  assert.ok(!app.elements['#rank-slot'].innerHTML.includes('id="senator-ceiling"'),'no senator ceiling section on Câmara');

  app.clickHouse('senado');
  await flush();
  const html=app.elements['#rank-slot'].innerHTML;
  assert.ok(html.includes('id="senator-ceiling"'),'senator ceiling section rendered');
  assert.equal((html.match(/class="senator-ceiling-row"/g)??[]).length,2,'one entry per seat (titular + suplente deduplicated)');
  assert.ok(html.indexOf('data-mandato="702"')<html.indexOf('data-mandato="701"'),'higher % seat ranked first');
  assert.ok(html.includes('80,0%'),'80,0% for seat 702');
  assert.ok(html.includes('50,0%'),'50,0% for shared seat 701');
  assert.ok(html.includes('Titular Sergipe')&&html.includes('Suplente Sergipe'),'lists both people on shared seat');
  assert.ok(html.includes('SE · 2 meses com teto'),'lists UF and months covered');
  assert.ok(html.includes('AM · 1 mês com teto'),'lists UF and singular month covered');
  assert.equal((html.match(/teto calculado pela Clareia a partir do ATC 2\/2023/g)??[]).length,1,'note shown only on seat with computedMonths > 0');

  // A year with monthsWithCeiling === 0 (like 2026) shows no % and no ranking entry.
  const yearNoCeiling={
    ...VALID_SENATORS_YEAR,
    senators:[{
      ...VALID_SENATORS_YEAR.senators[0],
      ceiling:[{codigoMandato:'538',uf:'GO',senatorIds:[5899],spentCents:0,ceilingCents:0,monthsWithCeiling:0,computedMonths:0,note:null}],
    }],
  };
  const appNoCeiling=bootAppJs({
    senators:true,
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>yearNoCeiling};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  appNoCeiling.clickHouse('senado');
  await flush();
  const noHtml=appNoCeiling.elements['#rank-slot'].innerHTML;
  assert.ok(!noHtml.includes('id="senator-ceiling"'),'no ceiling section when monthsWithCeiling is 0');
  assert.ok(!noHtml.includes('0,0%'),'never renders 0,0% for a seat with no ceiling');

  // validSenatorsYear rejects floats, null and invalid integer fields in ceiling / unassignedCents.
  const baseSeat=VALID_SENATORS_YEAR.senators[0].ceiling[0];
  for(const badFields of [
    {unassignedCents:1.5},
    {unassignedCents:'0'},
    {unassignedCents:null},
    {ceiling:null},
    {ceiling:[{...baseSeat,spentCents:10.5}]},
    {ceiling:[{...baseSeat,ceilingCents:100.2}]},
    {ceiling:[{...baseSeat,monthsWithCeiling:1.5}]},
    {ceiling:[{...baseSeat,computedMonths:2}]},
    {ceiling:[{...baseSeat,monthsWithCeiling:1,ceilingCents:0}]},
    {ceiling:[{...baseSeat,senatorIds:[5899.5]}]},
  ]){
    const badYear={...VALID_SENATORS_YEAR,senators:[{...VALID_SENATORS_YEAR.senators[0],...badFields}]};
    const badApp=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json')return {ok:true,json:async()=>badYear};
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    badApp.clickHouse('senado');
    await flush();
    assert.ok(badApp.elements['#rank-slot'].innerHTML.includes('senators-error'),`invalid ceiling fields rejected: ${JSON.stringify(badFields)}`);
  }
});

test('real/app.js shows the seat ceiling, period and profile link on senator ranking cards',async()=>{
  const senator=VALID_SENATORS_YEAR.senators[0];
  const seat=senator.ceiling[0], month=senator.months[0];
  const noCeiling={...seat,codigoMandato:'540',spentCents:50000,ceilingCents:0,monthsWithCeiling:0,computedMonths:0,note:null};
  const year={...VALID_SENATORS_YEAR,senators:[
    {...senator,months:[{...month,month:3,exercise:'partial'}],ceiling:[
      {...seat,spentCents:99000,ceilingCents:100000},
      {...seat,codigoMandato:'539',spentCents:215000,ceilingCents:200000},
      noCeiling,
    ]},
    {...senator,senatorId:475,name:'Átila Lins',totalCents:50000,months:[{...month,month:12,exercise:'none'}],ceiling:[{...noCeiling,codigoMandato:'541',senatorIds:[475]}]},
    {...senator,senatorId:900,name:'Renzo Braz',totalCents:100000,months:[{...month,month:3,codigoMandato:'542'}],ceiling:[{...seat,codigoMandato:'542',senatorIds:[900],spentCents:100000,ceilingCents:200000}]},
  ]};
  const fetchImpl:AppFetch=async url=>{
    if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
    if(url==='/senadores/2025.json')return {ok:true,json:async()=>year};
    return {ok:false,status:404,json:async()=>({})};
  };
  const app=bootAppJs({fetchImpl});
  app.clickHouse('senado');
  assert.match(app.elements['#rank-slot'].innerHTML,/<span class="real-year">Senado · 2025<\/span>/);
  await flush();
  const html=app.elements['#rank-slot'].innerHTML;
  const withCeiling=html.match(/data-person="sen-5899">([\s\S]*?)<\/article>/)?.[1]??'';
  const withoutCeiling=html.match(/data-person="sen-475">([\s\S]*?)<\/article>/)?.[1]??'';
  const withOneMonth=html.match(/data-person="sen-900">([\s\S]*?)<\/article>/)?.[1]??'';
  assert.match(withCeiling,/<span class="ceiling-pill" role="img" title="Teto do assento, 2 meses com teto \(titular e suplentes somados\)" aria-label="Vanderlan Cardoso: 104,7% do teto do assento, 2 meses com teto \(titular e suplentes somados\)">104,7% do teto<\/span>/);
  assert.match(withOneMonth,/<span class="ceiling-pill" role="img" title="Teto do assento, 1 mês com teto \(titular e suplentes somados\)" aria-label="Renzo Braz: 50,0% do teto do assento, 1 mês com teto \(titular e suplentes somados\)">50,0% do teto<\/span>/);
  assert.doesNotMatch(withoutCeiling,/ceiling-pill/);
  assert.match(withCeiling,/<p class="card-caption">CEAPS · Mar–Dez 2025 · 1 mês no recorte<\/p>/);
  assert.match(withoutCeiling,/<p class="card-caption">CEAPS · Mar–Dez 2025<\/p>/);
  assert.match(withCeiling,/<a class="editorial-proof" href="\/senador\/5899-vanderlan-cardoso" data-action="senator-profile" data-senator-id="5899">Como chegamos nisso\? →<\/a>/);
  assert.match(withCeiling,/aria-label="Vanderlan Cardoso: [^"]+\. Como chegamos nisso\?"/);
  assert.match(html,/<span class="real-year">Mar–Dez 2025<\/span>/);

  const monthly=bootAppJs({search:'?casa=senado&aba=menos&metrica=mensal',fetchImpl});
  await flush();
  assert.match(monthly.elements['#rank-slot'].innerHTML,/<p class="card-caption">Média mensal · Mar–Dez 2025 · 1 mês no recorte<\/p>/);
});

test('real/app.js rejects clareia.senators-year.v1 rows lacking unassignedCents or ceiling instead of silently omitting the ranking',async()=>{
  const {unassignedCents:_u,...missingUnassigned}=VALID_SENATORS_YEAR.senators[0];
  const {ceiling:_c,...missingCeiling}=VALID_SENATORS_YEAR.senators[0];
  const {unassignedCents:_u2,ceiling:_c2,...missingBoth}=VALID_SENATORS_YEAR.senators[0];
  for(const senator of [missingUnassigned,missingCeiling,missingBoth]){
    const legacyYear={...VALID_SENATORS_YEAR,senators:[senator]};
    const app=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json')return {ok:true,json:async()=>legacyYear};
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    app.clickHouse('senado');
    await flush();
    const html=app.elements['#rank-slot'].innerHTML;
    assert.ok(html.includes('senators-error'),'rows lacking ceiling/unassignedCents must fail validation');
    assert.ok(!html.includes('O % do teto é calculado por assento'),'must not show ceiling copy without ranking');
  }
});

test('activating senator-ceiling-more focuses the first newly revealed link, or the row itself when unnamed',async()=>{
  const makeTwelveSeats=(eleventhNamed:boolean)=>({
    schema:'clareia.senators-year.v1',publicationId:'pub1234567890',year:2025,collectedAt:'2026-11-26T12:00:00Z',
    totalCents:1200000,records:12,
    senators:Array.from({length:12},(_,i)=>({
      senatorId:9000+i,year:2025,
      name:i===10&&!eleventhNamed?null:`Senador ${String(i+1).padStart(2,'0')}`,
      totalCents:100000,unassignedCents:0,records:1,
      byType:{Aluguel:100000},byMonth:{'3':{Aluguel:100000}},suppliers:{'EMPRESA LTDA':100000},
      months:[{month:3,exercise:'full',uf:'GO',codigoMandato:`9${String(i).padStart(2,'0')}`,participation:'Titular'}],
      ceiling:[{
        codigoMandato:`9${String(i).padStart(2,'0')}`,uf:'GO',senatorIds:[9000+i],
        spentCents:(20-i)*100000,ceilingCents:5000000,monthsWithCeiling:1,computedMonths:0,note:null,
      }],
      review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
    })),
  });

  for(const eleventhNamed of [false,true]){
    const yearData=makeTwelveSeats(eleventhNamed);
    const app=bootAppJs({
      senators:true,
      fetchImpl:async url=>{
        if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
        if(url==='/senadores/2025.json')return {ok:true,json:async()=>yearData};
        return {ok:false,status:404,json:async()=>({})};
      },
    });
    app.clickHouse('senado');
    await flush();
    app.clickAction('senator-ceiling-more');
    if(eleventhNamed){
      assert.equal(app.activeElement()?.dataset.senatorId,'9010','focus moves to first newly revealed senator link');
    }else{
      assert.equal(app.activeElement()?.dataset.mandato,'910','focus moves to newly revealed unnamed seat row');
      assert.equal(app.activeElement()?.attrs.tabindex,'-1','unnamed seat row is programmatically focusable');
    }
    app.clickAction('senator-ceiling-less');
    assert.equal(app.activeElement()?.dataset.action,'senator-ceiling-more','focus returns to show-more button on collapse');
  }
});

test('real/styles.css underlines senator ceiling profile links and gives them a 44px tap area',async()=>{
  const css=await fs.readFile(path.join(import.meta.dirname,'..','real','styles.css'),'utf8');
  assert.match(css,/\.senator-ceiling-people a[^{]*\{[^}]*text-decoration:underline/);
  assert.doesNotMatch(css,/\.senator-ceiling-people a[^{]*\{[^}]*text-decoration:none/);
  assert.match(css,/\.senator-ceiling-people a[^{]*\{[^}]*min-height:44px/);
});

test('real/app.js drops current-year mandate months after the last expense month',async()=>{
  const base=VALID_SENATORS_YEAR.senators[0];
  const current={
    ...VALID_SENATORS_YEAR,collectedAt:'2025-11-26T12:00:00Z',
    senators:[{
      ...base,
      byMonth:{'1':{'Aluguel de imóveis':100000},'11':{'Aluguel de imóveis':275000}},
      months:Array.from({length:12},(_,i)=>({month:i+1,exercise:'full',uf:'GO',codigoMandato:'538',participation:'Titular'})),
    }],
  };
  const app=bootAppJs({
    senators:true,
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>current};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  app.clickHouse('senado');
  await flush();
  const html=app.elements['#rank-slot'].innerHTML;
  assert.ok(html.includes('11 meses no recorte'),'counts only months up to the last expense month');
  assert.ok(!html.includes('12 meses no recorte'));
});

test('renderSenator and writePrerendered point og:image to the senator share image when given and keep the current output without it',async()=>{
  const senator:Senator={
    senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:913383,records:2,
    photo:'/senadores/portraits/5899.jpg',
    months:[{month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'}],
    review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
  };
  const other:Senator={...senator,senatorId:5917,name:'Fernando Dueire',photo:null};
  const share={url:`${SITE}/senadores/share/5899-abcdef123456.jpg`,alt:'Imagem de compartilhamento de Vanderlan Cardoso.'};

  const withShare=renderSenator(shell,senator,SITE,{width:300,height:400},share);
  assert.equal(meta(withShare,'og:image'),share.url);
  assert.equal(meta(withShare,'og:image:width'),'1200');
  assert.equal(meta(withShare,'og:image:height'),'630');
  assert.equal(meta(withShare,'og:image:type'),'image/jpeg');
  assert.equal(meta(withShare,'og:image:alt'),share.alt);
  assert.equal(meta(withShare,'twitter:card'),'summary_large_image');
  assert.equal(meta(withShare,'twitter:image'),share.url);
  assert.equal(meta(withShare,'twitter:image:alt'),share.alt);
  const ld=JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(withShare)![1]);
  assert.equal(ld.image,`${SITE}/senadores/portraits/5899.jpg`);

  const withoutShare=renderSenator(shell,senator,SITE,{width:300,height:400});
  assert.equal(withoutShare,renderSenator(shell,senator,SITE,{width:300,height:400},null));
  assert.equal(meta(withoutShare,'og:image'),`${SITE}/senadores/portraits/5899.jpg`);
  assert.equal(meta(withoutShare,'og:image:width'),'300');
  assert.equal(meta(withoutShare,'og:image:height'),'400');
  assert.equal(meta(withoutShare,'og:image:type'),undefined);
  assert.equal(meta(withoutShare,'twitter:card'),'summary');

  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-sen-prerender-share-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    const period={year:'2025',coverage:[0],minMonths:1};
    const shareMap=new Map([[5899,{name:'5899-abcdef123456',alt:share.alt}]]);
    await writePrerendered(dir,'pub1',[],period,resolveOptions({siteUrl:SITE}),new Map(),[],[senator,other],[],undefined,shareMap);
    const html5899=await fs.readFile(path.join(dir,'senador','5899-vanderlan-cardoso.html'),'utf8');
    assert.equal(meta(html5899,'og:image'),share.url);
    assert.equal(meta(html5899,'og:image:width'),'1200');
    assert.equal(meta(html5899,'og:image:height'),'630');
    assert.equal(meta(html5899,'twitter:card'),'summary_large_image');
    const html5917=await fs.readFile(path.join(dir,'senador','5917-fernando-dueire.html'),'utf8');
    assert.equal(meta(html5917,'og:image'),`${SITE}/share-default.jpg`);
    assert.equal(meta(html5917,'twitter:card'),'summary_large_image');
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('senator profile shows "Baixar imagem", fetches nothing until click, downloads the square image and toasts on failure',async()=>{
  const requests:string[]=[];
  let shareStatus=200;
  let shareBody:unknown={5899:'5899-abcdef123456'};
  const app=bootAppJs({
    senators:true,
    fetchImpl:async url=>{
      requests.push(url);
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>VALID_SENATORS_YEAR};
      if(url==='/senadores/share/index.json')return {ok:shareStatus===200,status:shareStatus,json:async()=>shareBody};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  app.clareia.openRoute({type:'senador',id:'5899',slug:'vanderlan-cardoso'});
  await flush();
  assert.match(app.elements['#detail-body'].innerHTML,/class="outline-button" data-action="senator-share-image" data-senator-id="5899">Baixar imagem<\/button>/);
  assert.equal(requests.includes('/senadores/share/index.json'),false,'nothing fetched until click');

  const clickDownload=(senatorId:string)=>{
    const target={tagName:'BUTTON',dataset:{action:'senator-share-image',senatorId},closest(sel:string){return sel.includes('[data-action]')?target:null;}};
    app.fireDoc('click',{target,preventDefault(){}});
  };
  clickDownload('5899');
  await flush();
  assert.equal(requests.filter(u=>u==='/senadores/share/index.json').length,1);
  assert.deepEqual(app.downloads,[{href:'/senadores/share/5899-abcdef123456-square.jpg',download:'clareia-senador-5899.jpg'}]);
  assert.equal(app.elements['#toast'].textContent,'Imagem para compartilhar preparada.');

  shareStatus=404;
  clickDownload('5899');
  await flush();
  assert.equal(app.downloads.length,1);
  assert.equal(app.elements['#toast'].textContent,'Imagem indisponível agora.');

  shareStatus=200;shareBody={};
  clickDownload('5899');
  await flush();
  assert.equal(app.downloads.length,1);
  assert.equal(app.elements['#toast'].textContent,'Imagem indisponível agora.');
});

test('renderSenator renders yearly totals, top types, escaped suppliers, monthly table and keeps head and empty-type note unchanged',()=>{
  const base:Senator={
    senatorId:5899,
    year:2025,
    name:'Vanderlan Cardoso',
    totalCents:913383,
    records:3,
    months:[{month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'}],
    review:{'empty-type':2,'kept-company':0,withheld:0,'possible-duplicate':0},
    collectedAt:'2026-11-26T12:00:00Z',
  };
  const rich:Senator={
    ...base,
    years:[{year:2024,totalCents:500000,records:1},{year:2025,totalCents:913383,records:3}],
    byType:{
      'Aluguel de imóveis':400000,
      'Passagens':200000,
      'Divulgação':150000,
      'Combustível':100000,
      'Escritório':50000,
      'Correios':13383,
    },
    suppliers:{
      '<script>alert(1)</script>':400000,
      'Fornecedor pessoa física':200000,
      'Empresa C':150000,
      'Empresa D':100000,
      'Empresa E':50000,
      'Empresa F':13383,
    },
    byMonth:{
      '10':{'Passagens':200000},
      '1':{'Aluguel de imóveis':400000,'Escritório':50000},
      '2':{'Divulgação':150000,'Combustível':100000,'Correios':13383},
    },
  };
  const plainHtml=renderSenator(shell,base,SITE);
  const html=renderSenator(shell,rich,SITE);
  const headOf=(doc:string)=>/^[\s\S]*?<\/head>/.exec(doc)?.[0]??'';

  assert.equal(headOf(html),headOf(plainHtml));
  assert.equal(html.match(/rel="canonical"/g)?.length,1);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/senador/5899-vanderlan-cardoso">`));
  assert.equal(html.match(/<noscript>Ative/g)?.length,1);
  assert.ok(html.includes('2 lançamentos sem tipo de despesa ficam fora dos totais.'));
  assert.ok(html.includes('<h2>Despesas por ano</h2><ul><li>2025: R$\u00a09.133,83 (3 registros)</li><li>2024: R$\u00a05.000,00 (1 registro)</li></ul>'));
  assert.ok(html.includes('<li>Aluguel de imóveis: R$\u00a04.000,00</li>'));
  assert.ok(html.includes('<li>Escritório: R$\u00a0500,00</li>'));
  assert.ok(!html.includes('Correios'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('<li>&lt;script&gt;alert(1)&lt;/script&gt;: R$\u00a04.000,00</li>'));
  assert.ok(html.includes('<li>Fornecedor pessoa física: R$\u00a02.000,00</li>'));
  assert.ok(!html.includes('Empresa F'));
  assert.ok(html.includes('<table><caption>Despesas mensais em 2025</caption><thead><tr><th scope="col">Mês</th><th scope="col">Valor</th></tr></thead><tbody><tr><th scope="row">Janeiro</th><td>R$\u00a04.500,00</td></tr><tr><th scope="row">Fevereiro</th><td>R$\u00a02.633,83</td></tr><tr><th scope="row">Outubro</th><td>R$\u00a02.000,00</td></tr></tbody><tfoot><tr><th scope="row">Total</th><td>R$\u00a09.133,83</td></tr></tfoot></table>'));
  assert.ok(html.includes('<a href="/?casa=senado">Senadores no Clareia</a>'));
  assert.ok(html.includes('<a href="/">Clareia: início</a>'));
  assert.equal(scanCpfs(html,new Set()),0);
});

test('real/app.js renders deputy partyBefore on cards and profile, keeps partyNote and partyInReview unchanged, and sorts senator months',async()=>{
  const app=bootAppJs({
    senators:true,
    deputyOverrides:[
      {party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP'},
      {party:'Partido em revisão',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:true,lastConfirmedParty:'PT'},
    ],
    fetchImpl:async url=>{
      if(url==='/senadores/index.json')return {ok:true,json:async()=>VALID_SENATORS_INDEX};
      if(url==='/senadores/2025.json')return {ok:true,json:async()=>({
        ...VALID_SENATORS_YEAR,
        senators:[{
          ...VALID_SENATORS_YEAR.senators[0],
          months:[
            {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
            {month:3,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
            {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
          ],
        }],
      })};
      return {ok:false,status:404,json:async()=>({})};
    },
  });
  const homeHtml=app.elements['#app'].innerHTML;
  assert.match(homeHtml,/SP · <button type="button" class="party-detail-toggle" data-action="toggle-party" aria-expanded="false" aria-controls="party-detail-\d+">PP<\/button><span class="party-detail-text" id="party-detail-\d+" hidden> Era UNIÃO até mar\/2026\. Agora PP\.<\/span>/);
  assert.ok(!homeHtml.includes('antes UNIÃO'));
  assert.ok(homeHtml.includes('RJ · PT (último confirmado)'));
  assert.ok(!homeHtml.includes('PT (último confirmado) (antes'));

  app.clareia.openRoute({type:'deputado',id:'1',slug:'ana-souza'});
  await flush();
  assert.match(app.elements['#detail-body'].innerHTML,/Deputado\(a\) federal • SP · <button [^>]*>PP<\/button><span [^>]*> Era UNIÃO até mar\/2026\. Agora PP\.<\/span>/);
  app.clareia.openRoute({type:'deputado',id:'2',slug:'bruno-lima'});
  await flush();
  assert.ok(app.elements['#detail-body'].innerHTML.includes('Deputado(a) federal • RJ · Partido em revisão'));
  assert.ok(!app.elements['#detail-body'].innerHTML.includes('antes UNIÃO'));

  const withNote=bootAppJs({
    deputyOverrides:[{party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:'partido dos eventos da legislatura'}],
  });
  assert.ok(withNote.elements['#app'].innerHTML.includes('SP · PP (partido dos eventos da legislatura)'));
  assert.ok(!withNote.elements['#app'].innerHTML.includes('antes UNIÃO'));

  app.clickHouse('senado');
  await flush();
  assert.match(app.elements['#rank-slot'].innerHTML,/Senador\(a\) · <button [^>]*aria-expanded="false"[^>]*>MDB<\/button><span [^>]*> Era PSD até mar\/2025\. Agora MDB\.<\/span> · GO/);
  app.clareia.openRoute({type:'senador',id:'5899',slug:'vanderlan-cardoso'});
  await flush();
  assert.match(app.elements['#detail-body'].innerHTML,/Senador\(a\) · <button [^>]*>MDB<\/button><span [^>]*> Era PSD até mar\/2025\. Agora MDB\.<\/span> · GO/);
});
