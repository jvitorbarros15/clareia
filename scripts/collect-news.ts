import fs from 'node:fs/promises';
import path from 'node:path';
import {OUT_OF_SCOPE,classifyByRules,clusterItems,collectItems,runCollection,writeRun} from '../src/news.ts';
import type {NewsSource} from '../src/news.ts';

const HELP=`node node_modules/tsx/dist/cli.mjs scripts/collect-news.ts [--out-root data/private/news] [--dry-run]
Lê os feeds RSS/Atom de config/news-sources.json, classifica por tema com regras de palavras-chave e grava
items.json, carousel.json e review.md em <out-root>/news-AAAAMMDD-HHmm/. --dry-run só lê feeds e imprime contagens.`;

const args=process.argv.slice(2);
if(args.includes('--help')){console.log(HELP);process.exit(0);}
let outRoot='data/private/news',dry=false;
for(let i=0;i<args.length;i++){
  if(args[i]==='--dry-run')dry=true;
  else if(args[i]==='--out-root'&&args[i+1]&&!args[i+1].startsWith('--'))outRoot=args[++i];
  else throw new Error('Argumento inválido: '+args[i]);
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
  const result=await runCollection({sources,fetchImpl:fetch,classify:classifyByRules,now});
  const dir=await writeRun(result,path.resolve(outRoot));
  const perTopic:Record<string,number>={},perOutlet:Record<string,number>={};
  for(const i of result.items){perTopic[i.topic]=(perTopic[i.topic]??0)+1;perOutlet[i.outlet]=(perOutlet[i.outlet]??0)+1;}
  console.log(JSON.stringify({dir,items:result.items.length,outsideWindow:result.outsideWindow,perOutlet,perTopic,clusters:result.clusters.length,important:result.clusters.filter(c=>c.important).length,carousel:result.carousel.map(c=>({topic:c.topic,title:c.representative.title,outlets:c.outlets})),failedFeeds:result.feeds.filter(f=>!f.ok).length,outOfScope:perTopic[OUT_OF_SCOPE]??0},null,2));
}
