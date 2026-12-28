import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {CAROUSEL_MAX,CAROUSEL_MIN_PROBABILITY,SUMMARY_MAX,USER_AGENT,buildClusters,classifyByRules,clusterItems,collectItems,decodeFeed,inWindow,looksPolitical,parseDate,parseFeed,pickCarousel,runCollection,stripHtml,topicOf,tokens,writeRun} from '../src/news.ts';
import type {Classify,ClassifiedItem,FetchLike,NewsItem,NewsSource,Topic} from '../src/news.ts';

const NOW=new Date('2026-12-03T20:00:00Z'),hoursAgo=(h:number)=>new Date(NOW.valueOf()-h*3600e3).toUTCString();
const rss=(items:string)=>`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>T</title>${items}</channel></rss>`;
const rssItem=(title:string,link:string,date:string,desc='')=>`<item><title><![CDATA[${title}]]></title><link>${link}</link><pubDate>${date}</pubDate><description>${desc}</description></item>`;
const source=(id:string,feeds:string[]=['https://'+id+'.test/feed']):NewsSource=>({id,name:id.toUpperCase(),feeds});
const reply=(body:string|Uint8Array,type='application/xml',status=200)=>{
  const bytes=typeof body==='string'?new TextEncoder().encode(body):body;
  return {ok:status<400,status,headers:{get:(n:string)=>n.toLowerCase()==='content-type'?type:null},arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer};
};
const item=(outlet:string,title:string,hours=1,topic:Topic='projeto',confidence=0.5):ClassifiedItem=>({id:outlet+title,outlet,outletName:outlet.toUpperCase(),title,url:`https://${outlet}.test/${encodeURIComponent(title)}`,publishedAt:new Date(NOW.valueOf()-hours*3600e3).toISOString(),summary:'',topic,confidence,probability:confidence,clusterId:'c'});

