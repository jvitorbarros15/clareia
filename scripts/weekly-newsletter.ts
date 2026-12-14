import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Page} from 'playwright';
import {withLock} from '../src/lock.ts';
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

export type SavedSnapshot=Snapshot&{
  date?:string;
  completedDates?:string[];
};

export type BoxRect={top:number;bottom:number;left:number;right:number;width:number;height:number};
export type VoteCaptureBounds={
  viewport:{width:number;height:number};
  clip:{top:number;bottom:number;left:number;right:number};
  result:BoxRect|null;
  partyRows:BoxRect[];
  totalPartyRows:number;
};

const REPO=path.join(import.meta.dirname,'..');
const NEWSLETTER_DIR=path.join(REPO,'content','newsletter');
const GENERATED_IMAGES=['banner.jpg','votacao.jpg'] as const;
const VOTE_VIEWPORT={width:1100,height:900} as const;
// Compact screenshot CSS keeps the official result and first 3 party rows inside 1100x900 without a sticky header occluding them.
const VOTE_SCREENSHOT_CSS=[
  '.snow { display: none !important; }',
  '#detail[open] { overflow-y: auto !important; }',
  '#detail .visitor-poll, #detail .vote-more { display: none !important; }',
  '#detail .dialog-header { position: static !important; padding: 14px 26px 12px !important; }',
  '#detail .dialog-body { padding: 14px 26px 20px !important; }',
  '#detail .vote-detail-title { margin-bottom: 6px !important; }',
  '#detail .vote-result { margin: 0 0 10px !important; padding: 10px 0 12px !important; }',
  '#detail .vote-clamp-box { margin: 0 0 8px !important; }',
  '#detail .vote-clamp-box > p { display: -webkit-box !important; -webkit-box-orient: vertical !important; -webkit-line-clamp: 2 !important; line-clamp: 2 !important; overflow: hidden !important; }',
  '#detail .vote-legend { margin: 6px 0 4px !important; }',
  '#detail .party-vote-toggle { padding: 8px 4px !important; gap: 6px !important; }',
].join('\n');

const POSITION_AND_MEASURE_VOTE=`(() => {
  const toRect = el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
  };
  const dialog = document.querySelector('#detail[open]');
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  if (!dialog) {
    return { viewport, clip: { top: 0, bottom: 0, left: 0, right: 0 }, result: null, partyRows: [], totalPartyRows: 0 };
  }
  const measureClip = () => {
    const d = dialog.getBoundingClientRect();
    let top = Math.max(0, d.top);
    const header = dialog.querySelector('.dialog-header');
    if (header && getComputedStyle(header).position === 'sticky') {
      top = Math.max(top, header.getBoundingClientRect().bottom);
    }
    return {
      top,
      bottom: Math.min(viewport.height, d.bottom),
      left: Math.max(0, d.left),
      right: Math.min(viewport.width, d.right),
    };
  };
  window.scrollTo(0, 0);
  dialog.scrollTop = 0;
  const result = dialog.querySelector('.vote-result');
  const rows = [...dialog.querySelectorAll('.party-vote-rows .party-vote-row')];
  const targetRows = rows.slice(0, 3);
  if (result && targetRows.length > 0) {
    const clip = measureClip();
    const resRect = result.getBoundingClientRect();
    const lastRect = targetRows[targetRows.length - 1].getBoundingClientRect();
    const avail = clip.bottom - clip.top;
    const span = lastRect.bottom - resRect.top;
    if (resRect.top < clip.top || lastRect.bottom > clip.bottom) {
      const slack = Math.max(0, avail - span);
      const margin = Math.min(12, slack / 2);
      if (lastRect.bottom > clip.bottom) {
        const shift = lastRect.bottom - (clip.bottom - margin);
        const maxShift = resRect.top - (clip.top + margin);
        dialog.scrollTop += Math.round(Math.max(0, Math.min(shift, maxShift)));
      } else {
        dialog.scrollTop -= Math.round(Math.max(0, (clip.top + margin) - resRect.top));
      }
    }
  }
  return {
    viewport,
    clip: measureClip(),
    result: result ? toRect(result) : null,
    partyRows: targetRows.map(toRect),
    totalPartyRows: rows.length,
  };
})()`;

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

function parseBaseUrl(base:string):URL{
  let url:URL;
  try{
    url=new URL(base);
  }catch{
    throw new Error(`--base inválido: ${base}`);
  }
  if(!/^https?:$/.test(url.protocol)){
    throw new Error(`--base deve usar http ou https: ${base}`);
  }
  return url;
}

