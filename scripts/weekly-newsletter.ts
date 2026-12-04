import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildSnapshot,
  diffSnapshots,
  newsletterHeadline,
  newsletterSubhead,
  pickFeaturedVote,
  renderBannerHtml,
  renderPostHtml,
  renderPostMarkdown,
} from '../src/newsletter.ts';
import type {PublishedSummary,PublishedVotesIndex,Snapshot,SnapshotDiff} from '../src/newsletter.ts';
import {DEFAULT_SITE_URL,votePath} from '../src/prerender.ts';
import {yearFolderOf} from '../src/year-view.ts';

type PublishedManifest={
  base:string;
  defaultYear?:number;
  years:{year:number;months:number[]}[];
};

const REPO=path.join(import.meta.dirname,'..');
const NEWSLETTER_DIR=path.join(REPO,'content','newsletter');
const SNAPSHOT_FILE=path.join(NEWSLETTER_DIR,'snapshot.json');
const GENERATED_IMAGES=['banner.jpg','votacao.jpg'] as const;

function todayIso():string{
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Sao_Paulo',
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
  }).formatToParts(new Date());
  const part=(type:string)=>parts.find(p=>p.type===type)?.value??'';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function isValidIsoDate(value:string):boolean{
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!m)return false;
  const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
  const dt=new Date(Date.UTC(year,month-1,day));
  return dt.getUTCFullYear()===year&&dt.getUTCMonth()===month-1&&dt.getUTCDate()===day;
}

function parseArgs(argv:string[]):{base:string;date:string}{
  let base=DEFAULT_SITE_URL;
  let date=todayIso();
  for(const arg of argv){
    if(arg.startsWith('--base=')){
      base=arg.slice('--base='.length);
    }else if(arg.startsWith('--date=')){
      date=arg.slice('--date='.length);
    }else{
      throw new Error(`Argumento não reconhecido: ${arg}`);
    }
  }
  let url:URL;
  try{
    url=new URL(base);
  }catch{
    throw new Error(`--base inválido: ${base}`);
  }
  if(!/^https?:$/.test(url.protocol)){
    throw new Error(`--base deve usar http ou https: ${base}`);
  }
  if(!isValidIsoDate(date)){
    throw new Error(`--date deve estar no formato YYYY-MM-DD: ${date}`);
  }
  return {base:url.toString().replace(/\/+$/,''),date};
}

async function fetchJson<T>(url:string,optional=false):Promise<T|null>{
  const res=await fetch(url);
  if(optional&&res.status===404)return null;
  if(!res.ok)throw new Error(`Falha ao buscar ${url}: HTTP ${res.status}`);
  return await res.json() as T;
}

async function fetchText(url:string,optional=false):Promise<string|null>{
  const res=await fetch(url);
  if(optional&&res.status===404)return null;
  if(!res.ok)throw new Error(`Falha ao buscar ${url}: HTTP ${res.status}`);
  return await res.text();
}

async function fetchPublishedSnapshot(base:string,requireVotesIndex=false):Promise<Snapshot>{
  const manifest=await fetchJson<PublishedManifest>(`${base}/manifest.json`);
  if(!manifest||typeof manifest.base!=='string'||!Array.isArray(manifest.years)||!manifest.years.length){
    throw new Error(`Manifesto inválido em ${base}/manifest.json`);
  }
  const manifestBase=manifest.base.replace(/^\/+|\/+$/g,'');
  const normManifest={...manifest,base:manifestBase};
  const sortedYears=[...manifest.years].sort((a,b)=>a.year-b.year);
  const years:{year:number;summary:PublishedSummary;attendanceText:string|null}[]=[];

  for(const entry of sortedYears){
    const folder=yearFolderOf(normManifest,entry.year);
    const summary=await fetchJson<PublishedSummary>(`${base}/${folder}/summary.json`);
    if(!summary||!summary.scope||!Array.isArray(summary.scope.months)){
      throw new Error(`Resumo inválido para ${entry.year} em ${base}/${folder}/summary.json`);
    }
    const attendanceText=await fetchText(`${base}/${folder}/presenca.json`,true);
    years.push({year:entry.year,summary,attendanceText});
  }

  const votesUrl=`${base}/${manifestBase}/votacoes/index.json`;
  const votesIndex=await fetchJson<PublishedVotesIndex>(votesUrl,!requireVotesIndex);
  if(requireVotesIndex&&!votesIndex){
    throw new Error(`Índice de votações ausente em ${votesUrl}`);
  }
  return buildSnapshot({years,votesIndex});
}

