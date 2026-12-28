import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {buildSeoSite} from './fixtures/seo-site.ts';
import {PAGES,UFS,sitemapXml} from '../src/prerender.ts';
import {visibleText} from '../src/answers.ts';

const SITE='https://example.test';
const {titles}=PAGES;
const read=(...parts:string[])=>fs.readFile(path.join(...parts),'utf8');
const titleOf=(html:string)=>/<title>([^<]*)<\/title>/.exec(html)![1];
const ldOf=(html:string)=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
const byType=(html:string,type:string)=>ldOf(html).find(d=>d['@type']===type);
const bodyText=(html:string)=>visibleText(html.slice(html.indexOf('<body')));
async function built(options:Parameters<typeof buildSeoSite>[1],task:(dist:string)=>Promise<void>){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-seo-'));
  try{await task((await buildSeoSite(dir,options)).dist);}finally{await fs.rm(dir,{recursive:true,force:true});}
}

test('titles keep the brand last, drop words for long names and use the right preposition',()=>{
  assert.equal(titles.deputy({name:'Nikolas Ferreira',party:'PL',uf:'MG',presence:true}),'Nikolas Ferreira (PL-MG): gastos e presença | Clareia');
  const long='Maria Aparecida do Nascimento Albuquerque Cavalcanti';
  assert.equal(titles.deputy({name:long,party:'PL',uf:'RN',presence:true}),`${long} | Clareia`);
  assert.equal(titles.deputy({name:'Ana',party:'PT',partyInReview:true,uf:'SP'}),'Ana (SP): gastos | Clareia');
  assert.equal(titles.deputy({name:'Ana',party:'Partido indisponível',uf:null,noExercise:true,presence:true}),'Ana: deputado federal | Clareia');
  const preps:Record<string,string>={AC:'do',AL:'de',AM:'do',AP:'do',BA:'da',CE:'do',DF:'do',ES:'do',GO:'de',MA:'do',MG:'de',MS:'de',MT:'de',PA:'do',PB:'da',PE:'de',PI:'do',PR:'do',RJ:'do',RN:'do',RO:'de',RR:'de',RS:'do',SC:'de',SE:'de',SP:'de',TO:'do'};
  for(const [uf,name] of Object.entries(UFS)){
    const title=titles.state(uf,name);
    assert.ok(title.includes(` ${preps[uf]} ${name}: gastos`),title);
    assert.ok([...title].length<=60,title);
    assert.ok(title.endsWith(' | Clareia'),title);
  }
  assert.equal(titles.party({sigla:'PL',name:'Partido Liberal',votes:true}),'PL (Partido Liberal): deputados, gastos e votações | Clareia');
  assert.equal(titles.party({sigla:'PT',name:'Partido dos Trabalhadores',votes:true}),'PT: deputados, gastos e votações | Clareia');
  assert.equal(titles.vote('PL 5/2025'),'PL 5/2025: como cada partido votou | Clareia');
  assert.ok([...titles.vote('Aprovado o substitutivo ao projeto de lei que altera diversas normas')].length<=60);
});

test('the shell and the app write their titles from the same place',async()=>{
  const real=path.join(import.meta.dirname,'..','real');
  assert.equal(titleOf(await read(real,'index.html')),titles.home);
  const app=await read(real,'app.js'),portal=await read(real,'portal.js');
  assert.ok(portal.includes('titles.state(state.mapUF,UF[state.mapUF][0]):titles.home'));
  for(const call of ['title: deputyTitle(p)','title: senatorTitle(s)','title: titles.party(','title: titles.vote(','title: titles.votacoes','titles[route.id]'])assert.ok(app.includes(call),call);
  for(const [uf,name] of Object.entries(UFS))assert.ok(app.includes(`${uf}: ['${name}'`)||app.includes(`${uf}:['${name}'`),uf);
});

test('the sitemap takes lastmod from the collection date and leaves it out when there is none',()=>{
  const xml=sitemapXml(SITE,[],[],[],false,[],new Map([['/rankings','2026-12-05T02:00:00Z']]));
  assert.ok(xml.includes(`<loc>${SITE}/rankings</loc><lastmod>2026-12-04</lastmod>`));
  assert.ok(xml.includes(`<url><loc>${SITE}/sobre</loc></url>`));
});