test('RSS items keep title, https URL, date and a stripped summary; non-https, undated and untitled entries are skipped',()=>{
  const xml=rss([
    rssItem('Câmara aprova <b>projeto</b>','https://a.test/x?utm_source=t&id=1#frag','Wed, 03 Dec 2026 10:00:00 GMT','&lt;p&gt;Texto &amp;amp; mais&lt;/p&gt;&lt;img src=&quot;x.jpg&quot;&gt;'),
    rssItem('Sem https','http://a.test/y','Wed, 03 Dec 2026 10:00:00 GMT'),
    rssItem('Sem data','https://a.test/z','not a date'),
    rssItem('','https://a.test/w','Wed, 03 Dec 2026 10:00:00 GMT'),
  ].join(''));
  const {items,skipped}=parseFeed(xml,{id:'a',name:'A'});
  assert.equal(skipped,3);assert.equal(items.length,1);
  assert.deepEqual({...items[0],id:undefined},{id:undefined,outlet:'a',outletName:'A',title:'Câmara aprova projeto',url:'https://a.test/x?id=1',publishedAt:'2026-12-03T10:00:00.000Z',summary:'Texto & mais'});
});
test('Atom entries use the alternate link, published/updated and summary or content',()=>{
  const xml=`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Senado adia votação</title><link rel="self" href="https://b.test/self"/><link rel="alternate" href="https://b.test/a1"/><published>2026-12-03T09:00:00-03:00</published><summary>Resumo curto</summary></entry><entry><title>Outra</title><link href="https://b.test/a2"/><updated>2026-12-03T08:00:00Z</updated><content type="html">&lt;p&gt;Conteúdo&lt;/p&gt;</content></entry></feed>`;
  const {items}=parseFeed(xml,{id:'b',name:'B'});
  assert.deepEqual(items.map(i=>[i.title,i.url,i.publishedAt,i.summary]),[['Senado adia votação','https://b.test/a1','2026-12-03T12:00:00.000Z','Resumo curto'],['Outra','https://b.test/a2','2026-12-03T08:00:00.000Z','Conteúdo']]);
});
test('a feed that is neither RSS nor Atom is an error',()=>{
  assert.throws(()=>parseFeed('<html><body>oops</body></html>',{id:'a',name:'A'}),/RSS nem Atom/);
});
test('malformed XML falls back to a tolerant item reader',()=>{
  const xml=`<rss version="2.0"><channel><item><title>Áudio: CMO aprova</title><link>https://s.test/1</link><description><p">Texto com tag quebrada</description><pubDate>2026-12-03T21:03:33Z</pubDate></item></channel></rss>`;
  const {items}=parseFeed(xml,{id:'s',name:'S'});
  assert.deepEqual(items.map(i=>[i.title,i.url,i.summary]),[['CMO aprova','https://s.test/1','Texto com tag quebrada']]);
});
test('media prefixes like "Áudio:" and "Vídeo -" are dropped from titles, other prefixes stay',()=>{
  const xml=rss(['Áudio: CCJ aprova projeto','VÍDEO - Senado vota PEC','Podcast | Semana no Congresso','ASSISTA: Senado aprova projeto','Ao vivo: Câmara vota orçamento','Câmara: comissão aprova PL'].map((t,i)=>rssItem(t,`https://a.test/${i}`,'Wed, 03 Dec 2026 10:00:00 GMT')).join(''));
  assert.deepEqual(parseFeed(xml,{id:'a',name:'A'}).items.map(i=>i.title),['CCJ aprova projeto','Senado vota PEC','Semana no Congresso','Senado aprova projeto','Ao vivo: Câmara vota orçamento','Câmara: comissão aprova PL']);
});
test('the article host names the outlet: longest listed domain wins, unknown hosts are dropped',async()=>{
  const sources:NewsSource[]=[{id:'uol',name:'UOL',feeds:['https://uol.test/feed'],domains:['uol.com.br']},{id:'folha',name:'Folha',feeds:[],domains:['folha.uol.com.br']},{id:'piaui',name:'piauí',feeds:[],domains:['piaui.folha.uol.com.br']}];
  const feed=rss([['F','https://www1.folha.uol.com.br/poder/a.shtml'],['P','https://piaui.folha.uol.com.br/b/'],['U','https://noticias.uol.com.br/c.htm'],['X','https://outro.test/d']].map(([t,u])=>rssItem(t,u,hoursAgo(1))).join(''));
  const {items}=await collectItems(sources,async()=>reply(feed),NOW);
  assert.deepEqual(Object.fromEntries(items.map(i=>[i.title,[i.outlet,i.outletName]])),{F:['folha','Folha'],P:['piaui','piauí'],U:['uol','UOL']});
});
test('every configured outlet lists the domains of its articles',async()=>{
  const sources=JSON.parse(await fs.readFile('config/news-sources.json','utf8')) as NewsSource[];
  for(const s of sources)assert.ok(s.domains?.length,s.id);
});
test('non-UTF-8 feeds are decoded by their declared charset and Portuguese dates parse',()=>{
  const latin1=Uint8Array.from([...'<?xml version="1.0" encoding="ISO-8859-1"?><rss><channel><item><title>A</title></item></channel></rss>'.replace('A','Petróleo')].map(c=>c.charCodeAt(0)));
  assert.match(decodeFeed(latin1.buffer as ArrayBuffer,null),/Petróleo/);
  assert.match(decodeFeed(Uint8Array.from([0x50,0xe9]).buffer as ArrayBuffer,'text/xml;charset=ISO-8859-1'),/Pé/);
  assert.equal(parseDate('Sex, 04 Dez 2026 00:31:00 -0200').toISOString(),'2026-12-04T02:31:00.000Z');
});
test('Folha redirect links are unwrapped to the article URL',()=>{
  const xml=rss(rssItem('Painel','https://redir.folha.com.br/redir/online/poder/rss091/*https://www1.folha.uol.com.br/colunas/painel/2026/12/a.shtml','Wed, 03 Dec 2026 10:00:00 GMT'));
  assert.equal(parseFeed(xml,{id:'folha',name:'Folha'}).items[0].url,'https://www1.folha.uol.com.br/colunas/painel/2026/12/a.shtml');
});

