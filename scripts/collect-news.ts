import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {OUT_OF_SCOPE,PAUSE_FILE,TOPICS,clusterItems,collectItems,pauseReason,runCollection,writeRun} from '../src/news.ts';
import type {Classify,NewsSource,Topic} from '../src/news.ts';

const MODEL='kev:4b-q4_K_M',OLLAMA=(process.env.NEWS_OLLAMA??'http://127.0.0.1:11434').replace(/\/$/,'');
const HELP=`node node_modules/tsx/dist/cli.mjs scripts/collect-news.ts [--out-root data/private/news] [--dry-run]
Lê os feeds RSS/Atom de config/news-sources.json, classifica por tema com o kev local (Ollama) e grava
items.json, carousel.json e review.md em <out-root>/news-AAAAMMDD-HHmm/. --dry-run só lê feeds e imprime contagens.
Exige o Ollama em ${OLLAMA} com o modelo ${MODEL}, exceto em --dry-run.`;

const CRITERIA:Record<Topic,string>={
  votacao:'A vote in the Chamber of Deputies or the Senate plenary or a committee: approved, rejected, postponed or obstructed (votação, aprovou, rejeitou, placar).',
  projeto:'A bill, constitutional amendment (PEC), provisional measure or other proposal moving through Congress, without a vote being the main fact (projeto, PL, PEC, MP, relator, comissão).',
  'gastos-emendas':'Public spending by Congress or parliamentarians: parliamentary amendments (emendas), the quota for parliamentary activity, congressional budget, payroll or perks.',
  agenda:'What Congress will do: the agenda, schedule, sessions, hearings and the week ahead in the Chamber or the Senate.',
  parlamentares:'Important general news about deputies and senators acting in their office: speeches, party moves, leadership elections, committee posts, positions on legislation.',
  'fora-do-escopo':'Everything else. Always this topic: crimes, police operations, investigations, indictments, trials or accusations against any individual (including politicians); decisions, rulings, judgments or sessions of the STF, TSE, STJ or any other court, and appointments to courts, unless the item is about a vote or a bill in the Chamber of Deputies or the Senate; sports, entertainment, economy and markets, international news, courts, state or city governments, executive branch decisions without Congress.',
};

async function kev(state:string):Promise<{topic:Topic;confidence:number;probability:number}>{
  const res=await fetch(`${OLLAMA}/v1/systemone`,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(60e3),body:JSON.stringify({model:MODEL,keep_alive:'2m',state,questions:{topic:{type:'choice',instructions:'Classify this Brazilian news item (title and feed summary) by the topic it is about. News about crimes, investigations or accusations against individuals is always fora-do-escopo.',criteria:CRITERIA}}})});
  if(!res.ok)throw new Error(`Ollama respondeu ${res.status}: ${(await res.text()).slice(0,200)}`);
  const body=await res.json() as {answers?:Record<string,Answer>}&Record<string,unknown>;
  type Answer={choice?:string;confidence?:number;probabilities?:Record<string,number>};
  const answer=(body.answers?.topic??body.topic) as Answer|undefined,choice=answer?.choice as Topic|undefined;
  if(!choice||!TOPICS.includes(choice))throw new Error('Resposta do kev sem tema válido');
  const r3=(n:number)=>Math.round(n*1000)/1000;
  return {topic:choice,confidence:r3(answer?.confidence??0),probability:r3(answer?.probabilities?.[choice]??0)};
}

const classify:Classify=async state=>{
  try{return await kev(state);}
  catch(first){
    try{return await kev(state);}
    catch(e){throw new Error(`Classificação falhou, execução abortada sem gravar nada (Ollama ${OLLAMA}, modelo ${MODEL}): ${(e instanceof Error?e.message:String(e))}`,{cause:first});}
  }
};

const args=process.argv.slice(2);
if(args.includes('--help')){console.log(HELP);process.exit(0);}
let outRoot='data/private/news',dry=false;
for(let i=0;i<args.length;i++){
  if(args[i]==='--dry-run')dry=true;
  else if(args[i]==='--out-root'&&args[i+1]&&!args[i+1].startsWith('--'))outRoot=args[++i];
  else throw new Error('Argumento inválido: '+args[i]);
}

if(!dry){
  const paused=await pauseReason(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'));
  if(paused!==null){console.error(`Coleta pausada: ${PAUSE_FILE} existe (${paused}). O Ollama não foi chamado. Apague o arquivo para voltar a rodar.`);process.exit(1);}
}
const sources=JSON.parse(await fs.readFile('config/news-sources.json','utf8')) as NewsSource[];
if(!Array.isArray(sources)||sources.some(s=>!s.id||!s.name||!Array.isArray(s.feeds)))throw new Error('config/news-sources.json inválido');
const now=new Date();

if(dry){
  const {items,feeds,outsideWindow}=await collectItems(sources.filter(s=>s.feeds.length),fetch,now);
  const groups=clusterItems(items),perOutlet:Record<string,number>={};
  for(const i of items)perOutlet[i.outlet]=(perOutlet[i.outlet]??0)+1;
  console.log(JSON.stringify({dryRun:true,items:items.length,outsideWindow,perOutlet,clusters:groups.length,candidateImportant:groups.filter(g=>new Set(g.map(i=>i.outlet)).size>=2).length,failedFeeds:feeds.filter(f=>!f.ok).map(f=>({outlet:f.outlet,url:f.url,error:f.error}))},null,2));
}else{
  const result=await runCollection({sources,fetchImpl:fetch as never,classify,now});
  const dir=await writeRun(result,path.resolve(outRoot));
  const perTopic:Record<string,number>={},perOutlet:Record<string,number>={};
  for(const i of result.items){perTopic[i.topic]=(perTopic[i.topic]??0)+1;perOutlet[i.outlet]=(perOutlet[i.outlet]??0)+1;}
  console.log(JSON.stringify({dir,items:result.items.length,outsideWindow:result.outsideWindow,perOutlet,perTopic,clusters:result.clusters.length,important:result.clusters.filter(c=>c.important).length,carousel:result.carousel.map(c=>({topic:c.topic,title:c.representative.title,outlets:c.outlets})),failedFeeds:result.feeds.filter(f=>!f.ok).length,outOfScope:perTopic[OUT_OF_SCOPE]??0},null,2));
}
