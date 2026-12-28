import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {XMLParser} from 'fast-xml-parser';

export const USER_AGENT='Clareia/1.0 (+https://clareia.org)';
export const WINDOW_HOURS=72;
export const SUMMARY_MAX=400;
export const CAROUSEL_MAX=6,TOPIC_MAX=2;
export const CAROUSEL_MIN_PROBABILITY=0.5;
export const LOW_CONFIDENCE=0.25;
export const CLUSTER_THRESHOLD=0.4;
export const CLUSTER_MIN_SHARED=3;
export const MAX_FEED_BYTES=8*1024*1024;
export const TOPICS=['votacao','projeto','gastos-emendas','agenda','parlamentares','politica','justica','fora-do-escopo'] as const;
export type Topic=typeof TOPICS[number];
export const OUT_OF_SCOPE:Topic='fora-do-escopo';

export type NewsSource={id:string;name:string;feeds:string[];domains?:string[];note?:string};
export type NewsItem={id:string;outlet:string;outletName:string;title:string;url:string;publishedAt:string;summary:string};
export type ClassifiedItem=NewsItem&{topic:Topic;confidence:number;probability:number;clusterId:string};
export type FeedStatus={outlet:string;url:string;ok:boolean;items:number;error?:string};
export type Cluster={id:string;topic:Topic;items:ClassifiedItem[];outlets:string[];latest:string;important:boolean;representative:ClassifiedItem};
export type FetchLike=(url:string,init:{headers:Record<string,string>;signal:AbortSignal})=>Promise<{ok:boolean;status:number;headers:{get(name:string):string|null};arrayBuffer():Promise<ArrayBuffer>}>;
type Classification=Pick<ClassifiedItem,'topic'|'confidence'|'probability'>;
export type Classify=(text:string)=>Classification|Promise<Classification>;