test('stripHtml removes tags, scripts and entities and caps the summary',()=>{
  assert.equal(stripHtml('<p>Olá&nbsp;<b>mundo</b></p><script>alert(1)</script><style>p{}</style> &#233; &lt;b&gt;x&lt;/b&gt;'),'Olá mundo é x');
  const long=stripHtml('palavra '.repeat(200));
  assert.ok(long.length<=SUMMARY_MAX);assert.ok(long.endsWith('…'));
  assert.equal(stripHtml('curto'),'curto');
});

test('only items from the last 72 hours stay, and a URL is kept once',async()=>{
  const feed=rss([rssItem('Dentro','https://a.test/in',hoursAgo(71)),rssItem('Fora','https://a.test/out',hoursAgo(73)),rssItem('Futuro distante','https://a.test/future',hoursAgo(-48))].join(''));
  const dup=rss(rssItem('Dentro de novo','https://a.test/in',hoursAgo(70))+rssItem('Outro','https://b.test/other',hoursAgo(2)));
  const calls:{url:string;ua:string}[]=[];
  const fetchImpl:FetchLike=async(url,init)=>{calls.push({url,ua:init.headers['user-agent']});return url.includes('broken')?reply('x','text/plain',500):reply(url.includes('b.test')?dup:feed);};
  const {items,feeds,outsideWindow}=await collectItems([source('a'),source('b'),source('broken')],fetchImpl,NOW);
  assert.deepEqual(items.map(i=>i.url).sort(),['https://a.test/in','https://b.test/other']);
  assert.equal(outsideWindow,2);
  assert.deepEqual(feeds.map(f=>[f.outlet,f.ok]),[['a',true],['b',true],['broken',false]]);
  assert.match(feeds[2].error!,/HTTP 500/);
  assert.ok(calls.every(c=>c.ua===USER_AGENT));
  assert.equal(inWindow({publishedAt:new Date(NOW.valueOf()-72*3600e3).toISOString()},NOW),true);
  assert.equal(inWindow({publishedAt:new Date(NOW.valueOf()-72*3600e3-1000).toISOString()},NOW),false);
});