async function readPreviousSnapshot(file:string):Promise<Snapshot|null>{
  let raw:string;
  try{
    raw=await fs.readFile(file,'utf8');
  }catch(err){
    if((err as NodeJS.ErrnoException).code==='ENOENT')return null;
    throw err;
  }
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)){
    throw new Error(`Snapshot anterior inválido em ${file}`);
  }
  const obj=parsed as Record<string,unknown>;
  if(!obj.years||typeof obj.years!=='object'||Array.isArray(obj.years)||!Array.isArray(obj.votes)){
    throw new Error(`Snapshot anterior inválido em ${file}`);
  }
  return parsed as Snapshot;
}

async function loadChromium(){
  try{
    return (await import('playwright')).chromium;
  }catch(err){
    throw new Error('Playwright ausente. Rode npm ci e npx playwright install chromium',{cause:err});
  }
}

async function renderImages(input:{
  base:string;
  outDir:string;
  diff:SnapshotDiff;
  next:Snapshot;
  date:string;
}):Promise<void>{
  const {base,outDir,diff,next,date}=input;
  const iconSvg=await fetchText(`${base}/icon.svg`);
  if(!iconSvg||!iconSvg.includes('<svg')){
    throw new Error(`Logo inválida recebida de ${base}/icon.svg`);
  }
  const bannerHtml=renderBannerHtml({
    iconSvg,
    headline:newsletterHeadline(diff,date),
    subhead:newsletterSubhead(diff),
  });
  const featuredVote=pickFeaturedVote(diff,next);

  const chromium=await loadChromium();
  const browser=await chromium.launch();
  try{
    const bannerContext=await browser.newContext({
      viewport:{width:1200,height:630},
      offline:true,
      serviceWorkers:'block',
      deviceScaleFactor:1,
    });
    try{
      await bannerContext.route('**/*',route=>route.abort());
      const page=await bannerContext.newPage();
      await page.setContent(bannerHtml,{waitUntil:'load'});
      await page.evaluate('Promise.all([...document.images].map(i => i.decode()))');
      await page.screenshot({
        path:path.join(outDir,'banner.jpg'),
        type:'jpeg',
        quality:88,
      });
    }finally{
      await bannerContext.close();
    }

    if(featuredVote){
      const voteUrl=`${base}${votePath(featuredVote.id)}`;
      const voteContext=await browser.newContext({
        viewport:{width:1100,height:900},
        reducedMotion:'reduce',
        deviceScaleFactor:1,
      });
      try{
        const page=await voteContext.newPage();
        const response=await page.goto(voteUrl,{waitUntil:'domcontentloaded',timeout:30000});
        if(!response||!response.ok()){
          throw new Error(`Falha ao abrir ${voteUrl}: HTTP ${response?.status()??'sem resposta'}`);
        }
        // Keep the interactive visitor poll out of the static screenshot so the result and first 3 party rows stay visible.
        await page.addStyleTag({content:'#detail .visitor-poll { display: none !important; }'});
        await page.waitForSelector('#detail[open] .vote-result',{timeout:20000});
        await page.waitForSelector('#detail[open] .party-vote-rows',{timeout:20000});
        await page.evaluate('document.fonts.ready');
        await page.screenshot({
          path:path.join(outDir,'votacao.jpg'),
          type:'jpeg',
          quality:88,
        });
      }finally{
        await voteContext.close();
      }
    }else{
      await fs.rm(path.join(outDir,'votacao.jpg'),{force:true});
    }
  }finally{
    await browser.close();
  }
}

async function removeGeneratedImages(outDir:string):Promise<void>{
  for(const file of GENERATED_IMAGES){
    await fs.rm(path.join(outDir,file),{force:true});
  }
}

async function main():Promise<void>{
  const {base,date}=parseArgs(process.argv.slice(2));
  const prev=await readPreviousSnapshot(SNAPSHOT_FILE);
  const next=await fetchPublishedSnapshot(base,(prev?.votes.length??0)>0);
  const diff=diffSnapshots(prev,next);

  const md=renderPostMarkdown(diff,next,{date});
  const html=renderPostHtml(diff,next,{date});

  const outDir=path.join(NEWSLETTER_DIR,date);
  await fs.mkdir(outDir,{recursive:true});
  await fs.writeFile(path.join(outDir,'post.md'),md,'utf8');
  await fs.writeFile(path.join(outDir,'post.html'),html,'utf8');

  if(diff.changed){
    await renderImages({base,outDir,diff,next,date});
  }else{
    await removeGeneratedImages(outDir);
  }

  // Save the snapshot only after posts and images succeed, so any failure keeps last week's baseline intact.
  const tmpFile=`${SNAPSHOT_FILE}.tmp`;
  await fs.writeFile(tmpFile,JSON.stringify(next,null,2)+'\n','utf8');
  await fs.rename(tmpFile,SNAPSHOT_FILE);

  console.log(diff.changed
    ?`Rascunho e imagens salvos em ${outDir}`
    :`Sem alterações: rascunho salvo em ${outDir} (imagens ignoradas)`);
}

await main();