const RULE_KEYWORDS={
  spending:[
    /\bcotas? parlamentar(?:es)?\b/, /\bcota para o exercicio\b/, /\bceaps?\b/, /\breembolsos?\b/, /\bverbas? de gabinete\b/,
    /\bemendas? parlamentar(?:es)?\b/, /\bemendas? pix\b/, /\bemendas? de relator\b/, /\bemendas? de bancada\b/, /\blicita(?:cao|coes)\b/,
    /\bdiarias\b/, /\bpassagens pagas\b/, /\bauxilio[- ]moradia\b/, /\bsalario de parlamentar\b/,
  ],
  spendingActions:[/\b(?:compras?|comprou)\b/, /\b(?:gasta|gastou|gastos?)\b/],
  spendingActors:[/\bcamara\b/, /\bsenado\b/, /\bdeputad[oa]s?\b/, /\bsenador(?:a|es|as)?\b/, /\bgabinetes?\b/, /\bcongresso\b/],
  voteActions:[
    /\b(?:(?<!\bcomissao )aprova|aprovou|aprovad[oa]s?)\b/, /\b(?:rejeita|rejeitou)\b/,
    /\b(?:votacao|votou|votaram)\b/, /\bderrubou (?:o )?veto\b/, /\bplacar\b/,
  ],
  voteActors:[/\bcamara\b/, /\bsenado\b/, /\bdeputados\b/, /\bsenadores\b/, /\bplenario\b/, /\bcongresso\b/, /\bcpi\b/],
  bills:[
    /\bprojetos? de lei\b/, /\bpl(?: +\d+\b|\.)/, /\bplp +\d+\b/, /\bpec +\d+\b/,
    /\bproposta de emenda\b/, /\bmedida provisoria\b/, /\brelator apresenta parecer\b/,
    /\bprotocola projeto\b/, /\btramitacao\b/, /\bcomissao aprova\b/,
  ],
  agenda:[/\bpauta da semana\b/, /\bvai votar\b/, /\bdeve votar\b/, /\bsessao de\b/, /\bagenda do congresso\b/, /\bnesta semana o congresso\b/, /\bconvocada (?:a )?sessao\b/],
  lawmakers:[/\bdeputad[oa]s?\b/, /\bsenador(?:a|es|as)?\b/],
  lawmakerEvents:[
    /\bcassacao\b/, /\bmandato\b/, /\bconselho de etica\b/, /\blicenca\b/, /\bfiliacao\b/,
    /\btroca de partido\b/,
  ],
  // Crime, investigations and court rulings go to justica when a court or a political actor is named, unless the story is about a vote or a bill; otherwise they stay out.
  crime:[
    /\bpf\b/, /\bpolicia (?:federal|civil|militar)\b/, /\boperacao\b/, /\bpres[oa]s?\b/, /\bprisao\b/, /\binvestigad[oa]s?\b/, /\binvestigacao\b/,
    /\bindiciad[oa]s?\b/, /\bdenuncia(?:do|da|dos|das)?\b/, /\bacusad[oa]s?\b/, /\bacusacao\b/, /\bcondenad[oa]s?\b/, /\bcondenacao\b/, /\breu\b/,
    /\bcrimes?\b/, /\bcorrupcao\b/, /\blavagem\b/, /\bdelacao\b/, /\bjulgamento\b/, /\bjulga\b/, /\binelegivel\b/, /\binelegibilidade\b/,
  ],
  courts:[/\bstf\b/, /\bstj\b/, /\bsupremo\b/, /\btribuna(?:l|is) superior(?:es)?\b/, /\btse (?:julga|decide|cassa|condena|nega|rejeita|mantem|torna)\b/],
  actors:[
    /\bdeputad[oa]s?\b/, /\bsenador(?:a|es|as)?\b/, /\bministr[oa]s?\b/, /\blula\b/, /\bbolsonaro\b/, /\bex-presidente\b/, /\balckmin\b/,
    /\bgovernador(?:a|es|as)?\b/, /\bprefeit[oa]s?\b/, /\bpartidos?\b/, /\bpolitic[oa]s?\b/, /\bcamara\b/, /\bsenado\b/, /\bcongresso\b/, /\bplanalto\b/,
  ],
  // International news and state or city legislatures are out unless the federal Congress is named.
  elsewhere:[
    /\bisrael(?:ense)?s?\b/, /\bgaza\b/, /\bnetanyahu\b/, /\beua\b/, /\bestados unidos\b/, /\btrump\b/, /\bchina\b/, /\brussia\b/, /\bucrania\b/,
    /\bargentina\b/, /\bvenezuela\b/, /\buniao europeia\b/, /\bpremie\b/, /\bprimeiro[- ]ministro\b/, /\bparlamento d[eoa]s?\b/,
    /\balerj\b/, /\balesp\b/, /\bcldf\b/, /\bassembleia legislativa\b/, /\bcamara municipal\b/, /\bvereador(?:a|es|as)?\b/,
  ],
  federal:[/\bcamara dos deputados\b/, /\bsenado\b/, /\bcongresso\b/, /\bdeputad[oa]s? federa(?:l|is)\b/, /\bsenador(?:a|es|as)?\b/],
  leadership:[/\bpresidente da camara\b/, /\bpresidente do senado\b/],
  politics:[
    /\bgoverno federal\b/, /\bplanalto\b/, /\bpresidente lula\b/, /\bministr[oa]s?\b/, /\bministerios?\b/,
    /\b(?:eleicao|eleicoes|eleitoral)\b/,
    /(?<!\b(?:tirar|tira|tirou) )\bpartidos?\b(?! (?:ao meio|em dois|em duas)\b)/,
    /\bcongresso\b/, /\bcamara dos deputados\b/, /\bsenado federal\b/, /\bgovernador(?:a|es|as)?\b/,
    /\bprefeit[oa]s?\b/, /\boposicao\b/, /\bbase aliada\b/, /\breforma ministerial\b/,
    /\bimpeachment\b/, /\bcpi\b/, /\bpesquisa de inten(?:cao|coes) de voto\b/,
    /\blula\b/, /\balckmin\b/, /\bbolsonaro\b/, /\bdiploma(?:cao|d[oa]s?)\b/, /\bposse presidencial\b/,
  ],
};

// NFKD turns full-width letters into plain ones; soft hyphens and zero-width marks would split a word the rules look for.
const normalize=(text:string)=>text.normalize('NFKD').replace(/[\u0300-\u036f\u00ad\u200b-\u200d\u2060\ufeff]/g,'').toLowerCase();