test('titles about the same fact cluster together, unrelated titles do not',()=>{
  const a=item('g1','Câmara aprova projeto para regular concorrência em mercados digitais'),b=item('camara','Câmara aprova projeto que regulamenta concorrência de mercados digitais'),c=item('uol','Samuel Lino é eleito o craque do Brasileirão');
  const groups=clusterItems([a,b,c]);
  assert.equal(groups.length,2);
  assert.deepEqual(groups.find(g=>g.length===2)!.map(i=>i.outlet).sort(),['camara','g1']);
  assert.ok(tokens('Câmara aprova o projeto de lei').has('camara'));
  assert.equal(clusterItems([item('a','Moraes mantém julgamento'),item('b','Moraes arquiva inquérito')]).length,2);
});
test('important needs at least two different outlets',()=>{
  const same=buildClusters(clusterItems([item('g1','Senado adia votação de projeto sobre agências reguladoras',2),item('g1','Senado adia votação do projeto sobre agências reguladoras',1)]).map(g=>g.map(i=>({...i,clusterId:'c1'}))));
  assert.equal(same.length,1);assert.equal(same[0].important,false);
  const two=buildClusters(clusterItems([item('g1','Senado adia votação de projeto sobre agências reguladoras',2),item('poder360','Senado adia projeto sobre agências reguladoras',1)]).map(g=>g.map(i=>({...i,clusterId:'c1'}))));
  assert.equal(two[0].important,true);assert.deepEqual(two[0].outlets.sort(),['G1','PODER360']);
});
test('classification uses the first matching topic and counts distinct keyword hits',()=>{
  const cases:[string,Topic,number][]=[
    ['Senado gasta R$ 1 milhão com compra de iPhones para gabinetes','gastos-emendas',0.9],
    ['Câmara aprova PEC da segurança em primeiro turno','votacao',0.9],
    ['Deputado apresenta projeto de lei que proíbe celulares nas escolas','projeto',0.6],
    ['Prefeito anuncia reforma ministerial','politica',0.9],
    ['STF julga recurso de ex-presidente sobre inelegibilidade','justica',0.9],
    ['Polícia Civil prende suspeito de roubo em SP','fora-do-escopo',0.9],
    ['Lula e Alckmin são diplomados no TSE para novo mandato','politica',0.9],
    ['Lula e Alckmin são diplomados no Tribunal Superior Eleitoral','politica',0.9],
    ['PF prende deputado em operação contra desvio de emendas','justica',0.9],
    ['Câmara aprova projeto que endurece pena para crimes contra mulheres','votacao',0.9],
    ['Flamengo vence o Palmeiras','fora-do-escopo',0.9],
    ['Parlamento de Israel aprova novo primeiro-ministro','fora-do-escopo',0.9],
    ['Alerj adia votação de projeto que reajusta salário do governador','fora-do-escopo',0.9],
    ['Conselho de Ética abre processo de cassação contra deputado','parlamentares',0.9],
    ['Comissão aprova texto no Senado','projeto',0.6],
    ['PL 123 entra em tramitação','projeto',0.9],
    ['PL. 123 recebe parecer','projeto',0.6],
    ['Congresso divulga a pauta da semana','agenda',0.6],
    ['STF publica nota sobre decisão do STF','justica',0.6],
    ['Ações da empresa sobem após compra de avião','fora-do-escopo',0.9],
    ['Oferta especial inclui plano PL sem desconto','fora-do-escopo',0.9],
    ['Galho partido ao meio cai na estrada','fora-do-escopo',0.9],
    ['Universidade amplia cotas raciais no vestibular','fora-do-escopo',0.9],
    ['Deputado usa cota parlamentar para fretar jatinho','gastos-emendas',0.6],
  ];
  for(const [title,topic,confidence] of cases){
    assert.deepEqual(classifyByRules(title),{topic,confidence,probability:confidence},title);
  }
});
test('cluster topic is the majority and a tie goes to the in-scope topic',()=>{
  assert.equal(topicOf([item('a','x',1,'votacao'),item('b','x',1,'votacao'),item('c','x',1,'projeto')]),'votacao');
  assert.equal(topicOf([item('a','x',1,'votacao',0.9),item('b','x',1,'fora-do-escopo',0.2)]),'votacao');
});