export function resolveBaseUrl(base:string,relPath:string):string{
  const url=parseBaseUrl(base);
  const prefix=url.pathname.replace(/\/+$/,'');
  const suffix=relPath.replace(/^\/+/,'');
  url.pathname=`${prefix}/${suffix}`;
  url.hash='';
  return url.toString();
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
  const url=parseBaseUrl(base);
  if(!isValidIsoDate(date)){
    throw new Error(`--date deve estar no formato YYYY-MM-DD: ${date}`);
  }
  return {base:url.toString(),date};
}

async function fetchJson<T>(url:string):Promise<T>{
  const res=await fetch(url);
  if(!res.ok)throw new Error(`Falha ao buscar ${url}: HTTP ${res.status}`);
  return await res.json() as T;
}

async function fetchText(url:string,optional=false):Promise<string|null>{
  const res=await fetch(url);
  if(optional&&res.status===404)return null;
  if(!res.ok)throw new Error(`Falha ao buscar ${url}: HTTP ${res.status}`);
  return await res.text();
}

async function fetchPublishedSnapshot(base:string):Promise<Snapshot>{
  const manifestUrl=resolveBaseUrl(base,'/manifest.json');
  const manifest=await fetchJson<PublishedManifest>(manifestUrl);
  if(!manifest||typeof manifest.base!=='string'||!Array.isArray(manifest.years)||!manifest.years.length){
    throw new Error(`Manifesto inválido em ${manifestUrl}`);
  }
  const manifestBase=manifest.base.replace(/^\/+|\/+$/g,'');
  const normManifest={...manifest,base:manifestBase};
  const sortedYears=[...manifest.years].sort((a,b)=>a.year-b.year);
  const years:{year:number;summary:PublishedSummary;attendanceText:string|null}[]=[];

  for(const entry of sortedYears){
    const folder=yearFolderOf(normManifest,entry.year);
    const summaryUrl=resolveBaseUrl(base,`/${folder}/summary.json`);
    const summary=await fetchJson<PublishedSummary>(summaryUrl);
    if(!summary||!summary.scope||!Array.isArray(summary.scope.months)){
      throw new Error(`Resumo inválido para ${entry.year} em ${summaryUrl}`);
    }
    const attendanceText=await fetchText(resolveBaseUrl(base,`/${folder}/presenca.json`),true);
    years.push({year:entry.year,summary,attendanceText});
  }

  const votesUrl=resolveBaseUrl(base,`/${manifestBase}/votacoes/index.json`);
  const votesIndex=await fetchJson<PublishedVotesIndex>(votesUrl);
  if(!votesIndex||!Array.isArray(votesIndex.votes)){
    throw new Error(`Índice de votações inválido em ${votesUrl}`);
  }
  return buildSnapshot({years,votesIndex});
}

async function readPreviousSnapshot(file:string):Promise<SavedSnapshot|null>{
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
  if(obj.date!==undefined&&(typeof obj.date!=='string'||!isValidIsoDate(obj.date))){
    throw new Error(`Snapshot anterior inválido em ${file}`);
  }
  if(obj.completedDates!==undefined&&(!Array.isArray(obj.completedDates)||!obj.completedDates.every(d=>typeof d==='string'&&isValidIsoDate(d)))){
    throw new Error(`Snapshot anterior inválido em ${file}`);
  }
  return parsed as SavedSnapshot;
}

function isCompletedDate(prev:SavedSnapshot|null,date:string):boolean{
  return prev!==null&&(prev.date===date||Boolean(prev.completedDates?.includes(date)));
}

export function validateVoteCaptureBounds(bounds:VoteCaptureBounds):string[]{
  const issues:string[]=[];
  const left=Math.max(0,bounds.clip.left);
  const right=Math.min(bounds.viewport.width,bounds.clip.right);
  const top=Math.max(0,bounds.clip.top);
  const bottom=Math.min(bounds.viewport.height,bounds.clip.bottom);
  if(right<=left||bottom<=top){
    return ['painel da votação fora da área visível'];
  }
  const checkBox=(label:string,box:BoxRect|null)=>{
    if(!box||box.width<=0||box.height<=0){
      issues.push(`${label} ausente ou sem dimensões`);
      return;
    }
    if(box.top<top-0.5||box.bottom>bottom+0.5||box.left<left-0.5||box.right>right+0.5){
      issues.push(`${label} fora do recorte (${Math.round(box.top)}..${Math.round(box.bottom)}px vs ${Math.round(top)}..${Math.round(bottom)}px)`);
    }
  };
  checkBox('resultado da votação',bounds.result);
  const expectedRows=Math.min(3,bounds.totalPartyRows);
  if(expectedRows===0){
    issues.push('nenhuma linha de partido encontrada');
  }else if(bounds.partyRows.length<expectedRows){
    issues.push(`esperadas ${expectedRows} linhas de partido, encontradas ${bounds.partyRows.length}`);
  }else{
    for(let i=0;i<expectedRows;i++){
      checkBox(`linha de partido ${i+1}`,bounds.partyRows[i]);
    }
  }
  return issues;
}