// Nobody reads a headline before it is published, so this list errs on the side of holding. It does not change the topic of an item.
const HOLD=[
  // One person in the headline: praise or blame for a named politician is never published without a reading. Plurals and the houses stay.
  /\b(?:deputad[oa]|senadora?|ministr[oa]|vereadora?|lula|bolsonaro|(?:ex-)?assessora?)\b/,
  // Accusation, police and courts
  /\bprend/, /\b(?:detid[oa]s?|detencao)\b/, /\bbusca e apreensao\b/, /\balvos?\b/, /\bsuspeit/, /\binquerito\b/,
  /\binvestig/, /\bprocessad[oa]s?\b/, /\b(?:processo|representacao|queixa) contra\b/, /\bacus[ao]/, /\bdenunci/, /\bindici(?:a|ou)/,
  /\bconden[aeo]/, /\breus\b/, /\b(?:vira|virou|virar|torna|tornou|tornar)(?:-se)? res?\b/, /\bcass(?:a|ou)/, /\bneg(?:a|am|ou|aram)\b/,
  /\bafast/, /\bsuspens[oa]s?\b/, /\bexpuls/, /\btornozeleira\b/, /\bforagid[oa]s?\b/, /\bsigilo\b/, /\bbloque(?:ia|io|ou)\b.{0,20}\bbens\b/, /\bindeniza/,
  /\bjustica (?:manda|determina|decide|suspende|bloqueia)\b/, /\b(?:mpf|pgr|ministerio publico)\b/, /\bflagrad[oa]s?\b/,
  // Wrongdoing
  /\b(?:propinas?|subornos?|peculato|rachadinha|improbidade|irregularidades?|esquema)\b/, /\bdesvi/, /\broub/, /\bfraud/,
  /\bsuperfatur/, /\bcaixa (?:dois|2)\b/, /\bgolp(?:e|es|ista|istas)\b/, /\bassedi/, /\bestupr/, /\bagr(?:ess|id|ed)/, /\bviolencia (?:domestica|sexual)\b/,
  /\b(?:socos?|tapas?|cuspiu|cuspe|bebad[oa]|embriag\w*|peg[oa]s? com|(?:bate|bateu|bater) (?:em|n[oa]))\b/, /\b(?:espanc|atir(?:a|ou)\b)/, /\bameac/, /\bracis/, /\b(?:homofob|transfob|nazis|pedofil|criminos|milicia)/, /\b(?:injuria|calunia|difamacao)\b/,
  /\b(?:matou|matar|assassin\w*|homicidio|feminicidio|trafico|organizacao criminosa)\b/, /(?<!\bzona da )\bmata\b(?! (?:atlantica|ciliar))/,
  // Insults and loaded words, which would read as Clareia taking a side
  /\b(?:ladr(?:ao|a|oes)|bandid[oa]s?|corrupt[oa]s?|genocidas?|mentiros[oa]s?|canalhas?|fascistas?|traidor(?:a|as|es)?|covardes?|hipocritas?|vagabund[oa]s?|idiotas?|imbeci(?:l|s))\b/, /\b(?:mente|mentiu|mentiras?|fake news)\b/,
  /\bcham\w*\b.{0,60}\bde\b/, /\b(?:xing|ofend|ofensa)/, /\bata(?:c|qu)/,
  /\b(?:vergonh|escandalo|polemic|revolt|vexame|deton|humilh|debocha|surt[ao]|chantag)/, /\b(?:farra|mamata|regalias?|privilegios?|lagosta|bate-boca|briga|empurr(?:a|am|ou|oes|ao)|chut(?:a|am|ou))\b/,
  /\b(?:nepotismo|soneg|embols|enriquec|lavagem de dinheiro|quebra de decoro)/, /\bcompra(?:r|m|va)? (?:de )?votos\b/, /\bcomprou votos\b/,
  // Tone about the houses themselves
  /\b(?:horror|inimig|impunidade|mordaca|balcao de negocios|orcamento secreto)/, /\bcompra\w* (?:de |o )?apoio\b/,
  // Opinion pieces and voting polls
  /^(?:opiniao|analise|editorial|coluna|artigo|charge)\b/, /\| ?(?:opiniao|analise|coluna)\b/,
  /\b(?:intencao de voto|intencoes de voto|pesquisa eleitoral|datafolha|quaest|ipec|atlas ?intel|parana pesquisas|poderdata|real time big data|vox populi)\b/,
  /\b(?:des)?aprovacao d[eo] (?:governo|lula)\b/,
];
// A word list cannot know every politician by name, so only a headline about an institution or its work goes out unread. "Senado: Fulano..." is about Fulano.
const INSTITUTION=/^(?:[ao]s? )?(?:camara(?! legislativa| municipal)|senado|congresso|plenario|comissao|cpi|cpmi|deputad[oa]s(?= )|senador[ae]s|parlamentares|governo|planalto|orcamento|pec|pl(?= \d)|plp|mp(?= \d)|medidas? provisorias?|projetos?|emendas?|pauta|votacao|sessao|reforma|lei)\b(?!:)/;
// Headlines are in sentence case, so a capital after the first word is a proper name. Only these names go out unread; a person or a party does not.
const NAMES=new Set(('a o as os camara deputados senado senadores federal congresso nacional plenario comissao cpi cpmi ccj cae conselho etica mesa diretora '
  +'governo uniao planalto executivo legislativo judiciario ministerio fazenda saude educacao previdencia constituicao justica stf supremo tse tcu '
  +'orcamento loa ldo diretrizes orcamentarias lei pec pl plp mp r pix imposto renda ir inss sus fgts fundeb mei simples bolsa familia banco central '
  +'brasil brasilia estado estados df rio grande sul norte nordeste sudeste amazonia mata atlantica zona dia natal').split(' '));