test('a public build carries dates, structured data equal to the page, the questions page and llms.txt',()=>built({siteUrl:SITE,sitemap:true},async dist=>{
  const sitemap=await read(dist,'sitemap.xml'),lastmod=(to:string)=>new RegExp(`<loc>${SITE}${to}</loc>(?:<lastmod>([^<]*)</lastmod>)?`).exec(sitemap)?.[1];
  assert.equal(lastmod('/deputado/1-ana-souza'),'2026-12-20');
  assert.equal(lastmod('/estado/SP'),'2026-03-10');
  assert.equal(lastmod('/partido/pl'),'2026-11-09');
  assert.equal(lastmod('/presenca'),'2026-12-20');
  assert.equal(lastmod('/votacao/2635476-36'),'2026-11-09');
  assert.equal(lastmod('/sobre'),undefined);
  assert.ok(sitemap.includes(`<loc>${SITE}/perguntas</loc>`));

  for(const [file,trail] of [['deputado/1-ana-souza.html',['Clareia','Deputados de São Paulo','Ana Souza']],['estado/SP.html',['Clareia','São Paulo']],['partido/pl.html',['Clareia','Partido Liberal (PL)']],['votacao/2635476-36.html',['Clareia','Votações por partido','PL 5/2025']]] as const){
    assert.deepEqual(byType(await read(dist,file),'BreadcrumbList').itemListElement.map((i:{name:string})=>i.name),trail,file);
  }
  for(const file of ['estado/SP.html','partido/pl.html']){
    const html=await read(dist,file),list=byType(html,'ItemList');
    assert.equal(list.numberOfItems,2,file);
    for(const item of list.itemListElement)assert.ok(html.includes(`<a href="${item.url.slice(SITE.length)}">${item.name}</a>`),item.name);
  }
  const open=await read(dist,'dados-abertos.html'),dataset=byType(open,'Dataset');
  assert.equal(dataset.temporalCoverage,'2025-01/2025-12');
  assert.equal(dataset.license,undefined);
  for(const file of dataset.distribution)assert.ok(open.includes(`href="${file.contentUrl.slice(SITE.length)}"`),file.name);
  const home=ldOf(await read(dist,'index.html'))[0]['@graph'][1];
  assert.deepEqual(home.sameAs,['https://www.instagram.com/clareiaorg/','https://clareiaorg.substack.com']);

  const faq=await read(dist,'perguntas.html'),questions=byType(faq,'FAQPage').mainEntity;
  assert.equal(questions.length,9);
  assert.doesNotMatch(faq.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g,''),/<script/);
  assert.deepEqual([...faq.matchAll(/<h2>([^<]+)<\/h2>/g)].map(m=>m[1]),questions.map((q:{name:string})=>q.name));
  const page=bodyText(faq);
  for(const q of questions){
    assert.ok(page.includes(q.acceptedAnswer.text),q.name);
    const lead=visibleText(new RegExp(`<h2>${q.name.replace('?','\\?')}</h2>(<p>[\\s\\S]*?</p>)`).exec(faq)![1]),words=lead.split(' ').length;
    assert.ok(words>=40&&words<=60,`${q.name} ${words}: ${lead}`);
    assert.doesNotMatch(q.acceptedAnswer.text,/—|--/);
  }
  assert.match(page,/o maior total da cota parlamentar foi de Bruno Lima \(PL-SP\): R\$\s70\.000,00/);
  assert.match(page,/Bruno Lima teve o maior número de dias com falta sem justificativa no plenário: 9 dias/);
  assert.match(page,/somam R\$\s180\.000,00\. O total é parcial/);
  assert.ok((await read(dist,'sobre.html')).includes('<a href="/perguntas">Perguntas frequentes</a>'));

  const llms=await read(dist,'llms.txt');
  assert.ok(llms.includes(`(${SITE}/perguntas)`));
  assert.ok(llms.includes('janeiro a novembro de 2026, coletadas em 04/12/2026'));
  assert.ok(llms.includes('## Como citar'));
}));

test('a noindex build stays without sitemap and llms.txt and disallows everything',()=>built({siteUrl:SITE,noindex:true},async dist=>{
  for(const file of ['sitemap.xml','llms.txt'])await assert.rejects(fs.access(path.join(dist,file)));
  assert.equal(await read(dist,'robots.txt'),'User-agent: *\nDisallow: /\n');
}));