const pair=(n:number,topic:Topic,hours:number)=>{
  const words=['orcamento anual comissao mista','reforma tributaria regulamentacao imposto','emendas rastreio codigo unico','agenda semana plenario sessao','maioridade penal comissao constituicao','agencias reguladoras quarentena indicacao'][n];
  return [item('g1',`${words} ${n}a`,hours,topic),item('folha',`${words} ${n}b`,hours+1,topic)];
};
test('the carousel keeps at most 4 important in-scope clusters, newest first, one representative each',()=>{
  const all=[...pair(0,'votacao',6),...pair(1,'projeto',5),...pair(2,'gastos-emendas',4),...pair(3,'agenda',3),...pair(4,'votacao',2),...pair(5,'projeto',1)];
  const clusters=buildClusters(clusterItems(all).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  assert.equal(clusters.filter(c=>c.important).length,6);
  const picked=pickCarousel(clusters,4);
  assert.equal(picked.length,4);
  assert.deepEqual(picked.map(c=>c.representative.title.endsWith('5a')||c.representative.title.endsWith('4a')||c.representative.title.endsWith('3a')||c.representative.title.endsWith('2a')),[true,true,true,true]);
  assert.ok(picked.every((c,i)=>i===0||picked[i-1].latest>=c.latest));
  assert.ok(picked.every(c=>c.outlets.length===2));
});
test('held justica clusters do not take carousel slots from other topics',()=>{
  const all=[...pair(0,'justica',1),...pair(1,'justica',2),...pair(2,'votacao',3),...pair(3,'agenda',4)];
  const clusters=buildClusters(clusterItems(all).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  const picked=pickCarousel(clusters,2);
  assert.equal(picked.filter(c=>c.topic!=='justica').length,2);
  assert.equal(picked.filter(c=>c.topic==='justica').length,2);
});
test('out-of-scope clusters and single-outlet clusters never reach the carousel',()=>{
  const clusters=buildClusters(clusterItems([...pair(0,'fora-do-escopo',1),item('g1','Câmara vota PEC dos precatórios hoje',1,'votacao')]).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  assert.equal(pickCarousel(clusters).length,0);
});

test('the carousel keeps the two newest important clusters per topic',()=>{
  const all=[...pair(0,'politica',3),...pair(1,'politica',2),...pair(2,'politica',1),...pair(3,'agenda',4)];
  const clusters=buildClusters(clusterItems(all).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  assert.ok(clusters.every(c=>c.important));
  assert.deepEqual(pickCarousel(clusters.reverse()).map(c=>c.id),['c0','c1','c3']);
});

test('held clusters do not take the topic slots of clusters that can be published',()=>{
  const held=(n:number,h:number)=>pair(n,'politica',h).map(i=>({...i,title:'Lula ataca '+i.title}));
  const clusters=buildClusters(clusterItems([...held(0,1),...held(1,2),...held(2,3),...pair(3,'politica',4),...pair(4,'politica',5),...pair(5,'politica',6)]).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  assert.equal(clusters.length,6);
  assert.deepEqual(pickCarousel(clusters).map(c=>c.id),['c0','c1','c3','c4']);
});
test('the headline shown comes from a news item when a column is the newest item of the cluster',()=>{
  const [a,b]=pair(0,'votacao',1),column={...a,publishedAt:NOW.toISOString(),url:'https://g1.test/colunas/fulano/1'};
  const [c]=buildClusters([[column,b]]);
  assert.equal(c.representative.url,b.url);assert.equal(c.outlets.length,2);
  assert.equal(buildClusters([[column]])[0].representative.url,column.url);
});

test('a cluster enters the carousel only if its representative has topic probability of at least 0.5',()=>{
  const cluster=(n:number,probability:number)=>pair(n,'votacao',n+1).map(i=>({...i,probability}));
  const clusters=buildClusters(clusterItems([...cluster(0,0.49),...cluster(1,0.5),...cluster(2,0.9)]).map((g,i)=>g.map(it=>({...it,clusterId:'c'+i}))));
  assert.equal(CAROUSEL_MIN_PROBABILITY,0.5);
  assert.equal(clusters.filter(c=>c.important).length,3);
  assert.deepEqual(pickCarousel(clusters).map(c=>c.representative.probability).sort(),[0.5,0.9]);
});
test('the floor looks at the representative, which is the newest item with the cluster topic',()=>{
  const [a,b]=pair(0,'votacao',1),low={...a,probability:0.3},high={...b,probability:0.8};
  const [c]=buildClusters(clusterItems([low,high]).map(g=>g.map(it=>({...it,clusterId:'c0'}))));
  assert.equal(c.representative.probability,0.3);
  assert.equal(pickCarousel([c]).length,0);
});
test('a run whose topic probabilities stay under the floor produces an empty carousel',async()=>{
  const feed=rss(rssItem('Senado adia votação de projeto sobre agências reguladoras','https://g1.test/1',hoursAgo(1))),feed2=rss(rssItem('Senado adia projeto sobre agências reguladoras','https://folha.test/1',hoursAgo(1)));
  const fetchImpl:FetchLike=async url=>reply(url.includes('g1')?feed:feed2);
  const low=await runCollection({sources:[source('g1'),source('folha')],fetchImpl,classify:async()=>({topic:'votacao',confidence:0.2,probability:0.45}),now:NOW});
  assert.equal(low.clusters.filter(c=>c.important).length,1);assert.equal(low.carousel.length,0);
  const ok=await runCollection({sources:[source('g1'),source('folha')],fetchImpl,classify:async()=>({topic:'votacao',confidence:0.2,probability:0.55}),now:NOW});
  assert.equal(ok.carousel.length,1);
});

test('political keywords are detected without accents or case',()=>{
  assert.equal(looksPolitical({title:'DEPUTADO é investigado',summary:''}),true);
  assert.equal(looksPolitical({title:'Votação adiada',summary:''}),true);
  assert.equal(looksPolitical({title:'Flamengo vence',summary:'Jogo no Maracanã'}),false);
});

test('a full run writes items, carousel and review, never links news to a person, and caps the carousel',async()=>{
  const sources=[source('g1'),source('folha'),{id:'o-globo',name:'O Globo',feeds:[],note:'sem feed'}];
  const feeds:Record<string,string>={};
  for(const out of ['g1','folha']){
    feeds[`https://${out}.test/feed`]=rss([0,1,2,3,4,5].map(n=>{
      const w=['Lula anuncia reforma ministerial e troca ministros do governo federal','Senado aprova orçamento anual','Congresso votou a reforma tributária','Emendas de relator ganham código único','Pauta da semana inclui audiência pública','Projeto de lei altera a maioridade penal'][n];
      return rssItem(`${w} ${out==='g1'?'a':'b'}`,`https://${out}.test/${n}`,hoursAgo(n+1),'<p>Resumo</p>');
    }).join('')+rssItem('Time vence clássico','https://'+out+'.test/esporte',hoursAgo(1)));
  }
  const fetchImpl:FetchLike=async url=>reply(feeds[url]);
  const result=await runCollection({sources,fetchImpl,classify:classifyByRules,now:NOW});
  assert.equal(result.items.length,14);assert.equal(result.carousel.length,CAROUSEL_MAX);assert.equal(result.noFeed.length,1);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-news-'));
  try{
    const run=await writeRun(result,dir);
    assert.match(path.basename(run),/^news-\d{8}-\d{4}$/);
    const items=JSON.parse(await fs.readFile(path.join(run,'items.json'),'utf8')),carousel=JSON.parse(await fs.readFile(path.join(run,'carousel.json'),'utf8')),review=await fs.readFile(path.join(run,'review.md'),'utf8');
    assert.equal(items.items.length,14);assert.ok(items.items.every((i:any)=>i.topic&&typeof i.confidence==='number'&&!('person' in i)));
    assert.equal(carousel.items.length,CAROUSEL_MAX);assert.ok(carousel.items.every((c:any)=>c.outlets.length===2&&c.url.startsWith('https://')));
    assert.match(review,/O Globo: sem feed/);assert.match(review,/Tema em escopo com confiança da regra abaixo de 25%/);
    assert.ok(carousel.items.some((c:any)=>c.topic==='politica'));
    await assert.rejects(writeRun(result,dir),/EEXIST/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('when the classifier fails the whole run fails and nothing is written',async()=>{
  const fetchImpl:FetchLike=async()=>reply(rss(rssItem('Câmara vota projeto','https://g1.test/1',hoursAgo(1))));
  const classify:Classify=async()=>{throw new Error('Falha de classificação');};
  await assert.rejects(runCollection({sources:[source('g1')],fetchImpl,classify,now:NOW}),/Falha de classificação/);
});
test('items with no feed list are never fetched',async()=>{
  let calls=0;
  const fetchImpl:FetchLike=async()=>{calls++;return reply(rss(''));};
  const result=await runCollection({sources:[{id:'x',name:'X',feeds:[]}],fetchImpl,classify:async()=>({topic:'projeto',confidence:1,probability:1}),now:NOW});
  assert.equal(calls,0);assert.equal(result.items.length,0);assert.equal(result.carousel.length,0);
});