const namesSomeone=(title:string)=>title.trim().split(/[\s/\u2010-\u2015-]+/).slice(1).some(word=>{
  const name=word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'');return /(?:^|['’])\p{Lu}/u.test(name)&&!NAMES.has(normalize(name));
});
const OPINION_PATH=/\/\/piaui\.|\/(?:forum-opiniao|opiniao|editorial|colunas?|colunistas?|blogs?|charges?|analises?|vozes)[-\/]/i;
export const needsApproval=(title:string,url='')=>{
  const normalized=normalize(title).replace(/\s+/g,' ');
  return !INSTITUTION.test(normalized)||namesSomeone(title)||OPINION_PATH.test(url)||[...RULE_KEYWORDS.crime,...RULE_KEYWORDS.elsewhere,...HOLD].some(keyword=>keyword.test(normalized));
};

export function classifyByRules(text:string):Classification{
  const normalized=normalize(text).replace(/\s+/g,' ');
  const hits=(keywords:RegExp[])=>keywords.filter(keyword=>keyword.test(normalized)).length;
  const pairedHits=(keywords:RegExp[],context:RegExp[])=>{
    const count=hits(keywords),contextCount=hits(context);
    return count&&contextCount?count+contextCount:0;
  };
  const rules=RULE_KEYWORDS;
  const scores:[Topic,number][]=[
    ['gastos-emendas',hits(rules.spending)+pairedHits(rules.spendingActions,rules.spendingActors)],
    ['votacao',pairedHits(rules.voteActions,rules.voteActors)],
    ['projeto',hits(rules.bills)],
    ['agenda',hits(rules.agenda)],
    ['parlamentares',hits(rules.leadership)+pairedHits(rules.lawmakers,rules.lawmakerEvents)],
    ['politica',hits(rules.politics)],
  ];
  const legislative=scores[1][1]>0||scores[2][1]>0;
  if(hits(rules.elsewhere)&&!hits(rules.federal))return {topic:OUT_OF_SCOPE,confidence:0.9,probability:0.9};
  const justice=hits(rules.crime)+hits(rules.courts);
  const ceremony=/\b(?:diploma(?:cao|d[oa]s?)|cerimonia|posse)\b/.test(normalized);
  if(justice&&!legislative&&!ceremony){
    const named=hits(rules.courts)+hits(rules.actors);
    if(!named)return {topic:OUT_OF_SCOPE,confidence:0.9,probability:0.9};
    const confidence=justice+hits(rules.actors)>=2?0.9:0.6;
    return {topic:'justica',confidence,probability:confidence};
  }
  const match=scores.find(([,count])=>count>0);
  // A single general-politics word is too weak for the carousel (probability below CAROUSEL_MIN_PROBABILITY).
  const confidence=match?.[1]===1?(match[0]==='politica'?0.4:0.6):0.9;
  return {topic:match?.[0]??OUT_OF_SCOPE,confidence,probability:confidence};
}

const ENTITIES:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',hellip:'…',ndash:'–',mdash:'—',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”'};
const decodeEntities=(s:string)=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,e:string)=>{
  if(e[0]==='#'){const code=e[1]?.toLowerCase()==='x'?parseInt(e.slice(2),16):parseInt(e.slice(1),10);return Number.isFinite(code)&&code>0&&code<0x110000?String.fromCodePoint(code):' ';}
  return ENTITIES[e.toLowerCase()]??m;
});
const stripTags=(s:string)=>s.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi,' ').replace(/<[^>]*>/g,' ');
export function stripHtml(input:string,max=SUMMARY_MAX):string{
  const text=stripTags(decodeEntities(stripTags(input))).replace(/\s+/g,' ').trim();
  if(text.length<=max)return text;
  const cut=text.slice(0,max-1),space=cut.lastIndexOf(' ');
  return (space>max*0.6?cut.slice(0,space):cut).trimEnd()+'…';
}