export async function captureVoteScreenshot(page:Page,voteUrl:string,outPath:string):Promise<void>{
  const response=await page.goto(voteUrl,{waitUntil:'domcontentloaded',timeout:30000});
  if(!response||!response.ok()){
    throw new Error(`Falha ao abrir ${voteUrl}: HTTP ${response?.status()??'sem resposta'}`);
  }
  await page.addStyleTag({content:VOTE_SCREENSHOT_CSS});
  await page.waitForSelector('#detail[open] .vote-result',{timeout:20000});
  await page.waitForSelector('#detail[open] .party-vote-rows .party-vote-row',{timeout:20000});
  await page.evaluate('document.fonts.ready');
  const bounds=await page.evaluate(POSITION_AND_MEASURE_VOTE) as VoteCaptureBounds;
  const issues=validateVoteCaptureBounds(bounds);
  if(issues.length){
    throw new Error(`Captura de ${voteUrl} fora do viewport ${VOTE_VIEWPORT.width}x${VOTE_VIEWPORT.height}: ${issues.join('; ')}`);
  }
  await page.screenshot({
    path:outPath,
    type:'jpeg',
    quality:88,
  });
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
  const iconUrl=resolveBaseUrl(base,'/icon.svg');
  const iconSvg=await fetchText(iconUrl);
  if(!iconSvg||!iconSvg.includes('<svg')){
    throw new Error(`Logo inválida recebida de ${iconUrl}`);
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
      const voteUrl=resolveBaseUrl(base,votePath(featuredVote.id));
      const voteContext=await browser.newContext({
        viewport:VOTE_VIEWPORT,
        reducedMotion:'reduce',
        deviceScaleFactor:1,
      });
      try{
        const page=await voteContext.newPage();
        await captureVoteScreenshot(page,voteUrl,path.join(outDir,'votacao.jpg'));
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

export async function runWeeklyNewsletter(options:{
  base:string;
  date:string;
  newsletterDir?:string;
  renderImagesFn?:typeof renderImages;
}):Promise<{outDir:string;changed:boolean}>{
  const base=parseBaseUrl(options.base).toString();
  const {date}=options;
  if(!isValidIsoDate(date)){
    throw new Error(`--date deve estar no formato YYYY-MM-DD: ${date}`);
  }
  const newsletterDir=options.newsletterDir??NEWSLETTER_DIR;
  const snapshotFile=path.join(newsletterDir,'snapshot.json');
  const lockFile=path.join(newsletterDir,'snapshot.lock');
  const outDir=path.join(newsletterDir,date);

  return await withLock(async()=>{
    const prev=await readPreviousSnapshot(snapshotFile);
    if(isCompletedDate(prev,date)){
      throw new Error(`Edição de ${date} já concluída em ${outDir}; nenhum arquivo foi alterado`);
    }

    const next=await fetchPublishedSnapshot(base);
    const diff=diffSnapshots(prev,next);

    const md=renderPostMarkdown(diff,next,{date});
    const html=renderPostHtml(diff,next,{date});

    await fs.mkdir(outDir,{recursive:true});
    await fs.writeFile(path.join(outDir,'post.md'),md,'utf8');
    await fs.writeFile(path.join(outDir,'post.html'),html,'utf8');

    if(diff.changed){
      await (options.renderImagesFn??renderImages)({base,outDir,diff,next,date});
    }else{
      await removeGeneratedImages(outDir);
    }

    // Save the snapshot only after posts and images succeed, so any failure keeps last week's baseline intact.
    const completedDates=[...new Set([...(prev?.completedDates??[]),...(prev?.date?[prev.date]:[]),date])].sort();
    const saved:SavedSnapshot={...next,date,completedDates};
    const tmpFile=`${snapshotFile}.${process.pid}.${randomUUID()}.tmp`;
    try{
      await fs.writeFile(tmpFile,JSON.stringify(saved,null,2)+'\n','utf8');
      await fs.rename(tmpFile,snapshotFile);
    }catch(err){
      await fs.rm(tmpFile,{force:true}).catch(()=>{});
      throw err;
    }

    return {outDir,changed:diff.changed};
  },lockFile);
}

async function main():Promise<void>{
  const {base,date}=parseArgs(process.argv.slice(2));
  const {outDir,changed}=await runWeeklyNewsletter({base,date});
  console.log(changed
    ?`Rascunho e imagens salvos em ${outDir}`
    :`Sem alterações: rascunho salvo em ${outDir} (imagens ignoradas)`);
}

function isDirectRun():boolean{
  const entry=process.argv[1];
  if(!entry)return false;
  const a=path.resolve(entry);
  const b=path.resolve(fileURLToPath(import.meta.url));
  return process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
}

if(isDirectRun()){
  await main();
}
