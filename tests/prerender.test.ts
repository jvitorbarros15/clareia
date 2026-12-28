import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openDB} from '../src/store.ts';
import {publishDomain,recordDomainAudit} from '../src/publications.ts';
import {buildSite} from '../src/build-site.ts';
import {createApp} from '../src/app.ts';
import {canonical,hash,snapshotId} from '../src/model.ts';
import type {Expense,Snapshot} from '../src/model.ts';
import {TOTAL_LABELS,attendanceReport} from '../src/attendance.ts';
import type {AttendancePage} from '../src/attendance.ts';
import {buildSiteAttendance} from '../src/attendance-site.ts';
import {billsReport} from '../src/bills.ts';
import type {Bill} from '../src/bills.ts';
import {buildBillsVersion,storeBillsVersion} from '../src/bills-publication.ts';
import {votesReport} from '../src/votes.ts';
import type {Ballot,Vote} from '../src/votes.ts';
import {buildVotesVersion,storeVotesVersion} from '../src/votes-publication.ts';
import {buildPeopleCoverage,storePeopleCoverage} from '../src/people-publication.ts';
import type {TemporalReport} from '../src/people-temporal.ts';
import type {CrosscheckReport} from '../src/people-legacy.ts';
import {partyFieldsOf} from '../src/site-summary.ts';
import {FIXED_PAGES,deputiesOf,loadStaticPages,partyText,writePrerendered,writeStaticPages,UFS,deputyDescription,deputyPath,inState,jpegSize,renderDeputy,renderEmbedState,renderHome,renderImprensa,renderState,renderVote,renderVotesIndex,resolveOptions,robotsTxt,safeVoteId,sitemapXml,slugOf,stateDescription} from '../src/prerender.ts';
import type {Deputy,DeputyContent,PartyVote,Period,Senator} from '../src/prerender.ts';
import {loadSpec} from '../src/api-docs.ts';
import {DISCLAIMER,FORMATS,shareFactOf} from '../src/share-facts.ts';
import type {Renderer} from '../src/share-images.ts';

const shell=await fs.readFile(path.join(import.meta.dirname,'..','real','index.html'),'utf8');
const period:Period={year:'2025',coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6};
const SITE='https://example.test';
const normal:Deputy={id:100,name:'Maria da Silva',uf:'SP',ufNote:null,party:'PL (atual)',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,sourceUrl:'https://www.camara.leg.br/deputados/100',exercisedMonths:12,noExercise:false,comparable:true,heldMonths:[],exerciseReviewMonths:[],cents:123456789,hasCells:true,projects:7};
const meta=(html:string,key:string)=>new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)">`).exec(html)?.[1];