export function decodeFeed(bytes:ArrayBuffer,contentType:string|null):string{
  const head=new TextDecoder('latin1').decode(bytes.slice(0,200));
  const label=/<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1]??/charset=([\w-]+)/i.exec(contentType??'')?.[1]??'utf-8';
  try{return new TextDecoder(label).decode(bytes);}catch{return new TextDecoder('utf-8').decode(bytes);}
}

const parser=new XMLParser({parseTagValue:false,parseAttributeValue:false,ignoreAttributes:false,attributeNamePrefix:'@_',trimValues:true,processEntities:true,htmlEntities:true,isArray:name=>['item','entry','link'].includes(name)});
const text=(v:unknown):string=>typeof v==='string'?v:typeof v==='number'?String(v):v&&typeof v==='object'&&'#text' in v?text((v as {'#text':unknown})['#text']):'';
type Node=Record<string,unknown>;
function linkOf(node:Node):string{
  const links=Array.isArray(node.link)?node.link:node.link?[node.link]:[];
  for(const l of links){
    if(typeof l==='string'&&l)return l;
    if(l&&typeof l==='object'){const o=l as Node,rel=text(o['@_rel']);if(text(o['@_href'])&&(!rel||rel==='alternate'))return text(o['@_href']);const t=text(o);if(t)return t;}
  }
  const guid=text(node.guid);return guid.startsWith('http')?guid:'';
}
const PT_MONTHS:Record<string,string>={jan:'Jan',fev:'Feb',mar:'Mar',abr:'Apr',mai:'May',jun:'Jun',jul:'Jul',ago:'Aug',set:'Sep',out:'Oct',nov:'Nov',dez:'Dec'};
export function parseDate(raw:string):Date{
  const direct=new Date(raw);
  if(!Number.isNaN(direct.valueOf()))return direct;
  return new Date(raw.replace(/^[^\d]*,\s*/,'').replace(/\b([a-zç]{3})\b/gi,(m,mo:string)=>PT_MONTHS[mo.toLowerCase()]??m));
}
export function httpsUrl(raw:string):string|null{
  try{
    const u=new URL(raw.trim().replace(/^https:\/\/redir\.folha\.com\.br\/redir\/[^*]*\*(?=https?:)/,''));
    if(u.protocol!=='https:')return null;
    u.hash='';
    for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k);
    return u.toString();
  }catch{return null;}
}
const tagText=(block:string,tag:string)=>{
  const m=new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`,'i').exec(block)?.[1]??'';
  return m.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,'$1').trim();
};
function looseItems(xml:string):Node[]{
  if(!/<(rss|feed|rdf:RDF)[\s>]/.test(xml))throw new Error('Feed não é RSS nem Atom');
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(m=>({title:tagText(m[1],'title'),link:tagText(m[1],'link'),description:tagText(m[1],'description'),pubDate:tagText(m[1],'pubDate')||tagText(m[1],'dc:date')}));
}
function feedNodes(xml:string):Node[]{
  let doc:Node;
  try{doc=parser.parse(xml) as Node;}catch{return looseItems(xml);}
  const rss=doc.rss as Node|undefined,atom=doc.feed as Node|undefined,rdf=doc['rdf:RDF'] as Node|undefined;
  if(!rss&&!atom&&!rdf)throw new Error('Feed não é RSS nem Atom');
  return ((rss?.channel as Node|undefined)?.item??atom?.entry??rdf?.item??[]) as Node[];
}
const MEDIA_PREFIX=/^(?:áudio|audio|vídeo|video|podcast|fotos|galeria|assista|ouça|ouca)\s*[:|–—-]\s*/i;
// Some feeds carry articles of other outlets (the UOL feed links to Folha), so the article's host names the outlet; the longest matching domain wins.
export function outletOf(url:string,sources:NewsSource[]):NewsSource|null{
  let host:string;try{host=new URL(url).hostname;}catch{return null;}
  let best:NewsSource|null=null,bestLength=0;
  for(const s of sources)for(const d of s.domains??[])if((host===d||host.endsWith('.'+d))&&d.length>bestLength){best=s;bestLength=d.length;}
  return best;
}
export function parseFeed(xml:string,source:Pick<NewsSource,'id'|'name'>):{items:NewsItem[];skipped:number}{
  const raw=feedNodes(xml);
  const items:NewsItem[]=[];let skipped=0;
  for(const n of raw){
    const title=stripHtml(text(n.title),300).replace(MEDIA_PREFIX,''),url=httpsUrl(linkOf(n)),when=parseDate(text(n.pubDate)||text(n.published)||text(n['dc:date'])||text(n.updated)||text(n.date));
    if(!title||!url||Number.isNaN(when.valueOf())){skipped++;continue;}
    const summary=stripHtml(text(n.description)||text(n.summary)||text(n['content:encoded'])||text(n.content));
    items.push({id:createHash('sha256').update(url).digest('hex').slice(0,16),outlet:source.id,outletName:source.name,title,url,publishedAt:when.toISOString(),summary});
  }
  return {items,skipped};
}

export const inWindow=(item:Pick<NewsItem,'publishedAt'>,now:Date,hours=WINDOW_HOURS)=>{
  const age=now.valueOf()-new Date(item.publishedAt).valueOf();
  return age<=hours*3600e3&&age>=-3600e3;
};
export function dedupeByUrl<T extends {url:string;publishedAt:string}>(items:T[]):T[]{
  const seen=new Map<string,T>();
  for(const it of items)if(!seen.has(it.url))seen.set(it.url,it);
  return [...seen.values()];
}

export async function fetchFeed(url:string,fetchImpl:FetchLike,timeoutMs=20000):Promise<string>{
  const res=await fetchImpl(url,{headers:{'user-agent':USER_AGENT,accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5'},signal:AbortSignal.timeout(timeoutMs)});
  if(!res.ok)throw new Error('HTTP '+res.status);
  const bytes=await res.arrayBuffer();
  if(bytes.byteLength>MAX_FEED_BYTES)throw new Error('Feed grande demais');
  return decodeFeed(bytes,res.headers.get('content-type'));
}

async function pool<T>(jobs:(()=>Promise<T>)[],size:number):Promise<T[]>{
  const out:T[]=new Array(jobs.length);let next=0;
  await Promise.all(Array.from({length:Math.min(size,jobs.length)},async()=>{for(;next<jobs.length;){const i=next++;out[i]=await jobs[i]();}}));
  return out;
}

export async function collectItems(sources:NewsSource[],fetchImpl:FetchLike,now:Date,concurrency=3){
  const jobs=sources.flatMap(s=>s.feeds.map(url=>async()=>{
    try{const {items,skipped}=parseFeed(await fetchFeed(url,fetchImpl),s);return {items,status:{outlet:s.id,url,ok:true,items:items.length,...(skipped?{error:`${skipped} entradas ignoradas (sem título, data ou URL https)`}:{})} as FeedStatus};}
    catch(e){return {items:[] as NewsItem[],status:{outlet:s.id,url,ok:false,items:0,error:e instanceof Error?e.message:String(e)} as FeedStatus};}
  }));
  const results=await pool(jobs,concurrency),all=results.flatMap(r=>r.items).flatMap(i=>{
    // A link to a host no source owns would show under the feed's name, so it is dropped when the feed lists its domains.
    const o=outletOf(i.url,sources);
    if(!o)return sources.find(s=>s.id===i.outlet)?.domains?.length?[]:[i];
    return o.id!==i.outlet?[{...i,outlet:o.id,outletName:o.name}]:[i];
  });
  const recent=all.filter(i=>inWindow(i,now));
  return {items:dedupeByUrl(recent).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.url.localeCompare(b.url)),feeds:results.map(r=>r.status),outsideWindow:all.length-recent.length};
}

const STOP=new Set('de da do das dos a o as os e em no na nos nas para por com um uma uns umas que ao aos se sobre apos apos ate entre sem mais como mas ou foi sao ser tem diz vai ha pelo pela pelos pelas seu sua seus suas este esta esse essa isso apos contra sob desde quando onde cada ja ainda'.split(' '));
export const tokens=(title:string)=>new Set(normalize(title).replace(/[^a-z0-9]+/g,' ').split(' ').filter(t=>t&&!STOP.has(t)&&(t.length>=3||/^\d+$/.test(t))));
export function similarity(a:Set<string>,b:Set<string>):{score:number;shared:number}{
  let shared=0;for(const t of a)if(b.has(t))shared++;
  const union=a.size+b.size-shared;
  return {score:union?shared/union:0,shared};
}

export function clusterItems<T extends NewsItem>(items:T[]):T[][]{
  const sorted=[...items].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.url.localeCompare(b.url));
  const groups:{seed:Set<string>;items:T[]}[]=[];
  for(const it of sorted){
    const t=tokens(it.title);let best:typeof groups[number]|null=null,bestScore=0;
    for(const g of groups){const {score,shared}=similarity(t,g.seed);if(shared>=CLUSTER_MIN_SHARED&&score>=CLUSTER_THRESHOLD&&score>bestScore){best=g;bestScore=score;}}
    if(best)best.items.push(it);else groups.push({seed:t,items:[it]});
  }
  return groups.map(g=>g.items);
}

export function topicOf(members:ClassifiedItem[]):Topic{
  const votes=new Map<Topic,{n:number;conf:number}>();
  for(const m of members){const v=votes.get(m.topic)??{n:0,conf:0};v.n++;v.conf+=m.confidence;votes.set(m.topic,v);}
  const ranked=[...votes.entries()].sort((a,b)=>b[1].n-a[1].n||(a[0]===OUT_OF_SCOPE?1:b[0]===OUT_OF_SCOPE?-1:0)||b[1].conf-a[1].conf);
  return ranked[0][0];
}

export function buildClusters(groups:ClassifiedItem[][]):Cluster[]{
  return groups.map(items=>{
    const topic=topicOf(items),outlets=[...new Set(items.map(i=>i.outletName))],pool=items.filter(i=>i.topic===topic);
    // A column counts as an outlet that covered the fact, but the headline shown comes from a news item when there is one.
    return {id:items[0].clusterId,topic,items,outlets,latest:items.reduce((m,i)=>i.publishedAt>m?i.publishedAt:m,''),important:outlets.length>=2,representative:pool.find(i=>!OPINION_PATH.test(i.url))??pool[0]??items[0]};
  });
}

const awaitsApproval=(c:Cluster)=>c.topic==='justica'||needsApproval(c.representative.title,c.representative.url);
export function pickCarousel(clusters:Cluster[],max=CAROUSEL_MAX):Cluster[]{
  const perTopic=new Map<string,number>();
  return clusters.filter(c=>c.important&&c.topic!==OUT_OF_SCOPE&&c.representative.probability>=CAROUSEL_MIN_PROBABILITY)
    .sort((a,b)=>b.latest.localeCompare(a.latest)||a.id.localeCompare(b.id))
    .filter(c=>{
      // Held groups have slots of their own: they must not take the place of a group that can be published.
      const key=c.topic+(awaitsApproval(c)?' retido':''),count=perTopic.get(key)??0;
      if(count>=TOPIC_MAX)return false;
      perTopic.set(key,count+1);
      return true;
    })
    // justica waits for the owner's approval at publication, so it must not push other topics out of the run.
    .filter((c,_,all)=>awaitsApproval(c)||all.filter(x=>!awaitsApproval(x)).indexOf(c)<max);
}

export async function classifyAll(items:NewsItem[],groups:NewsItem[][],classify:Classify):Promise<ClassifiedItem[][]>{
  const clusterOf=new Map<string,string>();
  groups.forEach((g,i)=>{for(const it of g)clusterOf.set(it.id,`c${String(i+1).padStart(3,'0')}`);});
  const result=new Map<string,ClassifiedItem>();
  for(const it of items){
    const {topic,confidence,probability}=await classify(`${it.title}\n${it.summary}`.slice(0,1200));
    result.set(it.id,{...it,topic,confidence,probability,clusterId:clusterOf.get(it.id)!});
  }
  return groups.map(g=>g.map(it=>result.get(it.id)!));
}

const POLITICAL=/\b(deputad[oa]s?|senador(?:a|es|as)?|camara dos deputados|senado|congresso|plenario|projeto de lei|pec|plp|medida provisoria|emendas?|votacao|votou|votam|cpi|lira|motta|alcolumbre)\b/;
export const looksPolitical=(i:Pick<NewsItem,'title'|'summary'>)=>POLITICAL.test(normalize(`${i.title} ${i.summary}`));

export function runId(now:Date):string{
  const p=(n:number)=>String(n).padStart(2,'0');
  return `news-${now.getFullYear()}${p(now.getMonth()+1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

export type RunResult={runId:string;generatedAt:string;items:ClassifiedItem[];clusters:Cluster[];carousel:Cluster[];feeds:FeedStatus[];outsideWindow:number;noFeed:NewsSource[]};
export const carouselEntry=(c:Cluster)=>({topic:c.topic,title:c.representative.title,outlet:c.representative.outletName,url:c.representative.url,publishedAt:c.representative.publishedAt,outlets:c.outlets,sources:c.items.map(i=>({outlet:i.outletName,url:i.url}))});

export function reviewMarkdown(r:RunResult):string{
  const low=r.items.filter(i=>i.topic!==OUT_OF_SCOPE&&i.confidence<LOW_CONFIDENCE),flagged=r.items.filter(i=>i.topic===OUT_OF_SCOPE&&looksPolitical(i)),failed=r.feeds.filter(f=>!f.ok||f.error);
  const held=r.carousel.filter(awaitsApproval);
  const line=(i:ClassifiedItem)=>`- [${i.outletName}] ${i.title} (${i.topic}, ${Math.round(i.confidence*100)}%) ${i.url}`;
  return [
    `# Revisão ${r.runId}`,'',
    `Itens mantidos: ${r.items.length}. Grupos importantes: ${r.clusters.filter(c=>c.important).length}. No carrossel: ${r.carousel.length}.`,'',
    `## Carrossel (${r.carousel.length})`,'',...(r.carousel.length?r.carousel.map(c=>`- ${c.representative.title} (${c.topic}, ${Math.round(Math.min(...c.items.filter(i=>i.topic===c.topic).map(i=>i.confidence))*100)}% de confiança da regra no pior item) - ${c.outlets.join(', ')} ${c.representative.url}`):['Nenhum item importante em escopo.']),'',
    `## Justiça aguardando aprovação (${held.length})`,'','Só entram na home as URLs listadas em approved.json na pasta das coletas (data/private/news/approved.json), por exemplo ["https://..."]. Manchetes de outros temas com palavras de crime, acusação, ataque ou opinião também ficam retidas até a aprovação.','',...(held.length?held.map(c=>`- ${c.representative.title} - ${c.outlets.join(', ')} ${c.representative.url}`):['Nenhum.']),'',
    `## Feeds com falha ou aviso (${failed.length})`,'',...(failed.length?failed.map(f=>`- ${f.outlet} ${f.url}: ${f.ok?'aviso':'FALHA'}${f.error?' - '+f.error:''}`):['Nenhum.']),'',
    `## Fontes sem feed público (${r.noFeed.length})`,'',...(r.noFeed.length?r.noFeed.map(s=>`- ${s.name}: ${s.note??'sem feed'}`):['Nenhuma.']),'',
    `## Tema em escopo com confiança da regra abaixo de ${LOW_CONFIDENCE*100}% (${low.length})`,'',...(low.length?low.map(line):['Nenhum.']),'',
    `## Fora do escopo com palavras políticas (${flagged.length})`,'',...(flagged.length?flagged.map(line):['Nenhum.']),'',
  ].join('\n');
}

export async function writeRun(r:RunResult,outRoot:string):Promise<string>{
  const dir=path.join(outRoot,r.runId);
  await fs.mkdir(outRoot,{recursive:true});
  await fs.mkdir(dir);
  const write=(name:string,body:string)=>fs.writeFile(path.join(dir,name),body);
  await write('items.json',JSON.stringify({runId:r.runId,generatedAt:r.generatedAt,windowHours:WINDOW_HOURS,feeds:r.feeds,items:r.items},null,2));
  await write('carousel.json',JSON.stringify({runId:r.runId,generatedAt:r.generatedAt,items:r.carousel.map(carouselEntry)},null,2));
  await write('review.md',reviewMarkdown(r));
  return dir;
}

export async function runCollection(opts:{sources:NewsSource[];fetchImpl:FetchLike;classify:Classify;now:Date}):Promise<RunResult>{
  const active=opts.sources.filter(s=>s.feeds.length),{items,feeds,outsideWindow}=await collectItems(active,opts.fetchImpl,opts.now);
  const groups=clusterItems(items),classified=await classifyAll(items,groups,opts.classify),clusters=buildClusters(classified);
  return {runId:runId(opts.now),generatedAt:opts.now.toISOString(),items:classified.flat().sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.url.localeCompare(b.url)),clusters,carousel:pickCarousel(clusters),feeds,outsideWindow,noFeed:opts.sources.filter(s=>!s.feeds.length)};
}