test('slugs follow the rule of real/app.js',()=>{
  assert.equal(slugOf('José D\'Ávila Filho'),'jose-d-avila-filho');
  assert.equal(slugOf('  Ângela --  Çedilha!! '),'angela-cedilha');
  assert.equal(slugOf('<b>X & Y</b>'),'b-x-y-b');
  assert.equal(deputyPath(204,'Zé Trovão'),'/deputado/204-ze-trovao');
  assert.equal(deputyPath(5,'???'),'/deputado/5-');
});
test('canonical and og:url use the same path as the app',()=>{
  const html=renderDeputy(shell,{...normal,id:204,name:'Zé Trovão'},period,SITE,null);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/deputado/204-ze-trovao">`));
  assert.equal(meta(html,'og:url'),`${SITE}/deputado/204-ze-trovao`);
});
test('every field from data is escaped',()=>{
  const evil:Deputy={...normal,name:'A<script>"&\'B',sourceUrl:'https://x.test/?a="1"&b=<2>'};
  const html=renderDeputy(shell,evil,period,SITE,{url:`${SITE}/data/p/portraits/1.jpg?a="&`,width:10,height:20});
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('<title>A&lt;script&gt;&quot;&amp;&#39;B (PL (atual)-SP): gastos | Clareia</title>'));
  assert.equal(meta(html,'og:title'),'A&lt;script&gt;&quot;&amp;&#39;B (PL (atual)-SP): gastos | Clareia');
  assert.ok(meta(html,'og:image:alt')!.includes('A&lt;script&gt;&quot;&amp;&#39;B'));
  assert.ok(meta(html,'og:image')!.includes('&quot;&amp;'));
  assert.ok(html.includes('<h1>A&lt;script&gt;&quot;&amp;&#39;B</h1>'));
  assert.ok(html.includes('href="https://x.test/?a=&quot;1&quot;&amp;b=&lt;2&gt;"'));
  assert.equal(html.match(/<head>/g)?.length,1);
  const noHttps=renderDeputy(shell,{...normal,sourceUrl:'javascript:alert(1)'},period,SITE,null);
  assert.ok(!noHttps.includes('javascript:'));
});
test('a normal deputy gets a factual description',()=>{
  assert.equal(deputyDescription(normal,period),`Deputado(a) federal · SP · PL (atual). Despesas no recorte (Jan–Dez 2025): R$ 1.234.567,89. Projetos como proponente: 7. Dados oficiais da Câmara dos Deputados.`);
});
test('partial, short exercise and no exercise use the app wording',()=>{
  const partial=deputyDescription({...normal,heldMonths:[2]},period);
  assert.ok(partial.includes('Total parcial: março de 2025 está em revisão e fora da soma. Não entra em rankings nem comparações.'));
  assert.ok(deputyDescription({...normal,heldMonths:[2,3]},period).includes('Total parcial: 2 meses em revisão e fora da soma.'));
  assert.ok(deputyDescription({...normal,heldMonths:[2],hasCells:false,cents:0},period).includes('Despesas no recorte (Jan–Dez 2025): Em revisão.'));
  assert.ok(deputyDescription({...normal,exercisedMonths:4},period).includes('Exerceu o mandato em 4 de 12 meses do recorte. Rankings e comparações incluem quem exerceu pelo menos 6 meses.'));
  const none=deputyDescription({...normal,noExercise:true,cents:0,projects:null},period);
  assert.ok(none.includes('Sem exercício confirmado em 2025.'));
  assert.ok(!none.includes('R$')&&!none.includes('Projetos'));
});
test('an exercise review month names the dispute and never says Exerceu o mandato',()=>{
  const one=deputyDescription({...normal,exercisedMonths:4,exerciseReviewMonths:[2],comparable:false},period);
  assert.ok(one.includes('Exercício em revisão: março de 2025, as fontes oficiais divergem sobre o mandato. Não entra em rankings nem comparações.'));
  assert.ok(!one.includes('Exerceu o mandato'));
  const many=deputyDescription({...normal,exerciseReviewMonths:[2,3],comparable:false},period);
  assert.ok(many.includes('Exercício em revisão: 2 meses do recorte, as fontes oficiais divergem sobre o mandato.'));
  assert.ok(deputyDescription({...normal,heldMonths:[1],exerciseReviewMonths:[2],comparable:false},period).includes('Total parcial: fevereiro de 2025'));
});
test('a party under review gives the last confirmed party or none',()=>{
  const review={...normal,party:'Partido em revisão',partyInReview:true};
  assert.ok(deputyDescription({...review,lastConfirmedParty:'PT'},period).startsWith('Deputado(a) federal · SP · PT (último confirmado).'));
  const without=deputyDescription(review,period);
  assert.ok(without.startsWith('Deputado(a) federal · SP.'));
  assert.ok(!without.includes('revisão'));
  assert.ok(deputyDescription({...normal,party:'Partido indisponível'},period).startsWith('Deputado(a) federal · SP.'));
  assert.ok(deputyDescription({...normal,party:null,uf:null},period).startsWith('Deputado(a) federal.'));
});
test('without a portrait the page uses the site icon and no portrait tags',()=>{
  const html=renderDeputy(shell,normal,period,SITE,null);
  assert.equal(meta(html,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal(meta(html,'og:image:alt'),'Clareia: quanto gastam deputados e senadores com a cota parlamentar');
  const withPortrait=renderDeputy(shell,normal,period,SITE,{url:`${SITE}/data/p/portraits/100.jpg`,width:300,height:400});
  assert.equal(meta(withPortrait,'og:image'),`${SITE}/data/p/portraits/100.jpg`);
  assert.equal(meta(withPortrait,'og:image:width'),'300');
  assert.equal(meta(withPortrait,'og:image:height'),'400');
  assert.equal(meta(withPortrait,'og:type'),'profile');
  assert.equal(meta(withPortrait,'og:locale'),'pt_BR');
  assert.equal(meta(withPortrait,'twitter:card'),'summary');
  assert.equal(meta(withPortrait,'description'),meta(withPortrait,'og:description'));
  assert.ok(withPortrait.includes('<main id="main" class="boot-content"><h1>Maria da Silva</h1>'));
  assert.ok(withPortrait.includes('href="https://www.camara.leg.br/deputados/100"'));
});
test('state pages are factual and cover all 27 UFs',()=>{
  const list:Deputy[]=[normal,{...normal,id:101,cents:1000,heldMonths:[1]},{...normal,id:102,uf:'BA'},{...normal,id:103,noExercise:true,cents:0}];
  assert.equal(inState(list,'SP').length,2);
  assert.equal(stateDescription('SP',list,period),`São Paulo: 2 deputados neste recorte. Cota total em Jan–Dez 2025: R$ 1.234.577,89 (valor exato). Inclui 1 deputado com total parcial; meses em revisão ficam fora da soma. Dados oficiais da Câmara dos Deputados.`);
  assert.match(stateDescription('SP',[{...normal,ufNote:'UF dos eventos da legislatura'}],period),/Inclui 1 deputado com UF não confirmada mês a mês\./);
  assert.equal(stateDescription('AC',list,period),'Acre: nenhum deputado neste recorte. Indisponível não significa zero.');
  assert.equal(Object.keys(UFS).length,27);
  const html=renderState(shell,'SP',list,period,SITE);
  assert.ok(html.includes('<title>Deputados federais de São Paulo: gastos da cota | Clareia</title>'));
  assert.equal(meta(html,'og:url'),`${SITE}/estado/SP`);
  assert.equal(meta(html,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal(meta(html,'twitter:card'),'summary_large_image');
  const share={url:`${SITE}/estado/share/SP-abcdef123456.jpg`,alt:'Cota parlamentar de São Paulo'};
  const withShare=renderState(shell,'SP',list,period,SITE,share);
  assert.equal(meta(withShare,'og:image'),share.url);
  assert.equal(meta(withShare,'og:image:alt'),share.alt);
  assert.equal(meta(withShare,'og:image:width'),'1200');
  assert.equal(meta(withShare,'og:image:height'),'630');
  assert.equal(meta(withShare,'twitter:card'),'summary_large_image');
});
test('the embed sums confirmed ceiling use in the state and shows the full state total',()=>{
  const counted={month:1,uf:'SP',expenseCents:10000,ceilingCents:40000,records:1};
  const use={status:'ok' as const,counted:[counted],excluded:[],outside:[],expenseCents:10000,ceilingCents:40000,tenths:250};
  const first={...normal,cents:15000,use};
  const secondMonth={...counted,expenseCents:20000,ceilingCents:50000};
  const second={...normal,id:101,cents:25000,use:{...use,counted:[secondMonth],expenseCents:20000,ceilingCents:50000,tenths:400}};
  const html=renderEmbedState('SP',[first,second,{...first,uf:'BA'},{...first,noExercise:true}],period,'pub<1');
  for(const expected of [
    '<h1>São Paulo</h1>',
    '<p>Total: R$ 400,00</p>',
    '<p>Percentual do teto: 33,3% (R$ 300,00 de R$ 900,00 de teto)</p>',
    '<p>Período: Jan–Dez 2025 · Dados até dezembro de 2025 · data de coleta não informada</p>',
    '<p>Versão dos dados: pub&lt;1</p>',
    'Dados oficiais da Câmara dos Deputados. Indisponível não significa zero. Gastar abaixo do teto, por si só, não indica regularidade nem irregularidade.',
    '<meta name="robots" content="noindex">',
    '<a href="https://clareia.org/estado/SP" target="_blank" rel="noopener noreferrer">Ver no Clareia</a>',
  ])assert.ok(html.includes(expected),expected);
  assert.doesNotMatch(html,/<script/i);
  assert.ok(!html.includes('pub<1'));

  const excluded=renderEmbedState('SP',[{...first,heldMonths:[1],ufNote:'UF dos eventos',use:{...use,excluded:[{month:2,reason:'held'}]}}],period,'pub1');
  assert.ok(excluded.includes('<p>Percentual do teto: 25,0% (R$ 100,00 de R$ 400,00 de teto)</p>'));
  assert.ok(excluded.includes('<p>Meses parciais, em revisão e sem teto confirmado ficam fora do percentual. Por isso, o valor usado no percentual pode diferir do total.</p>'));
  assert.ok(excluded.includes('Inclui 1 deputado com total parcial; meses em revisão ficam fora da soma.'));
  assert.ok(excluded.includes('Inclui 1 deputado com UF não confirmada mês a mês.'));

  for(const deputy of [
    {...second,use:{status:'unconfirmed' as const,counted:[],excluded:[],outside:[],missing:[1]}},
    {...second,use:{...second.use,counted:[counted,{...counted,month:2,uf:'RJ'}],expenseCents:20000,ceilingCents:80000,tenths:250}},
  ]){
    const unavailable=renderEmbedState('SP',[first,deputy],period,'pub1');
    assert.ok(unavailable.includes('<p>Total: R$ 400,00</p>'));
    assert.ok(unavailable.includes('<p>Percentual do teto: indisponível</p>'));
    assert.ok(!unavailable.includes('0%'));
  }
  const empty=renderEmbedState('AC',[first],period,'pub1');
  assert.ok(empty.includes('<p>Total: indisponível</p>'));
  assert.ok(empty.includes('<p>Percentual do teto: indisponível</p>'));
  assert.doesNotMatch(empty,/R\$|0%/);
});
test('the embed escapes the state name',()=>{
  const name=UFS.SP;
  UFS.SP='São <script>';
  try{
    const html=renderEmbedState('SP',[],period,'pub1');
    assert.ok(html.includes('<h1>São &lt;script&gt;</h1>'));
    assert.doesNotMatch(html,/<script/i);
  }finally{UFS.SP=name;}
});
test('prerendering writes every embed and omits them from the sitemap and robots.txt',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-embed-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    await writePrerendered(dir,'pub1',[normal],period,resolveOptions({siteUrl:SITE,sitemap:true}));
    const embedDir=path.join(dir,'embed','estado');
    assert.deepEqual((await fs.readdir(embedDir)).sort(),Object.keys(UFS).sort().map(uf=>`${uf}.html`));
    assert.equal(await fs.readFile(path.join(embedDir,'SP.html'),'utf8'),renderEmbedState('SP',[normal],period,'pub1'));
    for(const file of ['sitemap.xml','robots.txt'])assert.ok(!(await fs.readFile(path.join(dir,file),'utf8')).includes('/embed/'));
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('prerendering writes a deterministic slug map even without a sitemap',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-slugs-'));
  const extra={deputies:[{...normal,id:7,name:'Zé & Cia'}],period:{...period,year:'2024'}};
  const senator:Senator={
    senatorId:5899,year:2025,name:'  João   Silva  ',totalCents:0,records:0,months:[],
    review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
  };
  const senators=[senator,{...senator,senatorId:12,name:'Ana Luz'},{...senator,senatorId:42,name:null}];
  try{
    const builds=[];
    for(const sitemap of [false,true]){
      const out=path.join(dir,String(sitemap));
      await fs.mkdir(out);
      await fs.writeFile(path.join(out,'index.html'),shell);
      await writePrerendered(out,'pub1',[normal],period,resolveOptions({siteUrl:SITE,sitemap}),new Map(),[extra],senators);
      builds.push(await fs.readFile(path.join(out,'slugs.json')));
    }
    assert.equal(builds[0].toString(),'{"deputado":{"7":"ze-cia","100":"maria-da-silva"},"senador":{"12":"ana-luz","5899":"joao-silva"}}\n');
    assert.deepEqual(builds[1],builds[0]);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('section pages have canonical metadata and appear immediately after home in the sitemap',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-sections-'));
  const pages=[
    ['rankings','Rankings: quem mais e quem menos gastou na Câmara','Rankings de gastos dos deputados','Quem mais e quem menos gastou da cota parlamentar, por ano e por estado, com dados oficiais da Câmara.'],
    ['presenca','Faltas dos deputados no plenário da Câmara','Presença no plenário','Faltas sem justificativa dos deputados em sessões deliberativas do plenário, com dados oficiais da Câmara.'],
  ];
  try{
    for(const hasAttendance of [false,true]){
      const out=path.join(dir,String(hasAttendance));
      await fs.mkdir(out);
      await fs.writeFile(path.join(out,'index.html'),shell);
      await writePrerendered(out,'pub1',[],period,resolveOptions({siteUrl:SITE,sitemap:true}),undefined,[],[],[],undefined,undefined,hasAttendance);
      const xml=await fs.readFile(path.join(out,'sitemap.xml'),'utf8');
      const urls=Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g),match=>match[1]);
      const published=hasAttendance?pages:pages.slice(0,1);
      assert.deepEqual(urls.slice(0,published.length+1),[SITE+'/',...published.map(([kind])=>`${SITE}/${kind}`)]);
      for(const [kind,title,heading,description] of published){
        const html=await fs.readFile(path.join(out,`${kind}.html`),'utf8');
        assert.ok(html.includes(`<title>${title} | Clareia</title>`));
        assert.equal(meta(html,'description'),description);
        assert.ok(html.includes(`<link rel="canonical" href="${SITE}/${kind}">`));
        assert.ok(html.includes(`<main id="main" class="boot-content"><h1>${heading}</h1><p>${description}</p><p><a href="/">Clareia: início</a></p></main>`));
        assert.ok(html.includes('<noscript>Ative o JavaScript para explorar os dados.</noscript>'));
      }
      if(!hasAttendance){
        assert.ok(!urls.includes(SITE+'/presenca'));
        await assert.rejects(fs.access(path.join(out,'presenca.html')),{code:'ENOENT'});
      }
    }
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('the home page gets canonical and og tags and keeps its own title',()=>{
  const html=renderHome(shell,SITE);
  assert.ok(html.includes('<title>Clareia: gastos, faltas e votos dos deputados federais</title>'));
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/">`));
  assert.equal(meta(html,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal(meta(html,'og:description'),meta(html,'description'));
});
const jsonLd=(html:string)=>{const m=/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(html);return m?JSON.parse(m[1]):null;};
test('without JavaScript the home links every state and the fixed pages, under one h1',()=>{
  const html=renderHome(shell,SITE);
  const noscript=/<main id="main" class="boot-content">[\s\S]*?<\/main>/.exec(html)![0];
  assert.equal(html.match(/<h1>/g)?.length,1);
  assert.ok(!html.includes('Carregando dados oficiais'));
  assert.ok(html.includes('<noscript>Ative o JavaScript para explorar os dados.</noscript>'));
  for(const uf of Object.keys(UFS))assert.ok(noscript.includes(`<a href="/estado/${uf}">${UFS[uf]}</a>`),uf);
  for(const route of ['sobre','metodologia','dados-abertos','correcoes','apoie','imprensa'])assert.ok(noscript.includes(`href="/${route}"`),route);
  assert.ok(!noscript.includes('href="/api"'),'the API is not public, so the home does not link it');
});
test('a state page links its deputies by name and a deputy page links its state',()=>{
  const list:Deputy[]=[{...normal,id:2,name:'Zé <b>'},normal,{...normal,id:3,uf:'BA'},{...normal,id:4,noExercise:true}];
  const sp=renderState(shell,'SP',list,period,SITE);
  assert.ok(sp.indexOf('href="/deputado/100-maria-da-silva">Maria da Silva</a>')<sp.indexOf('href="/deputado/2-ze-b">Zé &lt;b&gt;</a>'));
  assert.ok(!sp.includes('/deputado/3-')&&!sp.includes('/deputado/4-'));
  assert.ok(sp.includes('<a href="/">'));
  const deputy=renderDeputy(shell,normal,period,SITE,null);
  assert.ok(deputy.includes('<a href="/estado/SP">Deputados de São Paulo</a>'));
  assert.ok(!renderDeputy(shell,{...normal,uf:null},period,SITE,null).includes('/estado/'));
});
test('a state lists all eight deputies in name order with amounts or review wording',()=>{
  const people:Deputy[]=[
    {...normal,id:8,name:'Zélia',cents:800},
    {...normal,id:7,name:'Fábio',cents:700,heldMonths:[1],hasCells:false},
    {...normal,id:6,name:'Eva',cents:600,heldMonths:[1]},
    {...normal,id:5,name:'Davi',cents:500},
    {...normal,id:4,name:'Caio',cents:400},
    {...normal,id:3,name:'Bruna',cents:300},
    {...normal,id:2,name:'Ângela',cents:200},
    {...normal,id:1,name:'Ana<script>"&\'',cents:100},
  ];
  const html=renderState(shell,'SP',people,period,SITE);
  assert.deepEqual(html.match(/<li><a href="\/deputado\/[^<]+<\/a>: [^<]+<\/li>/g),[
    '<li><a href="/deputado/1-ana-script">Ana&lt;script&gt;&quot;&amp;&#39;</a>: R$\u00a01,00</li>',
    '<li><a href="/deputado/2-angela">Ângela</a>: R$\u00a02,00</li>',
    '<li><a href="/deputado/3-bruna">Bruna</a>: R$\u00a03,00</li>',
    '<li><a href="/deputado/4-caio">Caio</a>: R$\u00a04,00</li>',
    '<li><a href="/deputado/5-davi">Davi</a>: R$\u00a05,00</li>',
    '<li><a href="/deputado/6-eva">Eva</a>: R$\u00a06,00 (total parcial)</li>',
    '<li><a href="/deputado/7-fabio">Fábio</a>: Em revisão</li>',
    '<li><a href="/deputado/8-zelia">Zélia</a>: R$\u00a08,00</li>',
  ]);
  assert.doesNotMatch(html,/<script>"&'|Principais categorias de despesa/);
});
test('a state sums only its listed deputies’ categories and shows the top five in order',()=>{
  const first={...normal,categories:[
    {category:'Viagens',cents:500},{category:'Zeladoria',cents:400},{category:'Água',cents:400},
    {category:'Material<script>"&\'',cents:300},{category:'Correios',cents:200},{category:'Combustível',cents:100},
  ]};
  const otherCategories=[{category:'Fora da lista',cents:10000}];
  const html=renderState(shell,'SP',[
    first,
    {...normal,id:101,categories:[{category:'Viagens',cents:50}]},
    {...normal,id:102,uf:'BA',categories:otherCategories},
    {...normal,id:103,noExercise:true,categories:otherCategories},
  ],period,SITE);
  const categories=/<\/ul><h2>Principais categorias de despesa<\/h2><ul>(.*?)<\/ul>/.exec(html)?.[1];
  assert.deepEqual(categories?.match(/<li>.*?<\/li>/g),[
    '<li>Viagens: R$\u00a05,50</li>',
    '<li>Água: R$\u00a04,00</li>',
    '<li>Zeladoria: R$\u00a04,00</li>',
    '<li>Material&lt;script&gt;&quot;&amp;&#39;: R$\u00a03,00</li>',
    '<li>Correios: R$\u00a02,00</li>',
  ]);
  assert.doesNotMatch(html,/<script>"&'/);
});
test('an empty state keeps its description and omits both lists',()=>{
  const html=renderState(shell,'RN',[{...normal,categories:[{category:'Viagens',cents:100}]}],period,SITE);
  const noscript=/<main id="main" class="boot-content">(.*?)<\/main>/.exec(html)?.[1]??'';
  assert.match(noscript,/<p>Rio Grande do Norte: nenhum deputado neste recorte\. Indisponível não significa zero\.<\/p>/);
  assert.doesNotMatch(noscript,/<h2>|<ul>/);
});
test('deputiesOf accepts a summary person without categories',()=>{
  const input={
    ids:[1],people:[],
    summary:{people:[{id:1,heldMonths:[]}],coverageId:null,ceiling:null},
    suppliers:{people:{}},
  } as unknown as Parameters<typeof deputiesOf>[0];
  assert.deepEqual(deputiesOf(input)[0].categories,[]);
});
test('structured data names the site on the home and the deputy as a Person, escaped',()=>{
  const home=jsonLd(renderHome(shell,SITE));
  assert.deepEqual(home['@graph'].map((n:{'@type':string})=>n['@type']),['WebSite','Organization']);
  assert.equal(home['@graph'][0].url,`${SITE}/`);
  const html=renderDeputy(shell,{...normal,name:'A</script><b>'},period,SITE,{url:`${SITE}/data/p/portraits/100.jpg`,width:300,height:400});
  assert.ok(!html.includes('</script><b>'));
  const person=jsonLd(html);
  assert.equal(person['@type'],'Person');
  assert.equal(person.name,'A</script><b>');
  assert.equal(person.jobTitle,'Deputado(a) federal');
  assert.equal(person.url,`${SITE}/deputado/100-a-script-b`);
  assert.equal(person.image,`${SITE}/data/p/portraits/100.jpg`);
  assert.deepEqual(person.sameAs,['https://www.camara.leg.br/deputados/100']);
  const bare=jsonLd(renderDeputy(shell,{...normal,sourceUrl:'javascript:x'},period,SITE,null));
  assert.equal(bare.image,undefined);
  assert.equal(bare.sameAs,undefined);
  const social=[{network:'instagram',url:'https://www.instagram.com/a'}];
  assert.deepEqual(jsonLd(renderDeputy(shell,{...normal,social},period,SITE,null)).sameAs,['https://www.camara.leg.br/deputados/100','https://www.instagram.com/a']);
  assert.deepEqual(jsonLd(renderDeputy(shell,{...normal,sourceUrl:'javascript:x',social},period,SITE,null)).sameAs,['https://www.instagram.com/a']);
});
test('a shell that already carries page tags is refused',()=>{
  const home=renderHome(shell,SITE);
  assert.throws(()=>renderHome(home,SITE),/já tem canonical/);
  assert.throws(()=>renderDeputy(home,normal,period,SITE,null),/já tem canonical/);
});
test('a replacement name with dollar signs is not interpreted',()=>{
  const html=renderDeputy(shell,{...normal,name:'A $& $1 B'},period,SITE,null);
  assert.ok(html.includes('<title>A $&amp; $1 B (PL (atual)-SP): gastos | Clareia</title>'));
});
test('sitemap and noindex are exclusive and drive robots.txt',()=>{
  assert.throws(()=>resolveOptions({sitemap:true,noindex:true}),/não podem ser usados juntos/);
  assert.equal(resolveOptions({}).siteUrl,'https://clareia.org');
  assert.equal(robotsTxt(resolveOptions({noindex:true})),'User-agent: *\nDisallow: /\n');
  assert.equal(robotsTxt(resolveOptions({sitemap:true,siteUrl:'https://clareia.example/'})),'User-agent: *\nAllow: /\n\nSitemap: https://clareia.example/sitemap.xml\n');
  assert.ok(!robotsTxt(resolveOptions()).includes('Sitemap'));
  assert.throws(()=>resolveOptions({siteUrl:'https://x.test/caminho'}),/origem/);
  assert.throws(()=>resolveOptions({siteUrl:'ftp://x.test'}),/origem/);
  assert.throws(()=>resolveOptions({siteUrl:'nada'}),/inválido/);
  const xml=sitemapXml(SITE,[normal,{...normal,id:7,name:'Zé & Cia'}]);
  assert.equal(xml.match(/<loc>/g)?.length,1+1+7+27+2);
  assert.ok(xml.includes(`<loc>${SITE}/perguntas</loc>`));
  assert.ok(xml.includes(`<loc>${SITE}/metodologia</loc>`));
  assert.ok(xml.includes(`<loc>${SITE}/imprensa</loc>`));
  assert.ok(xml.includes(`<loc>${SITE}/deputado/7-ze-cia</loc>`));
  assert.ok(xml.indexOf('/deputado/7-')<xml.indexOf('/deputado/100-'));
});
test('jpeg size is read from the frame header',()=>{
  const jpeg=Buffer.from([0xff,0xd8,0xff,0xe0,0x00,0x04,0x00,0x00,0xff,0xc0,0x00,0x0b,0x08,0x01,0x90,0x01,0x2c,0x01,0x01,0x11,0x00]);
  assert.deepEqual(jpegSize(jpeg),{width:300,height:400});
  assert.equal(jpegSize(Buffer.from('jpg')),null);
});

function record(cents:number,personId:number,index:number):Expense{
  return {id:`r${personId}-${index}`,personId,year:2025,month:1,category:'TEST',supplier:'Fornecedor',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents,documentCents:cents,disallowedCents:0,source:{url:'https://dadosabertos.camara.leg.br/api/v2/x',sha256:'s',row:index,fetchedAt:'2025-03-01T00:00:00Z'}};
}
function version():Snapshot{
  const records=[record(100,1,0),record(250,2,1)],ids=[1,2];
  const people=[{id:1,name:'Ana <&"> Souza',photo:'x',sourceUrl:'https://www.camara.leg.br/deputados/1',profileFetchedAt:'2025-03-01T00:00:00Z',uf:'SP',party:'PL'},{id:2,name:'Zé Ávila',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/2',profileFetchedAt:'2025-03-01T00:00:00Z',uf:'BA',party:null}];
  const body={metric:'test.metric',scope:{year:2025,months:[1],ids,legislature:57},people,records,collectedAt:'2025-03-01T00:00:00Z',publishedAt:'2025-03-01T00:00:00Z',pages:[],validation:{stablePasses:2,recordCount:2,totalCents:350,independentTotalCents:'350',duplicatePolicy:'x',limitations:[]}};
  return {...body,id:snapshotId(body)};
}
async function tree(root:string,dir=root):Promise<Record<string,string>>{
  const out:Record<string,string>={};
  for(const e of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,e.name);if(e.isDirectory())Object.assign(out,await tree(root,full));else out[path.relative(root,full)]=(await fs.readFile(full)).toString('base64');}
  return out;
}
async function built(options:Parameters<typeof buildSite>[3],task:(dist:string,publicationId:string)=>Promise<void>,shareRenderer?:Renderer){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-prerender-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);await fs.writeFile(path.join(portraits,'1.jpg'),Buffer.from([0xff,0xd8,0xff,0xc0,0x00,0x0b,0x08,0x01,0x90,0x01,0x2c,0x01,0x01,0x11,0x00,0xff,0xd9]));
  try{
    const v=version();await publishDomain(db,'despesas',v);await recordDomainAudit(db,v.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});
    const {publicationId}=await buildSite(db,path.join(dir,'dist'),portraits,options,undefined,shareRenderer);
    await task(path.join(dir,'dist'),publicationId);
  }finally{await db.close();await fs.rm(dir,{recursive:true,force:true});}
}
test('press facts are grouped by UF, sorted by name, escaped and shown with their individual warnings',async()=>{
  const deputies=[normal,{...normal,id:101,name:'Ana <b>&',heldMonths:[0],hasCells:false},
    {...normal,id:102,name:'Bruna',uf:null},{...normal,id:103,name:'Carlos',uf:'',noExercise:true},
    {...normal,id:104,name:'Zé',uf:'BA'}];
  const facts=new Map(deputies.map(p=>[p.id,shareFactOf(p,period)]));
  facts.get(104)!.ceiling='10,0% do teto da cota da BA';
  const {CONTACT_EMAIL}=await loadStaticPages();
  const html=renderImprensa('pub<&',deputies,facts,period,SITE,CONTACT_EMAIL);
  const sections=[...html.matchAll(/<section><h2>([^<]+)<\/h2>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.map(s=>s[1]),['Como citar','Regras de uso','BA — Bahia','SP — São Paulo','Sem UF informada']);
  assert.match(sections[2][2],/Deputado\(a\) federal · BA.*Despesas no recorte.*10,0% do teto da cota da BA/);
  const sp=[...sections[3][2].matchAll(/<li>(.*?)<\/li>/g)].map(m=>m[1]);
  assert.equal(sp.length,2);
  assert.match(sp[0],/<a href="\/deputado\/101-ana-b">Ana &lt;b&gt;&amp;<\/a>/);
  assert.ok(sp[0].includes(`Em revisão</p><p><strong>${DISCLAIMER}</strong>. ${facts.get(101)!.notes[0]}`));
  assert.ok(sp[1].includes(`Maria da Silva</a></h3><p>${facts.get(100)!.context}</p><p>${facts.get(100)!.label}: ${facts.get(100)!.value}</p><p><strong>${DISCLAIMER}</strong>`));
  assert.match(sections[4][2],/Bruna.*Carlos.*Sem exercício confirmado em 2025/);
  assert.ok(html.includes('<code>pub&lt;&amp;</code>'));
  assert.ok(html.includes(`<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`));
  assert.ok(sections[0][2].includes(`Clareia, ${SITE}/imprensa, dados oficiais da Câmara dos Deputados, versão dos dados pub&lt;&amp;, recorte Jan–Dez 2025, acesso em &lt;data&gt;`));
  assert.match(sections[1][2],/href="\/metodologia".*href="\/correcoes"/);
});

for(const shareImages of [true,false])test(`the build serves /imprensa with share images ${shareImages?'on':'off'}`,async()=>{
  const rendered=new Set<string|number>();
  const renderer:Renderer={async render({fact,format}){
    rendered.add(fact.deputyId);
    const {width,height}=FORMATS[format],bytes=Buffer.from([0xff,0xd8,0xff,0xc0,0,11,8,0,0,0,0,1,1,0x11,0,0xff,0xd9]);
    bytes.writeUInt16BE(height,7);
    bytes.writeUInt16BE(width,9);
    return bytes;
  },async close(){}};
  await built({siteUrl:SITE,sitemap:true,shareImages},async(dist,id)=>{
    const server=createApp(dist,0);
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    try{
      const response=await fetch(`http://127.0.0.1:${(server.address() as {port:number}).port}/imprensa`);
      assert.equal(response.status,200);
      const html=await response.text();
      assert.equal(html,await fs.readFile(path.join(dist,'imprensa.html'),'utf8'));
      assert.ok(html.includes('<title>Para a imprensa | Clareia</title>'));
      assert.ok(html.includes('<a href="https://clareiaorg.substack.com" target="_blank" rel="noopener">Resumo semanal por e-mail</a>'));
      assert.ok(html.includes(`<link rel="canonical" href="${SITE}/imprensa">`));
      assert.ok(meta(html,'description'));
      assert.ok(html.includes(`<code>${id}</code>`));
      assert.ok(html.includes('ano padrão do site (2025)'));
      assert.doesNotMatch(html,/<script|<link rel="preload"[^>]*as="(?:script|font)"/);
      assert.equal(html.includes('Os fatos para a imprensa estão indisponíveis nesta versão do site.'),!shareImages);
      const states=[...rendered].filter((x):x is string=>typeof x==='string');
      assert.deepEqual([...rendered].filter(x=>typeof x==='number'),shareImages?[1,2]:[]);
      assert.ok(states.every(uf=>uf in UFS)&&states.length<Object.keys(UFS).length,'only states with deputies get a card');
      assert.equal(states.length>0,shareImages);
      const state=await fs.readFile(path.join(dist,'estado','SP.html'),'utf8');
      if(shareImages)assert.match(meta(state,'og:image')!,/\/estado\/share\/SP-[a-f0-9]{12}\.jpg$/);
      else assert.equal(meta(state,'og:image'),`${SITE}/share-default.jpg`);
      assert.equal(html.includes('Ana &lt;&amp;&quot;&gt; Souza'),shareImages);
      assert.equal(html.includes('Zé Ávila'),shareImages);
      assert.equal(html.includes(DISCLAIMER),shareImages);
    }finally{server.close();}
  },renderer);
});

test('a build writes deputy, state and home pages and rebuilds byte for byte',()=>built({siteUrl:SITE,sitemap:true},async(dist,id)=>{
  const ana=await fs.readFile(path.join(dist,'deputado','1-ana-souza.html'),'utf8');
  assert.ok(ana.includes('<title>Ana &lt;&amp;&quot;&gt; Souza (PL (atual)-SP): gastos | Clareia</title>'));
  assert.equal(meta(ana,'og:image'),`${SITE}/data/${id}/portraits/1.jpg`);
  assert.equal(meta(ana,'og:image:width'),'300');
  assert.equal(meta(ana,'og:image:height'),'400');
  assert.match(ana,/<script defer src="\/view\.js\?v=[0-9a-f]{10}"><\/script>/);
  assert.ok(ana.includes('<h2>Despesas por ano</h2><ul><li>Jan–Jan 2025: R$\u00a01,00</li></ul>'));
  assert.ok(ana.includes('<h2>Principais categorias de despesa</h2><ul><li>TEST: R$\u00a01,00</li></ul>'));
  assert.ok(ana.includes('<h2>Principais fornecedores</h2><ul><li>Nome não exibido pelo Clareia: R$\u00a01,00</li></ul>'));
  assert.ok(ana.includes('<caption>Despesas mensais em 2025</caption>'));
  assert.ok(ana.includes('<tr><th scope="row">Janeiro</th><td>R$\u00a01,00</td></tr>'));
  const home=await fs.readFile(path.join(dist,'index.html'),'utf8'),loader=await fs.readFile(path.join(dist,'data.js'),'utf8');
  for(const asset of ['app','portal']){const url=loader.match(new RegExp(`'(/${asset}\\.js\\?v=[0-9a-f]{10})'`))?.[1];assert.ok(url,asset);assert.ok(home.includes(`<link rel="preload" href="${url}" as="script">`),`${asset} preload matches the loaded URL`);}
  const ze=await fs.readFile(path.join(dist,'deputado','2-ze-avila.html'),'utf8');
  assert.equal(meta(ze,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal((await fs.readdir(path.join(dist,'estado'))).length,27);
  const sp=await fs.readFile(path.join(dist,'estado','SP.html'),'utf8');
  assert.ok(sp.includes('São Paulo: 1 deputado neste recorte.'));
  assert.ok(sp.includes('<h2>Principais categorias de despesa</h2><ul><li>TEST: R$\u00a01,00</li></ul>'));
  assert.ok((await fs.readFile(path.join(dist,'sitemap.xml'),'utf8')).includes(`${SITE}/deputado/2-ze-avila`));
  assert.ok((await fs.readFile(path.join(dist,'robots.txt'),'utf8')).includes(`Sitemap: ${SITE}/sitemap.xml`));
  const server=createApp(dist,0);
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const address=server.address();assert.ok(address&&typeof address!=='string');
    const logo=await fetch(`http://127.0.0.1:${address.port}/partidos/pt.webp`);
    assert.equal(logo.status,200);
    assert.equal(logo.headers.get('content-type'),'image/webp');
    assert.equal(Buffer.from(await logo.arrayBuffer()).toString('ascii',8,12),'WEBP');
  }finally{await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
  for(const file of ['index.html','sobre.html','metodologia.html','api.html','estado/SP.html','deputado/1-ana-souza.html'])assert.equal((await fs.readFile(path.join(dist,file),'utf8')).match(/rel="canonical"/g)?.length,1,file);
  const first=await tree(dist);
  await built({siteUrl:SITE,sitemap:true},async(again)=>{assert.deepEqual(await tree(again),first);});
}));
test('prerender writes party pages and sitemap entries for parties in the default year',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-parties-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    const deputies=[{...normal,party:'PT',name:'Maria & Silva'},{...normal,id:101,party:'S.PART.'}];
    const extras=[{period:{...period,year:'2024'},deputies:[{...normal,id:102,party:'PP'}]}];
    await writePrerendered(dir,'pub1',deputies,period,resolveOptions({siteUrl:SITE,sitemap:true}),undefined,extras);
    assert.deepEqual(await fs.readdir(path.join(dir,'partido')),['pt.html']);
    const html=await fs.readFile(path.join(dir,'partido','pt.html'),'utf8');
    const title='PT (Partido dos Trabalhadores): deputados e gastos | Clareia';
    const description='Partido dos Trabalhadores (PT): 1 deputado, gastos da cota parlamentar somados, quem mais gastou e como o partido votou.';
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}/partido/pt">`));
    assert.equal(meta(html,'description'),description);
    assert.equal(meta(html,'og:title'),title);
    assert.equal(meta(html,'og:url'),`${SITE}/partido/pt`);
    assert.match(html,/<main id="main" class="boot-content">[\s\S]*<a href="\/deputado\/100-maria-silva">Maria &amp; Silva<\/a>/);
    const sitemap=await fs.readFile(path.join(dir,'sitemap.xml'),'utf8');
    assert.ok(sitemap.includes(`<loc>${SITE}/partido/pt</loc>`));
    assert.doesNotMatch(sitemap,/\/partido\/(?:pp|pl|s-part)</);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('a noindex build has no sitemap and disallows everything; both flags together are refused',async()=>{
  await built({noindex:true},async dist=>{
    await assert.rejects(fs.access(path.join(dist,'sitemap.xml')));
    assert.equal(await fs.readFile(path.join(dist,'robots.txt'),'utf8'),'User-agent: *\nDisallow: /\n');
  });
  const db=await openDB(true);
  try{await assert.rejects(buildSite(db,path.join(os.tmpdir(),'never'),os.tmpdir(),{sitemap:true,noindex:true}),/não podem ser usados juntos/);}finally{await db.close();}
});
test('the local server answers a prerendered route with its own page',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-serve-'));
  await fs.mkdir(path.join(dir,'deputado'),{recursive:true});
  await fs.writeFile(path.join(dir,'index.html'),'home');await fs.writeFile(path.join(dir,'deputado','1-ana.html'),'ana');
  const server=createApp(dir,0);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  try{
    assert.equal(await (await fetch(url+'/deputado/1-ana')).text(),'ana');
    assert.equal(await (await fetch(url+'/deputado/2-outro')).text(),'home');
    assert.equal((await fetch(url+'/data/x/nao-existe.json')).status,404);
  }finally{server.close();await fs.rm(dir,{recursive:true,force:true});}
});
test('static pages are prerendered at their own route, with the same meta tags as the other pages',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-static-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    await writeStaticPages(dir,resolveOptions({siteUrl:SITE}));
    for(const route of ['sobre','correcoes','metodologia','apoie']){
      const apoieTitle=route==='apoie';
      const html=await fs.readFile(path.join(dir,route+'.html'),'utf8');
      assert.match(html,apoieTitle?/<title>Apoie o Clareia<\/title>/:/<title>[^<]+ \| Clareia<\/title>/);
      assert.ok(html.includes(`<link rel="canonical" href="${SITE}/${route}">`));
      assert.ok(html.includes(`<meta property="og:url" content="${SITE}/${route}">`));
      assert.match(html,/<meta name="description" content="[^"]+">/);
      assert.ok(html.includes('<main id="main" class="boot-content">'));
      assert.doesNotMatch(/<main id="main" class="boot-content">[\s\S]*?<\/main>/.exec(html)![0],/Ative o JavaScript/,route);
    }
    const apoie=await fs.readFile(path.join(dir,'apoie.html'),'utf8');
    assert.ok(apoie.includes('<title>Apoie o Clareia</title>'));
    assert.ok(apoie.includes('2d7bdf6b-c690-4dbb-be13-1eef6ece48d1'));
    assert.ok(!apoie.includes('@gmail.com'));
    assert.ok(apoie.includes('<a href="/apoie" aria-current="page">Apoie</a>'));
    assert.ok(apoie.includes('data-action="copy-pix"'));
    assert.equal(await fs.readFile(path.join(dir,'corrections.json'),'utf8'),await fs.readFile(path.join(import.meta.dirname,'..','config','corrections.json'),'utf8'));
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('the fixed pages are the same as the menu in real/pages.js',async()=>{
  const nav=(await loadStaticPages()).layout('','','','','');
  assert.deepEqual([...nav.matchAll(/<a href="\/([^"]+)"/g)].map(m=>m[1]).sort(),FIXED_PAGES.map(([route])=>route).sort());
});
test('the corrections page shows the contact address, the placeholder without one, and escapes contact and entries',async()=>{
  const pages=await loadStaticPages();
  assert.equal(pages.CONTACT_EMAIL,'contato@clareia.org');
  assert.ok(pages.pages.correcoes.body([],pages.CONTACT_EMAIL).includes('<a href="mailto:contato@clareia.org">contato@clareia.org</a>'));
  const empty=pages.pages.correcoes.body([],'');
  assert.ok(empty.includes('Canal de correções em configuração.'));
  assert.ok(!empty.includes('mailto:'));
  assert.ok(empty.includes('Nenhuma correção registrada até agora.'));
  assert.ok(empty.includes(pages.POLICY));
  const set=pages.pages.correcoes.body([],'a&"<b>');
  assert.ok(set.includes('href="mailto:a&amp;&quot;&lt;b&gt;"'));
  assert.ok(!set.includes('<b>'));
  const entry=pages.pages.correcoes.body([{date:'2026-11-12',title:'<script>x</script>',detail:'a & b'}],'');
  assert.ok(!entry.includes('<script>'));
  assert.ok(entry.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(entry.includes('<time datetime="2026-11-12">12/11/2026</time>'));
});
test('the about and methodology texts name the project, not a person, and carry no contact address',async()=>{
  const pages=await loadStaticPages();
  const text=[pages.pages.sobre.body(),pages.pages.correcoes.body([],''),pages.pages.metodologia.naoConcluimos,pages.pages.metodologia.privacidade].join(' ');
  assert.ok(text.includes('Projeto Clareia'));
  assert.ok(text.includes('Gasto maior não significa irregularidade'));
  assert.doesNotMatch(text,/[\w.+-]+@[\w-]+\.[\w.]+/);
});

test('a party taken from the events is shown with its note',()=>{
  assert.match(deputyDescription({...normal,party:'PP',partyNote:'partido dos eventos da legislatura'},period),/PP \(partido dos eventos da legislatura\)/);
});

test('partyText shows only the current party; partyNote and partyInReview keep their rules',async()=>{
  const switched:Deputy={...normal,party:'PP',partyBefore:'antes UNIÃO, até mar/2026'};
  assert.equal(partyText(switched),'PP');
  assert.ok(deputyDescription(switched,period).startsWith('Deputado(a) federal · SP · PP.'));
  assert.equal(partyText({...normal,party:'PP'}),'PP');
  assert.equal(partyText({...switched,partyNote:'partido dos eventos da legislatura'}),'PP (partido dos eventos da legislatura)');
  assert.equal(partyText({...switched,party:'Partido em revisão',partyInReview:true,lastConfirmedParty:'PT'}),'PT (último confirmado)');
  const openData=(await loadStaticPages()).pages['dados-abertos'].body({year:2026,publishedAt:'2026-04-01',files:[],quirks:{noDate:0,monthDiffers:0,unverifiedSupplier:0,possibleDuplicates:0,heldMonths:0,heldPeople:0,negative:0,withheldNames:0,individualSuppliers:0}},'/data/pub1');
  assert.ok(openData.includes('<code>people[].partyBefore</code>'));
});

const shown=(status:string|null,party='PP',note='partido registrado em fev/2023, nos eventos da legislatura')=>{
  const month=status?[{month:1,partyStatus:status,party:status==='single'?'PL':null,partyValues:[],exercise:'unknown',records:0,cents:0,held:false}]:[];
  const d=deputiesOf({ids:[1],people:[{id:1,name:'A',photo:null,sourceUrl:'',profileFetchedAt:'',uf:'SP',party,partyNote:note}],summary:{coverageId:status===null?null:'c',people:[{id:1,months:month,...partyFieldsOf(month as any,status===null?null:'c',party,note,2025),exercisedMonths:0,noExercise:false,heldMonths:[],exerciseReviewMonths:[],comparable:false}],ceiling:null} as any,suppliers:{people:{}} as any})[0];
  return [d.party,d.partyNote];
};
test('the events party shows only when the coverage has nothing better: confirmed and in-review win over the note',()=>{
  assert.deepEqual(shown('unknown'),['PP','partido registrado em fev/2023, nos eventos da legislatura']);
  assert.deepEqual(shown('review'),['Partido em revisão',null]);
  assert.deepEqual(shown('single'),['PL',null]);
  assert.deepEqual(shown(null),['PP','partido registrado em fev/2023, nos eventos da legislatura']);
});
test('a build writes the /api page without scripts, with every path of api/openapi.yaml',()=>built({siteUrl:SITE},async dist=>{
  const html=await fs.readFile(path.join(dist,'api.html'),'utf8'),spec=await loadSpec(path.join(import.meta.dirname,'..'));
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/api">`));
  assert.ok(html.includes('A API ainda não é pública'));
  assert.ok(html.includes('href="/dados-abertos"'));
  assert.ok(!/<script/.test(html));
  assert.ok(Object.keys(spec.paths).length>0);
  for(const route of Object.keys(spec.paths))assert.ok(html.includes(`<code>GET ${route}</code>`),route);
}));
test('real/clareia-api.pdf was generated from the current api/openapi.yaml',async()=>{
  const root=path.join(import.meta.dirname,'..'),sha=createHash('sha256').update((await fs.readFile(path.join(root,'api','openapi.yaml'),'utf8')).replace(/\r\n/g,'\n')).digest('hex').slice(0,16);
  const pdf=(await fs.readFile(path.join(root,'real','clareia-api.pdf'))).toString('latin1');
  assert.ok(pdf.includes(`sha256:${sha}`),'api/openapi.yaml changed since real/clareia-api.pdf was generated: run npm run api:pdf');
});
test('renderDeputy and the deputy entries of sitemapXml are identical with and without senators carrying photos and parties',async()=>{
  const senators:Senator[]=[{
    senatorId:5899,year:2025,name:'Vanderlan Cardoso',totalCents:913383,records:2,
    photo:'/senadores/portraits/5899.jpg',
    months:[
      {month:1,exercise:'full',uf:'GO',party:'PSD',codigoMandato:'538',participation:'Titular'},
      {month:7,exercise:'partial',uf:'GO',party:'MDB',codigoMandato:'538',participation:'Titular'},
    ],
    review:{'empty-type':0,'kept-company':0,withheld:0,'possible-duplicate':0},
  }];
  const deputies:Deputy[]=[normal,{...normal,id:7,name:'Zé & Cia'}];
  const jpeg=Buffer.from([0xff,0xd8,0xff,0xc0,0x00,0x0b,0x08,0x01,0x90,0x01,0x2c,0x01,0x01,0x11,0x00,0xff,0xd9]);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-deputy-unchanged-'));
  try{
    const dirWithout=path.join(dir,'without'),dirWith=path.join(dir,'with');
    for(const d of [dirWithout,dirWith]){
      await fs.mkdir(path.join(d,'data','pub1','portraits'),{recursive:true});
      await fs.writeFile(path.join(d,'index.html'),shell);
      await fs.writeFile(path.join(d,'data','pub1','portraits','100.jpg'),jpeg);
    }
    await fs.mkdir(path.join(dirWith,'senadores','portraits'),{recursive:true});
    await fs.writeFile(path.join(dirWith,'senadores','portraits','5899.jpg'),jpeg);
    const opts=resolveOptions({siteUrl:SITE,sitemap:true});
    await writePrerendered(dirWithout,'pub1',deputies,period,opts);
    await writePrerendered(dirWith,'pub1',deputies,period,opts,new Map(),[],senators);

    const depWithout=await fs.readFile(path.join(dirWithout,'deputado','100-maria-da-silva.html'),'utf8');
    const depWith=await fs.readFile(path.join(dirWith,'deputado','100-maria-da-silva.html'),'utf8');
    const expected=renderDeputy(shell,normal,period,SITE,{url:`${SITE}/data/pub1/portraits/100.jpg`,width:300,height:400});
    assert.equal(depWithout,expected);
    assert.equal(depWith,depWithout);

    const locs=(xml:string)=>[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
    const without=locs(await fs.readFile(path.join(dirWithout,'sitemap.xml'),'utf8'));
    const withSen=locs(await fs.readFile(path.join(dirWith,'sitemap.xml'),'utf8'));
    assert.deepEqual(withSen.filter(u=>!u.includes('/senador/')),without);
    assert.ok(withSen.includes(`${SITE}/senador/5899-vanderlan-cardoso`));
  }finally{
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('party vote pages render escaped titles, dates, results, links and sitemap entries, and refuse unsafe ids',async()=>{
  const votes:PartyVote[]=[
    {id:'2481234-5',date:'2025-11-20',description:'Aprovado o substitutivo',objects:[{billId:10,title:'PL 10/2025 <script>"&teste'}],declared:{yes:318,no:135,other:4},approved:'1',matchesDeclared:true},
    {id:'v_2.0',date:'2025-03-05',description:'Rejeitado <req> "urgência"',objects:[{billId:null,title:null}],declared:{yes:100,no:250,other:2},approved:'0',matchesDeclared:false},
  ];
  const indexHtml=renderVotesIndex(shell,votes,SITE);
  assert.ok(indexHtml.includes('<title>Votações da Câmara: como cada partido votou | Clareia</title>'));
  assert.ok(indexHtml.includes(`<link rel="canonical" href="${SITE}/votacoes">`));
  assert.match(indexHtml,/<meta name="description" content="[^"]+">/);
  assert.ok(indexHtml.includes('<main id="main" class="boot-content"><h1>Votações por partido</h1>'));
  assert.ok(!indexHtml.includes('<script>"&teste'));
  assert.ok(indexHtml.includes('href="/votacao/2481234-5">PL 10/2025 &lt;script&gt;&quot;&amp;teste</a> — 20/11/2025 — Aprovado 318 a 135'));
  assert.ok(indexHtml.includes('href="/votacao/v_2.0">Rejeitado &lt;req&gt; &quot;urgência&quot;</a> — 05/03/2025 — Rejeitado 100 a 250'));
  assert.ok(indexHtml.includes('<a href="/">Clareia: início</a>'));

  const detailHtml=renderVote(shell,votes[0],SITE,votes);
  assert.equal(meta(detailHtml,'og:image'),`${SITE}/share-default.jpg`);
  assert.equal(meta(detailHtml,'twitter:card'),'summary_large_image');
  const share={url:`${SITE}/votacao/share/2481234-5-abcdef123456.jpg`,alt:'Resultado da votação'};
  const withShare=renderVote(shell,votes[0],SITE,votes,share);
  assert.equal(meta(withShare,'og:image'),share.url);
  assert.equal(meta(withShare,'og:image:alt'),share.alt);
  assert.equal(meta(withShare,'og:image:width'),'1200');
  assert.equal(meta(withShare,'og:image:height'),'630');
  assert.equal(meta(withShare,'twitter:card'),'summary_large_image');
  assert.ok(detailHtml.includes('<title>PL 10/2025 &lt;script&gt;&quot;&amp;teste: votos por partido | Clareia</title>'));
  assert.ok(detailHtml.includes(`<link rel="canonical" href="${SITE}/votacao/2481234-5">`));
  assert.equal(meta(detailHtml,'og:url'),`${SITE}/votacao/2481234-5`);
  assert.ok(meta(detailHtml,'description')!.includes('PL 10/2025 &lt;script&gt;&quot;&amp;teste'));
  const withNote=renderVote(shell,{...votes[0],note:'Reduz <custos> & amplia o acesso'},SITE,votes);
  assert.ok(withNote.includes('<title>PL 10/2025 &lt;script&gt;&quot;&amp;teste: votos por partido | Clareia</title>'));
  for(const key of ['description','og:description','twitter:description'])
    assert.equal(meta(withNote,key),`Reduz &lt;custos&gt; &amp; amplia o acesso. ${meta(detailHtml,key)}`);
  assert.ok(!detailHtml.includes('<script>"&teste'));
  assert.ok(detailHtml.includes('<main id="main" class="boot-content"><h1>PL 10/2025 &lt;script&gt;&quot;&amp;teste</h1>'));
  assert.ok(detailHtml.includes('20/11/2025'));
  assert.ok(detailHtml.includes('Aprovado 318 a 135'));
  assert.ok(detailHtml.includes('href="/votacao/v_2.0"'));
  assert.ok(detailHtml.includes('<a href="/">Clareia: início</a>'));

  const xmlWithout=sitemapXml(SITE,[normal]);
  assert.ok(!xmlWithout.includes('/votacoes')&&!xmlWithout.includes('/votacao/'));
  const xmlWith=sitemapXml(SITE,[normal],[],votes);
  assert.ok(xmlWith.includes(`<loc>${SITE}/votacoes</loc>`));
  assert.ok(xmlWith.includes(`<loc>${SITE}/votacao/2481234-5</loc>`));
  assert.ok(xmlWith.includes(`<loc>${SITE}/votacao/v_2.0</loc>`));

  for(const bad of ['a/b','a:b','index','INDEX','.','..']){
    assert.throws(()=>safeVoteId(bad),/Identificador de votação inválido/,bad);
    assert.throws(()=>renderVote(shell,{...votes[0],id:bad},SITE),/Identificador de votação inválido/,bad);
    assert.throws(()=>renderVotesIndex(shell,[{...votes[0],id:bad}],SITE),/Identificador de votação inválido/,bad);
    assert.throws(()=>sitemapXml(SITE,[normal],[],[{...votes[0],id:bad}]),/Identificador de votação inválido/,bad);
  }

  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-votes-prerender-'));
  try{
    const dirNoVotes=path.join(dir,'no-votes'),dirWithVotes=path.join(dir,'with-votes');
    for(const d of [dirNoVotes,dirWithVotes]){await fs.mkdir(d,{recursive:true});await fs.writeFile(path.join(d,'index.html'),shell);}
    const opts=resolveOptions({siteUrl:SITE,sitemap:true});
    await writePrerendered(dirNoVotes,'pub1',[normal],period,opts);
    await assert.rejects(fs.access(path.join(dirNoVotes,'votacoes.html')),{code:'ENOENT'});
    await assert.rejects(fs.access(path.join(dirNoVotes,'votacao')),{code:'ENOENT'});
    assert.ok(!(await fs.readFile(path.join(dirNoVotes,'sitemap.xml'),'utf8')).includes('/votacoes'));

    await writePrerendered(dirWithVotes,'pub1',[normal],period,opts,new Map(),[],[],votes);
    assert.ok((await fs.readFile(path.join(dirWithVotes,'votacoes.html'),'utf8')).includes('href="/votacao/2481234-5"'));
    assert.ok((await fs.readFile(path.join(dirWithVotes,'votacao','2481234-5.html'),'utf8')).includes('<h1>PL 10/2025 &lt;script&gt;&quot;&amp;teste</h1>'));
    assert.ok((await fs.readFile(path.join(dirWithVotes,'votacao','v_2.0.html'),'utf8')).includes('Rejeitado 100 a 250'));
    const writtenSitemap=await fs.readFile(path.join(dirWithVotes,'sitemap.xml'),'utf8');
    assert.ok(writtenSitemap.includes(`${SITE}/votacoes`));
    assert.ok(writtenSitemap.includes(`${SITE}/votacao/2481234-5`));
    assert.ok(writtenSitemap.includes(`${SITE}/votacao/v_2.0`));

    const dirUnsafe=path.join(dir,'unsafe');
    await fs.mkdir(dirUnsafe,{recursive:true});
    await fs.writeFile(path.join(dirUnsafe,'index.html'),shell);
    await assert.rejects(writePrerendered(dirUnsafe,'pub1',[normal],period,opts,new Map(),[],[],[{...votes[0],id:'a/b'}]),/Identificador de votação inválido/);
  }finally{
    await fs.rm(dir,{recursive:true,force:true});
  }
});

const headOf=(html:string)=>/^[\s\S]*?<\/head>/.exec(html)?.[0]??'';

test('renderDeputy fills noscript sections with expected amounts, escaped suppliers, key-vote links and unchanged head',()=>{
  const dep:Deputy={
    ...normal,
    categories:[
      {category:'Passagens',cents:50000},
      {category:'Divulgação',cents:40000},
      {category:'Combustível',cents:30000},
      {category:'Escritório',cents:20000},
      {category:'Telefonia',cents:10000},
      {category:'Correios',cents:5000},
    ],
  };
  const okUse={status:'ok' as const,counted:[{month:1,uf:'SP',expenseCents:10000,ceilingCents:40000,records:1}],excluded:[],outside:[],expenseCents:10000,ceilingCents:40000,tenths:250};
  const spPeers:Deputy[]=[
    {...normal,id:1,name:'Ana'},
    {...normal,id:2,name:'Bruna'},
    dep,
    {...normal,id:3,name:'Pedro'},
    {...normal,id:4,name:'Rafael'},
    {...normal,id:5,name:'Sônia'},
    {...normal,id:6,name:'Zélia'},
    {...normal,id:7,name:'Baiano',uf:'BA'},
    {...normal,id:8,name:'Sem Exercício',noExercise:true},
  ];
  const content:DeputyContent={
    years:[
      {period:{year:'2024',coverage:[0,11],minMonths:6},cents:50000,noExercise:false,heldMonths:[1],hasCells:true},
      {period,cents:150000,noExercise:false,heldMonths:[],hasCells:true,use:okUse},
      {period:{year:'2023',coverage:[0,11],minMonths:6},cents:0,noExercise:false,heldMonths:[0],hasCells:false},
      {period:{year:'2022',coverage:[0,11],minMonths:6},cents:0,noExercise:true,heldMonths:[],hasCells:false},
    ],
    suppliers:{
      labels:['<script>alert(1)</script>','Nome não exibido pelo Clareia','Empresa C','Empresa D','Empresa E','Empresa F'],
      cells:[
        [1,0,0,30000,1],
        [2,1,0,25000,1],
        [1,0,1,40000,2],
        [1,0,2,35000,1],
        [1,0,3,20000,1],
        [1,0,4,10000,1],
        [1,0,5,5000,1],
      ],
    },
    months:[
      {month:2,cents:25000,held:false},
      {month:1,cents:125000,held:false},
    ],
    attendance:{
      labels:['Presenças','Ausências justificadas'],
      person:{totals:[[120,'92,31%'],[10,'7,69%']],url:'https://www.camara.leg.br/deputados/100'},
    },
    votes:[
      {id:'2481234-5',date:'2025-11-20',description:'Substitutivo',matters:['PL 10/2025'],category:'Sim'},
      {id:'9999999-1',date:'2025-11-19',description:'Requerimento <urgência>',matters:[],category:'Não'},
      {id:'v3',date:'2025-11-18',description:'Voto 3',matters:['PL 3/2025'],category:'Sim'},
      {id:'v4',date:'2025-11-17',description:'Voto 4',matters:['PL 4/2025'],category:'Sim'},
      {id:'v5',date:'2025-11-16',description:'Voto 5',matters:['PL 5/2025'],category:'Sim'},
      {id:'v6',date:'2025-11-15',description:'Voto 6',matters:['PL 6/2025'],category:'Sim'},
    ],
    keyVoteIds:new Set(['2481234-5']),
    bills:[
      {id:1001,type:'PL',number:10,year:2025,summary:'Altera lei <1>'},
      {id:1002,type:'PLP',number:2,year:2025,summary:'Projeto 2'},
      {id:1003,type:'PEC',number:3,year:2025,summary:'Projeto 3'},
      {id:1004,type:'PL',number:4,year:2025,summary:'Projeto 4'},
      {id:1005,type:'PL',number:5,year:2025,summary:'Projeto 5'},
      {id:1006,type:'PL',number:6,year:2025,summary:'Projeto 6'},
    ],
    peers:spPeers,
  };
  const portrait={url:`${SITE}/data/pub1/portraits/100.jpg`,width:300,height:400};
  const base=renderDeputy(shell,dep,period,SITE,portrait);
  const html=renderDeputy(shell,dep,period,SITE,portrait,null,content);

  assert.ok(!base.includes('Principais categorias de despesa'));
  assert.equal(base,renderDeputy(shell,{...dep,categories:undefined},period,SITE,portrait));
  assert.equal(headOf(html),headOf(base));
  assert.equal(html.match(/rel="canonical"/g)?.length,1);
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/deputado/100-maria-da-silva">`));
  assert.equal(html.match(/<noscript>Ative/g)?.length,1);

  assert.ok(html.includes('<li>Jan–Dez 2025: R$\u00a01.500,00 · 25,0% do teto da cota de SP</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2024: R$\u00a0500,00 (total parcial)</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2023: Em revisão</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2022: Sem exercício confirmado</li>'));

  assert.ok(html.includes('<li>Passagens: R$\u00a0500,00</li>'));
  assert.ok(html.includes('<li>Telefonia: R$\u00a0100,00</li>'));
  assert.ok(!html.includes('Correios'));

  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('<li>&lt;script&gt;alert(1)&lt;/script&gt;: R$\u00a0550,00</li>'));
  assert.ok(html.includes('<li>Nome não exibido pelo Clareia: R$\u00a0400,00</li>'));
  assert.ok(!html.includes('Empresa F'));

  assert.ok(html.includes('<table><caption>Despesas mensais em 2025</caption><thead><tr><th scope="col">Mês</th><th scope="col">Valor</th></tr></thead>'));
  assert.ok(html.includes('<tr><th scope="row">Janeiro</th><td>R$\u00a01.250,00</td></tr><tr><th scope="row">Fevereiro</th><td>R$\u00a0250,00</td></tr>'));
  assert.ok(html.includes('<tfoot><tr><th scope="row">Total</th><td>R$\u00a01.500,00</td></tr></tfoot>'));

  assert.ok(html.includes('<h2>Presença no plenário (2025)</h2><ul><li>Presenças: 120 (92,31%)</li><li>Ausências justificadas: 10 (7,69%)</li></ul>'));

  assert.ok(html.includes('<li><a href="/votacao/2481234-5">PL 10/2025</a>: Substitutivo — 20/11/2025 — Sim</li>'));
  assert.ok(html.includes('<li>Requerimento &lt;urgência&gt; — 19/11/2025 — Não</li>'));
  assert.ok(!html.includes('/votacao/9999999-1'));
  assert.ok(!html.includes('PL 6/2025'));

  assert.ok(html.includes('<li><a href="https://www.camara.leg.br/propostas-legislativas/1001" rel="noopener noreferrer">PL 10/2025</a>: Altera lei &lt;1&gt;</li>'));
  assert.ok(!html.includes('propostas-legislativas/1006'));

  assert.ok(html.includes('<a href="/estado/SP">Deputados de São Paulo</a>'));
  const peersSection=/<h2>Outros deputados de São Paulo<\/h2><ul>(.*?)<\/ul>/.exec(html)?.[1]??'';
  assert.deepEqual(peersSection.match(/<a href="[^"]+">[^<]+<\/a>/g),[
    '<a href="/deputado/3-pedro">Pedro</a>',
    '<a href="/deputado/4-rafael">Rafael</a>',
    '<a href="/deputado/5-sonia">Sônia</a>',
    '<a href="/deputado/6-zelia">Zélia</a>',
    '<a href="/deputado/1-ana">Ana</a>',
  ]);
  assert.ok(!peersSection.includes('Maria da Silva')&&!peersSection.includes('Baiano')&&!peersSection.includes('Sem Exercício'));
});

test('renderDeputy marks held months as Em revisão, excludes them from sums and omits unavailable attendance',()=>{
  const partial:Deputy={...normal,cents:30000,heldMonths:[1],hasCells:true};
  const partialHtml=renderDeputy(shell,partial,period,SITE,null,null,{
    years:[{period,cents:30000,noExercise:false,heldMonths:[1],hasCells:true}],
    suppliers:{labels:['Fornecedor A'],cells:[[1,0,0,10000,1],[2,0,0,99999,1],[3,0,0,20000,1]]},
    months:[{month:1,cents:10000,held:false},{month:2,cents:99999,held:true},{month:3,cents:20000,held:false}],
    attendance:{labels:['Presenças'],person:{noData:true,url:'https://www.camara.leg.br/deputados/100'}},
  });
  assert.ok(partialHtml.includes('<tr><th scope="row">Fevereiro</th><td>Em revisão</td></tr>'));
  assert.ok(partialHtml.includes('<tfoot><tr><th scope="row">Total</th><td>R$\u00a0300,00 (total parcial)</td></tr></tfoot>'));
  assert.ok(partialHtml.includes('<li>Fornecedor A: R$\u00a0300,00</li>'));
  assert.ok(!partialHtml.includes('999,99')&&!partialHtml.includes('1.299,99'));
  assert.ok(!partialHtml.includes('Presença no plenário'));

  const heldOnly:Deputy={...normal,cents:0,heldMonths:[0],hasCells:false};
  const heldHtml=renderDeputy(shell,heldOnly,period,SITE,null,null,{
    years:[{period,cents:0,noExercise:false,heldMonths:[0],hasCells:false}],
    months:[{month:1,cents:5000,held:true}],
    attendance:{labels:['Presenças'],person:{held:true}},
  });
  assert.ok(heldHtml.includes('<li>Jan–Dez 2025: Em revisão</li>'));
  assert.ok(heldHtml.includes('<tr><th scope="row">Janeiro</th><td>Em revisão</td></tr>'));
  assert.ok(heldHtml.includes('<tfoot><tr><th scope="row">Total</th><td>Em revisão</td></tr></tfoot>'));
  assert.ok(!heldHtml.includes('50,00')&&!heldHtml.includes('0,00'));
  assert.ok(!heldHtml.includes('Presença no plenário'));
});

test('same-state deputy peer links are deterministic, between 1 and 5, and never link to self',()=>{
  const make=(id:number,name:string):Deputy=>({...normal,id,name});
  const duo=[make(1,'Ana'),make(2,'Bruno')];
  const duoHtml=renderDeputy(shell,duo[0],period,SITE,null,null,{peers:duo});
  const duoLinks=(/<h2>Outros deputados de São Paulo<\/h2><ul>(.*?)<\/ul>/.exec(duoHtml)?.[1]??'').match(/<a href="[^"]+">/g)??[];
  assert.equal(duoLinks.length,1);
  assert.ok(duoLinks[0].includes('/deputado/2-bruno'));

  const aloneHtml=renderDeputy(shell,duo[0],period,SITE,null,null,{peers:[duo[0]]});
  assert.ok(!aloneHtml.includes('Outros deputados'));

  const many=[make(1,'Zélia'),make(2,'Ângela'),make(3,'Carlos'),make(4,'Bruna'),make(5,'Davi'),make(6,'Eva'),make(7,'Fábio')];
  const first=renderDeputy(shell,many[0],period,SITE,null,null,{peers:many});
  const reversed=renderDeputy(shell,many[0],period,SITE,null,null,{peers:[...many].reverse()});
  assert.equal(first,reversed);
  const manyLinks=(/<h2>Outros deputados de São Paulo<\/h2><ul>(.*?)<\/ul>/.exec(first)?.[1]??'').match(/href="([^"]+)"/g)??[];
  assert.equal(manyLinks.length,5);
  assert.deepEqual(manyLinks,[
    'href="/deputado/2-angela"',
    'href="/deputado/4-bruna"',
    'href="/deputado/3-carlos"',
    'href="/deputado/5-davi"',
    'href="/deputado/6-eva"',
  ]);
  assert.ok(!manyLinks.some(l=>l.includes('/deputado/1-')));
});

test('a worst-case deputy page stays under 60 KB',()=>{
  const dep:Deputy={
    ...normal,
    categories:Array.from({length:20},(_,i)=>({category:`Categoria detalhada de despesa parlamentar ${i+1}`,cents:(20-i)*10000})),
  };
  const labels=Array.from({length:30},(_,i)=>`Empresa Fornecedora Nacional de Serviços Parlamentares ${i+1} LTDA`);
  const cells=Array.from({length:120},(_,i):[number,number,number,number,number]=>[(i%12)+1,i%10,i%30,(i+1)*1234,2]);
  const peers=Array.from({length:20},(_,i)=>({...normal,id:200+i,name:`Deputado Estadual Representante ${i+1}`}));
  const okUse={status:'ok' as const,counted:[{month:1,uf:'SP',expenseCents:400000,ceilingCents:500000,records:12}],excluded:[],outside:[],expenseCents:400000,ceilingCents:500000,tenths:800};
  const longEscaped='"<>&\'Altera dispositivos '.repeat(600);
  const longQuotes='"'.repeat(13000);
  const html=renderDeputy(shell,dep,period,SITE,{url:`${SITE}/data/pub1/portraits/100.jpg`,width:300,height:400},null,{
    years:[2026,2025,2024,2023].map(y=>({period:{year:String(y),coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6},cents:45000000,noExercise:false,heldMonths:[],hasCells:true,use:okUse})),
    suppliers:{labels,cells},
    months:Array.from({length:12},(_,i)=>({month:i+1,cents:(i+1)*350000,held:false})),
    attendance:{
      labels:['Sessões deliberativas','Presenças em plenário','Ausências justificadas','Ausências não justificadas','Dias com sessão','Dias presentes'],
      person:{totals:[[100,'100,00%'],[95,'95,00%'],[3,'3,00%'],[2,'2,00%'],[90,'100,00%'],[85,'94,44%']],url:'https://www.camara.leg.br/deputados/100'},
    },
    votes:Array.from({length:10},(_,i)=>({id:`2481234-${i+1}`,date:`2025-11-${String(20-i).padStart(2,'0')}`,description:`Descrição longa da votação ${i+1} ${longEscaped}`,matters:i%2===0?[`PL ${100+i}/2025 ${longEscaped}`]:[],category:'Sim'})),
    keyVoteIds:new Set(['2481234-1','2481234-2']),
    bills:Array.from({length:10},(_,i)=>({id:2500000+i,type:'PL',number:1000+i,year:2025,summary:i===0?longQuotes:longEscaped})),
    peers:[dep,...peers],
  });
  assert.ok(Buffer.byteLength(html,'utf8')<60*1024,`expected < 60 KB, got ${Buffer.byteLength(html,'utf8')} bytes`);
  assert.ok(html.includes(`${'&quot;'.repeat(279)}…`));
  assert.ok(!html.includes('<>&'));
  assert.equal(html.match(/rel="canonical"/g)?.length,1);
  assert.equal(html.match(/<noscript>Ative/g)?.length,1);
});

test('buildSite writes monthly tables only for default-year deputies, not historical-only pages',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-historical-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  try{
    const v2024Body={
      metric:'test.metric',
      scope:{year:2024,months:[1],ids:[1,3],legislature:57},
      people:[
        {id:1,name:'Ana <&"> Souza',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/1',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'SP',party:'PL'},
        {id:3,name:'Carlos Antigo',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/3',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'SP',party:'PT'},
      ],
      records:[{...record(150,1,0),year:2024},{...record(400,3,1),year:2024}],
      collectedAt:'2024-03-01T00:00:00Z',
      publishedAt:'2024-03-01T00:00:00Z',
      pages:[],
      validation:{stablePasses:2,recordCount:2,totalCents:550,independentTotalCents:'550',duplicatePolicy:'x',limitations:[]},
    };
    const v2024:Snapshot={...v2024Body,id:snapshotId(v2024Body)};
    await publishDomain(db,'despesas',v2024);
    await recordDomainAudit(db,v2024.id,'passed',{checkedAt:'2024-03-02T00:00:00Z'});
    const v2025=version();
    await publishDomain(db,'despesas',v2025);
    await recordDomainAudit(db,v2025.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const dist=path.join(dir,'dist');
    await buildSite(db,dist,portraits,{siteUrl:SITE,sitemap:true},{
      defaultYear:2025,
      years:[
        {year:2024,publicationId:v2024.id,ceiling:null},
        {year:2025,publicationId:v2025.id,ceiling:null},
      ],
    });

    const ana=await fs.readFile(path.join(dist,'deputado','1-ana-souza.html'),'utf8');
    assert.ok(ana.includes('<h2>Despesas por ano</h2><ul><li>Jan–Jan 2025: R$\u00a01,00</li><li>Jan–Jan 2024: R$\u00a01,50</li></ul>'));
    assert.ok(ana.includes('<caption>Despesas mensais em 2025</caption>'));
    assert.ok(ana.includes('<tr><th scope="row">Janeiro</th><td>R$\u00a01,00</td></tr>'));

    const carlos=await fs.readFile(path.join(dist,'deputado','3-carlos-antigo.html'),'utf8');
    assert.ok(carlos.includes(`<link rel="canonical" href="${SITE}/deputado/3-carlos-antigo">`));
    assert.equal(carlos.match(/rel="canonical"/g)?.length,1);
    assert.equal(carlos.match(/<noscript>Ative/g)?.length,1);
    assert.ok(carlos.includes('<h2>Despesas por ano</h2><ul><li>Jan–Jan 2024: R$\u00a04,00</li></ul>'));
    assert.ok(carlos.includes('<h2>Principais categorias de despesa</h2><ul><li>TEST: R$\u00a04,00</li></ul>'));
    assert.ok(carlos.includes('<h2>Principais fornecedores</h2><ul><li>Nome não exibido pelo Clareia: R$\u00a04,00</li></ul>'));
    assert.ok(!carlos.includes('<table>')&&!carlos.includes('Despesas por mês')&&!carlos.includes('Despesas mensais'));
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('renderDeputy explains excluded months alongside the ceiling line on annual rows',()=>{
  const counted=[{month:1,uf:'SP',expenseCents:10000,ceilingCents:40000,records:1}];
  const baseUse={status:'ok' as const,counted,outside:[],expenseCents:10000,ceilingCents:40000,tenths:250};
  const html=renderDeputy(shell,normal,period,SITE,null,null,{
    years:[
      {period:{year:'2026',coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6},cents:20000,noExercise:false,heldMonths:[],exercisedMonths:12,hasCells:true,use:{...baseUse,excluded:[{month:2,reason:'noCeiling'}]}},
      {period,cents:30000,noExercise:false,heldMonths:[1],exercisedMonths:12,hasCells:true,use:{...baseUse,excluded:[{month:2,reason:'held'}]}},
      {period:{year:'2024',coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6},cents:40000,noExercise:false,heldMonths:[],exercisedMonths:3,hasCells:true,use:{...baseUse,excluded:[{month:3,reason:'partial'}]}},
      {period:{year:'2023',coverage:[0,1,2,3,4,5,6,7,8,9,10,11],minMonths:6},cents:50000,noExercise:false,heldMonths:[],exercisedMonths:12,hasCells:true,use:{...baseUse,excluded:[]}},
    ],
  });
  assert.ok(html.includes('<li>Jan–Dez 2026: R$\u00a0200,00 · 25,0% do teto da cota de SP · Meses parciais, em revisão e sem teto confirmado ficam fora do percentual. Por isso, o valor usado no percentual pode diferir do total.</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2025: R$\u00a0300,00 (total parcial) · 25,0% do teto da cota de SP · Total parcial: fevereiro de 2025 está em revisão e fora da soma. Não entra em rankings nem comparações.</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2024: R$\u00a0400,00 · 25,0% do teto da cota de SP · Exerceu o mandato em 3 de 12 meses do recorte. Rankings e comparações incluem quem exerceu pelo menos 6 meses. · Meses parciais, em revisão e sem teto confirmado ficam fora do percentual. Por isso, o valor usado no percentual pode diferir do total.</li>'));
  assert.ok(html.includes('<li>Jan–Dez 2023: R$\u00a0500,00 · 25,0% do teto da cota de SP</li>'));
});

test('buildSite hands off published attendance, bills and key/non-key votes to prerendered deputy HTML',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-handoff-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  try{
    const v2025=version();
    await publishDomain(db,'despesas',v2025);
    await recordDomainAudit(db,v2025.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const dim=(value:string)=>({status:'single' as const,value,values:[value],rows:[0]});
    const temporal:TemporalReport={
      schema:'clareia.people-temporal.v1',ruleVersion:'camara.history-reported-change.v1',historySha256:hash('h'),
      scope:{legislature:57,start:'2025-01-01',end:'2025-01-31',sampleIds:[1,2]},
      createdAt:'2025-03-01T00:00:00Z',status:'review-required',publicAttributionEnabled:false,
      people:[
        {id:1,collectionStatus:'stable',events:[],intervals:[],months:[{year:2025,month:1,start:'',end:'',partialScope:false,exercise:'full',party:dim('PL'),uf:dim('SP'),financialCollection:'not-collected'}],issues:[]},
        {id:2,collectionStatus:'stable',events:[],intervals:[],months:[{year:2025,month:1,start:'',end:'',partialScope:false,exercise:'full',party:dim('PT'),uf:dim('BA'),financialCollection:'not-collected'}],issues:[]},
      ],
    };
    const crosscheck:CrosscheckReport={
      schema:'clareia.people-crosscheck.v1',legacySha256:hash('l'),temporalSha256:hash(canonical(temporal)),historySha256:hash('h'),discoverySha256:hash('d'),
      scope:temporal.scope,createdAt:'2025-03-01T00:00:00Z',status:'review-required',publicAttributionEnabled:false,dateSemantics:'boundary-days-and-open-ends-unconfirmed',
      people:[1,2].map(id=>({id,legacyStatus:'stable' as const,partyComparisonStatus:'compared' as const,partyChanges:[],months:[{year:2025,month:1,v2Exercise:'full',legacy:'reported-exercise' as const,periodRows:[0],openEnd:false,comparison:'no-automatic-resolution' as const}]})),
    };
    const coverage=buildPeopleCoverage(temporal,crosscheck,{status:'passed',temporalSha256:hash(canonical(temporal))},'2025-03-01T00:00:00Z');
    await storePeopleCoverage(db,coverage);
    await recordDomainAudit(db,coverage.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const bill:Bill={id:1001,type:'PL',number:10,year:2025,presentedAt:'2025-01-10T10:00',summary:'Altera lei <1>',situation:'Aguardando Parecer',situationAt:null,url:null,authors:[{deputyId:1,order:1,proponent:true}],otherAuthors:0,otherProponents:0,issues:[],normStatus:'none',norm:null};
    const bReport=billsReport(2025,{bills:[bill],people:[{id:1,proposed:1,joint:0,coauthored:0,norms:0}],metrics:{propositions:1,selected:1,held:0,orphanAuthorRows:0,normsResolved:0,normsUnresolved:0}},[],'2025-03-01T00:00:00Z');
    const billsVer=buildBillsVersion([{report:bReport,audit:{status:'passed',contentSha256:bReport.contentSha256}}],'2025-03-01T00:00:00Z');
    await storeBillsVersion(db,billsVer);
    await recordDomainAudit(db,billsVer.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const votes:Vote[]=[
      {id:'2481234-5',date:'2025-01-15',organ:'PLEN',approved:'1',kind:'merito',description:'Aprovado o projeto',objects:[{billId:1001,title:'PL 10/2025',summary:'Altera lei'}],declared:{yes:1,no:0,other:0},observed:{Sim:1},ballots:1,issues:[]},
      {id:'2481234-9',date:'2025-01-14',organ:'PLEN',approved:'0',kind:'requerimento',description:'Requerimento de urgência',objects:[],declared:{yes:0,no:1,other:0},observed:{'Não':1},ballots:1,issues:[]},
    ];
    const ballots:Ballot[]=[['2481234-5',1,'Sim'],['2481234-9',1,'Não']];
    const vReport=votesReport(2025,{votes,ballots,metrics:{votes:2,nominal:2,reconciled:2,held:0,ballots:2,orphanBallots:0,categories:{'Não':1,Sim:1}}},[],'2025-03-01T00:00:00Z');
    const votesVer=buildVotesVersion([{report:vReport,ballots,audit:{status:'passed',contentSha256:vReport.contentSha256}}],'2025-03-01T00:00:00Z');
    await storeVotesVersion(db,votesVer);
    await recordDomainAudit(db,votesVer.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const totals:[number,string][]=[[105,'100,00%'],[4,'3,81%'],[100,'100,00%'],[95,'95,00%'],[2,'2,00%'],[3,'3,00%']];
    const attPages:AttendancePage[]=[
      {deputyId:1,year:2025,totals:totals.map(([count,percent],i)=>({label:TOTAL_LABELS[i],count,percent})),days:[],issues:[]},
      {deputyId:2,year:2025,totals:null,days:[],issues:['no-data']},
    ];
    const attReport=attendanceReport(2025,attPages,attPages,[],'2025-03-01T00:00:00Z');
    const attendance=buildSiteAttendance(attReport,{status:'passed',contentSha256:attReport.contentSha256,sample:{daysChecked:1}},2025);

    const dist=path.join(dir,'dist');
    await buildSite(db,dist,portraits,{siteUrl:SITE,sitemap:true},{
      defaultYear:2025,
      years:[{year:2025,publicationId:v2025.id,ceiling:null,attendance}],
    });

    const ana=await fs.readFile(path.join(dist,'deputado','1-ana-souza.html'),'utf8');
    assert.ok(ana.includes(`<h2>Presença no plenário (2025)</h2><ul><li>${TOTAL_LABELS[0]}: 105 (100,00%)</li>`));
    assert.ok(ana.includes(`<li>${TOTAL_LABELS[5]}: 3 (3,00%)</li></ul>`));
    assert.ok(ana.includes('<h2>Votações recentes</h2><ul><li><a href="/votacao/2481234-5">PL 10/2025</a>: Aprovado o projeto — 15/01/2025 — Sim</li><li>Requerimento de urgência — 14/01/2025 — Não</li></ul>'));
    assert.ok(!ana.includes('/votacao/2481234-9'));
    assert.ok(ana.includes('<h2>Projetos recentes</h2><ul><li><a href="https://www.camara.leg.br/propostas-legislativas/1001" rel="noopener noreferrer">PL 10/2025</a>: Altera lei &lt;1&gt;</li></ul>'));

    const ze=await fs.readFile(path.join(dist,'deputado','2-ze-avila.html'),'utf8');
    assert.ok(!ze.includes('Presença no plenário'));
    assert.ok(!ze.includes('Votações recentes'));
    assert.ok(!ze.includes('Projetos recentes'));
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('historical-only deputies pick peers from their own published-year roster and link to canonical paths',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-historical-peers-')),portraits=path.join(dir,'portraits'),db=await openDB(true);
  await fs.mkdir(portraits);
  try{
    const v2024Body={
      metric:'test.metric',
      scope:{year:2024,months:[1],ids:[1,3,4,5,6],legislature:57},
      people:[
        {id:1,name:'Ana Antiga',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/1',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'SP',party:'PL'},
        {id:3,name:'Carlos Antigo',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/3',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'SP',party:'PT'},
        {id:4,name:'Daniel Antigo',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/4',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'SP',party:'MDB'},
        {id:5,name:'Eva Antiga',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/5',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'RJ',party:'PSD'},
        {id:6,name:'Fábio Antigo',photo:null,sourceUrl:'https://www.camara.leg.br/deputados/6',profileFetchedAt:'2024-03-01T00:00:00Z',uf:'RJ',party:'PSB'},
      ],
      records:[
        {...record(150,1,0),year:2024},
        {...record(400,3,1),year:2024},
        {...record(300,4,2),year:2024},
        {...record(200,5,3),year:2024},
        {...record(100,6,4),year:2024},
      ],
      collectedAt:'2024-03-01T00:00:00Z',
      publishedAt:'2024-03-01T00:00:00Z',
      pages:[],
      validation:{stablePasses:2,recordCount:5,totalCents:1150,independentTotalCents:'1150',duplicatePolicy:'x',limitations:[]},
    };
    const v2024:Snapshot={...v2024Body,id:snapshotId(v2024Body)};
    await publishDomain(db,'despesas',v2024);
    await recordDomainAudit(db,v2024.id,'passed',{checkedAt:'2024-03-02T00:00:00Z'});
    const v2025=version();
    await publishDomain(db,'despesas',v2025);
    await recordDomainAudit(db,v2025.id,'passed',{checkedAt:'2025-03-02T00:00:00Z'});

    const dist=path.join(dir,'dist');
    await buildSite(db,dist,portraits,{siteUrl:SITE,sitemap:true},{
      defaultYear:2025,
      years:[
        {year:2024,publicationId:v2024.id,ceiling:null},
        {year:2025,publicationId:v2025.id,ceiling:null},
      ],
    });

    const peerLinks=(html:string,stateName:string)=>{
      const section=new RegExp(`<h2>Outros deputados de ${stateName}</h2><ul>(.*?)</ul>`).exec(html)?.[1]??'';
      return section.match(/<a href="[^"]+">[^<]+<\/a>/g)??[];
    };

    const ana=await fs.readFile(path.join(dist,'deputado','1-ana-souza.html'),'utf8');
    assert.ok(!ana.includes('Outros deputados'));

    const carlos=await fs.readFile(path.join(dist,'deputado','3-carlos-antigo.html'),'utf8');
    assert.deepEqual(peerLinks(carlos,'São Paulo'),[
      '<a href="/deputado/4-daniel-antigo">Daniel Antigo</a>',
      '<a href="/deputado/1-ana-souza">Ana &lt;&amp;&quot;&gt; Souza</a>',
    ]);
    assert.ok(!carlos.includes('/deputado/1-ana-antiga'));

    const daniel=await fs.readFile(path.join(dist,'deputado','4-daniel-antigo.html'),'utf8');
    assert.deepEqual(peerLinks(daniel,'São Paulo'),[
      '<a href="/deputado/1-ana-souza">Ana &lt;&amp;&quot;&gt; Souza</a>',
      '<a href="/deputado/3-carlos-antigo">Carlos Antigo</a>',
    ]);

    const eva=await fs.readFile(path.join(dist,'deputado','5-eva-antiga.html'),'utf8');
    assert.deepEqual(peerLinks(eva,'Rio de Janeiro'),[
      '<a href="/deputado/6-fabio-antigo">Fábio Antigo</a>',
    ]);
    const fabio=await fs.readFile(path.join(dist,'deputado','6-fabio-antigo.html'),'utf8');
    assert.deepEqual(peerLinks(fabio,'Rio de Janeiro'),[
      '<a href="/deputado/5-eva-antiga">Eva Antiga</a>',
    ]);

    for(const html of [carlos,daniel,eva,fabio]){
      for(const [,href] of html.matchAll(/href="(\/deputado\/[^"]+)"/g)){
        await fs.access(path.join(dist,`${href.slice(1)}.html`));
      }
    }

    const directDir=path.join(dir,'direct');
    await fs.mkdir(directDir,{recursive:true});
    await fs.writeFile(path.join(directDir,'index.html'),shell);
    const oldA:Deputy={...normal,id:11,name:'Alice Antiga',uf:'MG'};
    const oldB:Deputy={...normal,id:12,name:'Bruno Antigo',uf:'MG'};
    await writePrerendered(directDir,'pub1',[normal],period,resolveOptions({siteUrl:SITE}),new Map(),[{deputies:[oldA,oldB],period:{...period,year:'2024'}}],[],[],new Map([[11,{}],[12,{}]]));
    const aliceHtml=await fs.readFile(path.join(directDir,'deputado','11-alice-antiga.html'),'utf8');
    assert.ok(aliceHtml.includes('<h2>Outros deputados de Minas Gerais</h2><ul><li><a href="/deputado/12-bruno-antigo">Bruno Antigo</a></li></ul>'));
  }finally{
    await db.close();
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('same-day non-key votes on the same bill include distinct escaped descriptions and avoid duplicating identical matter titles',()=>{
  const html=renderDeputy(shell,normal,period,SITE,null,null,{
    votes:[
      {id:'2481234-1',date:'2025-11-20',description:'Requerimento de <urgência>',matters:['PL 10/2025'],category:'Sim'},
      {id:'2481234-2',date:'2025-11-20',description:'Substitutivo ao projeto',matters:['PL 10/2025'],category:'Sim'},
      {id:'2481234-3',date:'2025-11-19',description:'  PL 20/2025  ',matters:['PL 20/2025'],category:'Não'},
    ],
  });
  const section=/<h2>Votações recentes<\/h2><ul>(.*?)<\/ul>/.exec(html)?.[1]??'';
  assert.deepEqual(section.match(/<li>.*?<\/li>/g),[
    '<li>PL 10/2025: Requerimento de &lt;urgência&gt; — 20/11/2025 — Sim</li>',
    '<li>PL 10/2025: Substitutivo ao projeto — 20/11/2025 — Sim</li>',
    '<li>PL 20/2025 — 19/11/2025 — Não</li>',
  ]);
  assert.ok(!section.includes('/votacao/')&&!section.includes('<urgência>'));
});

test('historical peers sort and rotate by published roster names before using canonical names for links',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-peer-order-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),shell);
    const make=(id:number,name:string):Deputy=>({...normal,id,name,uf:'SP'});
    const current=[make(1,'Daniela Nova')];
    const roster2024=[
      make(1,'Ana Antiga'),
      make(3,'Carlos Antigo'),
      make(4,'Eduardo Antigo'),
      make(5,'Eva Antiga'),
      make(6,'Fábio Antigo'),
      make(7,'Gabriel Antigo'),
      make(8,'Helena Antiga'),
    ];
    const extraDeputies=roster2024.filter(d=>d.id!==1);
    const content=new Map<number,DeputyContent>([
      [1,{peers:current}],
      ...extraDeputies.map((d):[number,DeputyContent]=>[d.id,{peers:roster2024}]),
    ]);
    await writePrerendered(dir,'pub1',current,period,resolveOptions({siteUrl:SITE}),new Map(),[{deputies:extraDeputies,period:{...period,year:'2024'}}],[],[],content);
    const peerLinks=(html:string)=>{
      const section=/<h2>Outros deputados de São Paulo<\/h2><ul>(.*?)<\/ul>/.exec(html)?.[1]??'';
      return section.match(/<a href="[^"]+">[^<]+<\/a>/g)??[];
    };
    const carlos=await fs.readFile(path.join(dir,'deputado','3-carlos-antigo.html'),'utf8');
    assert.deepEqual(peerLinks(carlos),[
      '<a href="/deputado/4-eduardo-antigo">Eduardo Antigo</a>',
      '<a href="/deputado/5-eva-antiga">Eva Antiga</a>',
      '<a href="/deputado/6-fabio-antigo">Fábio Antigo</a>',
      '<a href="/deputado/7-gabriel-antigo">Gabriel Antigo</a>',
      '<a href="/deputado/8-helena-antiga">Helena Antiga</a>',
    ]);
    const helena=await fs.readFile(path.join(dir,'deputado','8-helena-antiga.html'),'utf8');
    assert.deepEqual(peerLinks(helena),[
      '<a href="/deputado/1-daniela-nova">Daniela Nova</a>',
      '<a href="/deputado/3-carlos-antigo">Carlos Antigo</a>',
      '<a href="/deputado/4-eduardo-antigo">Eduardo Antigo</a>',
      '<a href="/deputado/5-eva-antiga">Eva Antiga</a>',
      '<a href="/deputado/6-fabio-antigo">Fábio Antigo</a>',
    ]);
    for(const html of [carlos,helena]){
      for(const [,href] of html.matchAll(/href="(\/deputado\/[^"]+)"/g)){
        await fs.access(path.join(dir,`${href.slice(1)}.html`));
      }
    }
  }finally{
    await fs.rm(dir,{recursive:true,force:true});
  }
});
