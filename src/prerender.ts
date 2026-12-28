import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import type {Person} from './model.ts';
import {ceilingUse,tenthsOf} from './ceiling-use.ts';
import {cutoffLine} from './year-view.ts';
import type {CeilingUse} from './ceiling-use.ts';
import type {MonthSummary,SiteSummary,SupplierCell,SupplierSummary} from './site-summary.ts';
import type {SiteAttendancePerson} from './attendance-site.ts';
import type {SenatorYearRecord} from './senado-publication.ts';
import {apiDocsInner,loadSpec} from './api-docs.ts';
import {ceilingLine,DISCLAIMER} from './share-facts.ts';
import type {ShareFact} from './share-facts.ts';
import {PARTIES} from './parties.ts';
import type {OpenData} from './open-data.ts';

const REPO=path.join(import.meta.dirname,'..');
export const DEFAULT_SITE_URL='https://clareia.org';
export const UFS:Record<string,string>={AC:'Acre',AL:'Alagoas',AM:'Amazonas',AP:'Amapá',BA:'Bahia',CE:'Ceará',DF:'Distrito Federal',ES:'Espírito Santo',GO:'Goiás',MA:'Maranhão',MG:'Minas Gerais',MS:'Mato Grosso do Sul',MT:'Mato Grosso',PA:'Pará',PB:'Paraíba',PE:'Pernambuco',PI:'Piauí',PR:'Paraná',RJ:'Rio de Janeiro',RN:'Rio Grande do Norte',RO:'Rondônia',RR:'Roraima',RS:'Rio Grande do Sul',SC:'Santa Catarina',SE:'Sergipe',SP:'São Paulo',TO:'Tocantins'};
const MONTHS=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MONTH_ABBR=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const ICON='/icon-512.png';
export const SHARE_WIDTH=1200,SHARE_HEIGHT=630;

// real/pages.js is the one copy of the page texts and titles: the browser loads it as a script, and here it is run in an empty sandbox.
function loadPages():StaticPages{
  const sandbox:{window:{ClareiaPages?:StaticPages}}={window:{}};
  vm.runInNewContext(readFileSync(path.join(REPO,'real','pages.js'),'utf8'),sandbox);
  if(!sandbox.window.ClareiaPages)throw new Error('real/pages.js não define ClareiaPages');
  return sandbox.window.ClareiaPages;
}
export const PAGES=loadPages();
export const loadStaticPages=async()=>PAGES;

export type SiteOptions={approvedNames?:string[];siteUrl?:string;sitemap?:boolean;noindex?:boolean;shareImages?:boolean};
export type ResolvedOptions={siteUrl:string;sitemap:boolean;noindex:boolean;shareImages:boolean};

export function resolveOptions(options:SiteOptions={}):ResolvedOptions{
  const sitemap=Boolean(options.sitemap),noindex=Boolean(options.noindex);
  if(sitemap&&noindex)throw new Error('--sitemap e --noindex não podem ser usados juntos');
  let url:URL;
  try{url=new URL(options.siteUrl||DEFAULT_SITE_URL);}catch{throw new Error('--site-url inválido');}
  if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new Error('--site-url deve ser só a origem, como https://exemplo.com');
  return {siteUrl:url.origin,sitemap,noindex,shareImages:Boolean(options.shareImages)};
}

export const esc=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const plain=(value:string)=>value.replace(/\s+/g,' ').trim();
const ACTIVITY_TEXT_MAX=280;
const clip=(value:string,max=ACTIVITY_TEXT_MAX)=>{
  const text=plain(value);
  if(text.length<=max)return text;
  const chars=[...text];
  return chars.length<=max?text:`${chars.slice(0,max-1).join('').trimEnd()}…`;
};
const norm=(value:string)=>value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
// The same rule as slugOf and deputyPath in real/app.js: the page and the app must agree on the address.
export const slugOf=(name:string)=>norm(name).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
export const deputyPath=(officialId:number,name:string)=>`/deputado/${officialId}-${slugOf(name)}`;
export const senatorPath=(senatorId:number,name:string)=>`/senador/${senatorId}-${slugOf(name)}`;
export const statePath=(uf:string)=>`/estado/${uf}`;
const partyPath=(slug:string)=>`/partido/${slug}`;
const SAFE_VOTE_ID=/^[A-Za-z0-9._-]+$/;
export function safeVoteId(id:string):string{
  if(!SAFE_VOTE_ID.test(id)||id==='.'||id==='..'||id.toLowerCase()==='index')throw new Error(`Identificador de votação inválido: ${id}`);
  return id;
}
export const votePath=(id:string)=>`/votacao/${safeVoteId(id)}`;
export const money=(cents:number)=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/^-/,'−');

export type DeputyYear={period:Period;cents:number;noExercise:boolean;heldMonths:number[];exerciseReviewMonths?:number[];exercisedMonths?:number;hasCells:boolean;use?:CeilingUse};
export type DeputyActivityVote={id:string;date:string;description:string;matters:string[];category:string};
export type DeputyActivityBill={id:number;type:string;number:number;year:number;summary:string};
export type DeputyContent={years?:DeputyYear[];suppliers?:{cells:SupplierCell[];labels:string[]};months?:readonly Pick<MonthSummary,'month'|'cents'|'held'>[];attendance?:{labels:string[];person:SiteAttendancePerson}|null;votes?:DeputyActivityVote[];keyVoteIds?:ReadonlySet<string>;hasAttendance?:boolean;bills?:DeputyActivityBill[];peers?:Deputy[];peerNames?:ReadonlyMap<number,string>};
export type SenatorYearTotal={year:number;totalCents:number;records:number;collectedAt?:string|null};
export type Deputy={id:number;name:string;uf:string|null;ufNote:string|null;party:string|null;partyBefore:string|null;partyNote:string|null;partyInReview:boolean;lastConfirmedParty:string|null;partySource?:string|null;partySourceDate?:string|null;sourceUrl:string;exercisedMonths:number;noExercise:boolean;heldMonths:number[];exerciseReviewMonths:number[];comparable:boolean;cents:number;hasCells:boolean;projects:number|null;categories?:{category:string;cents:number}[];use?:CeilingUse;social?:{network:string;url:string}[]};
export type Senator={senatorId:number;year:number;name:string|null;totalCents:number;records:number;months:SenatorYearRecord['months'];review:SenatorYearRecord['review'];collectedAt?:string|null;photo?:string|null;byType?:Record<string,number>;byMonth?:Record<string,Record<string,number>>;suppliers?:Record<string,number>;years?:SenatorYearTotal[]};
export type PartyVote={id:string;date:string;description:string;objects:{billId:number|null;title:string|null;summary?:string|null}[];declared:{yes:number;no:number;other:number};approved:string|boolean|null;matchesDeclared:boolean;note?:string};
export type Period={year:string;coverage:number[];minMonths:number;collectedAt?:string|null};
export const cutoffOf=(period:Period)=>cutoffLine(period.coverage.map(m=>m+1),Number(period.year),period.collectedAt);

// Eligibility fields are read from the published summary, the same ones the app reads.
export function deputiesOf(input:{ids:number[];people:Person[];summary:SiteSummary;suppliers:SupplierSummary}):Deputy[]{
  const {summary,suppliers}=input,summaryOf=new Map(summary.people.map(p=>[p.id,p]));
  return input.ids.map(id=>{
    const info=input.people.find(p=>p.id===id),own=summaryOf.get(id)!;
    return {id,name:plain(info?.name??`ID ${id}`),uf:info?.uf??null,ufNote:info?.ufNote??null,party:own.party,partyBefore:own.partyBefore,partyNote:own.partyNote,partyInReview:own.partyInReview,lastConfirmedParty:own.lastConfirmedParty,partySource:own.partySource??null,partySourceDate:own.partySourceDate??null,sourceUrl:info?.sourceUrl??'',exercisedMonths:own.exercisedMonths,noExercise:own.noExercise,heldMonths:own.heldMonths.map(m=>m-1),exerciseReviewMonths:(own.exerciseReviewMonths??[]).map(m=>m-1),comparable:own.comparable,cents:own?.cents??0,use:ceilingUse(own?.months??[],summary.ceiling,Boolean(summary.coverageId)),hasCells:(suppliers.people[id]??[]).length>0,categories:(own.categories??[]).map(c=>({category:plain(c.category),cents:c.cents})),projects:own?.bills?.proposed??null,...info?.social?.length?{social:info.social}:{}};
  });
}

export const spanOf=(period:Period)=>`${MONTH_ABBR[period.coverage[0]]}–${MONTH_ABBR[period.coverage.at(-1)!]} ${period.year}`;
// Same words as partialNote and exclusionNote in real/app.js.
export function exclusionNote(p:Pick<Deputy,'heldMonths'|'exerciseReviewMonths'|'exercisedMonths'>,period:Period):string{
  if(p.heldMonths.length)return `Total parcial: ${p.heldMonths.length===1?`${MONTHS[p.heldMonths[0]].toLowerCase()} de ${period.year} está em revisão`:`${p.heldMonths.length} meses em revisão`} e fora da soma. Não entra em rankings nem comparações.`;
  if(p.exerciseReviewMonths.length)return `Exercício em revisão: ${p.exerciseReviewMonths.length===1?`${MONTHS[p.exerciseReviewMonths[0]].toLowerCase()} de ${period.year}`:`${p.exerciseReviewMonths.length} meses do recorte`}, as fontes oficiais divergem sobre o mandato. Não entra em rankings nem comparações.`;
  if(p.exercisedMonths<period.minMonths)return `Exerceu o mandato em ${p.exercisedMonths} de ${period.coverage.length} meses do recorte. Rankings e comparações incluem quem exerceu pelo menos ${period.minMonths} meses.`;
  return '';
}
export function partyText(p:Deputy):string|null{
  if(p.partyInReview)return p.lastConfirmedParty?`${p.lastConfirmedParty} (último confirmado)`:null;
  if(!p.party||p.party==='Partido indisponível')return null;
  return p.partyNote?`${p.party} (${p.partyNote})`:p.party;
}

export function deputyDescription(p:Deputy,period:Period):string{
  const who=['Deputado(a) federal',p.uf,p.ufNote,partyText(p)].filter(Boolean).join(' · ');
  const spend=p.noExercise?`Sem exercício confirmado em ${period.year}.`:p.heldMonths.length&&!p.hasCells?`Despesas no recorte (${spanOf(period)}): Em revisão.`:`Despesas no recorte (${spanOf(period)}): ${money(p.cents)}.`;
  const note=p.noExercise&&!p.exerciseReviewMonths.length?'':exclusionNote(p,period);
  return [`${who}.`,spend,note,p.projects===null?'':`Projetos como proponente: ${p.projects.toLocaleString('pt-BR',{maximumFractionDigits:1})}.`,'Dados oficiais da Câmara dos Deputados.'].filter(Boolean).join(' ');
}
export function inState(deputies:Deputy[],uf:string):Deputy[]{return deputies.filter(p=>!p.noExercise&&p.uf===uf);}
export function stateOverview(uf:string,deputies:Deputy[],period:Period){
  const people=inState(deputies,uf);
  return {people,name:UFS[uf],span:spanOf(period),total:people.length?money(people.reduce((n,p)=>n+p.cents,0)):'indisponível'};
}
export function stateDescription(uf:string,deputies:Deputy[],period:Period):string{
  const {people,name,span,total}=stateOverview(uf,deputies,period);
  if(!people.length)return `${name}: nenhum deputado neste recorte. Indisponível não significa zero.`;
  return [`${name}: ${people.length} ${people.length===1?'deputado':'deputados'} neste recorte.`,`Cota total em ${span}: ${total} (valor exato).`,...stateCaveats(people),'Dados oficiais da Câmara dos Deputados.'].join(' ');
}
export function stateCaveats(people:Deputy[]):string[]{
  const partial=people.filter(p=>p.heldMonths.length).length,unconfirmed=people.filter(p=>p.ufNote).length;
  return [partial?`Inclui ${partial} ${partial===1?'deputado com total parcial':'deputados com total parcial'}; meses em revisão ficam fora da soma.`:'',unconfirmed?`Inclui ${unconfirmed} ${unconfirmed===1?'deputado':'deputados'} com UF não confirmada mês a mês.`:''].filter(Boolean);
}

type Image={url:string;width?:number;height?:number;alt:string;large?:boolean};
type Meta={title:string;description:string;url:string;type:'website'|'profile';image:Image};
function metaTags(m:Meta):string{
  const tags=[`<link rel="canonical" href="${esc(m.url)}">`,`<meta property="og:site_name" content="Clareia">`,`<meta property="og:locale" content="pt_BR">`,`<meta property="og:type" content="${m.type}">`,`<meta property="og:title" content="${esc(m.title)}">`,`<meta property="og:description" content="${esc(m.description)}">`,`<meta property="og:url" content="${esc(m.url)}">`,`<meta property="og:image" content="${esc(m.image.url)}">`];
  if(m.image.width&&m.image.height)tags.push(`<meta property="og:image:width" content="${m.image.width}">`,`<meta property="og:image:height" content="${m.image.height}">`);
  tags.push(...m.image.large?[`<meta property="og:image:type" content="image/jpeg">`]:[],`<meta property="og:image:alt" content="${esc(m.image.alt)}">`,`<meta name="twitter:card" content="${m.image.large?'summary_large_image':'summary'}">`,`<meta name="twitter:title" content="${esc(m.title)}">`,`<meta name="twitter:description" content="${esc(m.description)}">`,`<meta name="twitter:image" content="${esc(m.image.url)}">`,`<meta name="twitter:image:alt" content="${esc(m.image.alt)}">`);
  return tags.join('\n  ');
}
const TITLE=/<title>[^<]*<\/title>/,DESCRIPTION=/<meta name="description" content="[^"]*">/,NOSCRIPT=/<noscript>[^<]*<\/noscript>/;
function swap(shell:string,pattern:RegExp,text:string):string{
  if(!pattern.test(shell))throw new Error(`Esqueleto sem ${pattern.source}`);
  return shell.replace(pattern,()=>text);
}
// Inside a script block only "<" can end it early; \u003c keeps the JSON equal once parsed.
const ldJson=(data:object)=>`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org',...data}).replace(/</g,'\\u003c')}</script>`;
function headTags(shell:string,m:Meta,ld?:object|object[]):string{
  // Each page is cut from the bare index.html; a shell already rendered would leave two canonicals.
  if(shell.includes('rel="canonical"'))throw new Error('Esqueleto já tem canonical: use o index.html antes da pré-renderização');
  return swap(shell,DESCRIPTION,`<meta name="description" content="${esc(m.description)}">\n  ${metaTags(m)}${[ld??[]].flat().map(data=>`\n  ${ldJson(data)}`).join('')}`);
}
const BOOT_STATUS=/<p class="boot-status">[^<]*<\/p>/,JS_HINT='Ative o JavaScript para explorar os dados.';
// Google renders with JavaScript and skips <noscript>; a snapshot taken before the data loads saw only "Carregando…"
// and was flagged as a soft 404. The page text goes where the loading line was; the app replaces it once it starts.
function place(html:string,noscript:string):string{
  const inner=/^<noscript><main id="main">([\s\S]*)<\/main><\/noscript>$/.exec(noscript)?.[1];
  if(inner===undefined||!BOOT_STATUS.test(html))return swap(html,NOSCRIPT,noscript);
  const content=inner.replace(`<p>${JS_HINT}</p>`,'').replace(JS_HINT,'');
  return swap(swap(html,BOOT_STATUS,`<main id="main" class="boot-content">${content}</main>`),NOSCRIPT,`<noscript>${JS_HINT}</noscript>`);
}
export function page(shell:string,m:Meta,noscript?:string,ld?:object|object[]):string{
  const html=headTags(swap(shell,TITLE,`<title>${esc(m.title)}</title>`),m,ld);
  return noscript?place(html,noscript):html;
}
const DEFAULT_CARD='/share-default.jpg';
export const defaultCard=(siteUrl:string):Image=>({url:siteUrl+DEFAULT_CARD,width:SHARE_WIDTH,height:SHARE_HEIGHT,alt:'Clareia: quanto gastam deputados e senadores com a cota parlamentar',large:true});
type Share={url:string;alt:string};
const shareImage=(share:Share):Image=>({...share,width:SHARE_WIDTH,height:SHARE_HEIGHT,large:true});
// Same pages as NAV in real/pages.js; a test keeps the two in step.
export const FIXED_PAGES=[['sobre','Sobre'],['metodologia','Metodologia'],['dados-abertos','Dados abertos'],['correcoes','Correções'],['apoie','Apoie'],['imprensa','Para a imprensa'],['perguntas','Perguntas frequentes']] as const;
type Crumb=[name:string,path:string];
const breadcrumbs=(siteUrl:string,...trail:Crumb[])=>({'@type':'BreadcrumbList',itemListElement:([['Clareia','/'],...trail] as Crumb[]).map(([name,to],i)=>({'@type':'ListItem',position:i+1,name,item:siteUrl+to}))});
const deputyList=(siteUrl:string,people:Deputy[])=>({'@type':'ItemList',numberOfItems:people.length,itemListElement:people.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.name,url:siteUrl+deputyPath(p.id,p.name)}))});
type FixedRoute=typeof FIXED_PAGES[number][0];
const homeLink='<p><a href="/">Clareia: início</a></p>';

export function renderHome(shell:string,siteUrl:string):string{
  const title=/<title>([^<]*)<\/title>/.exec(shell)?.[1],description=/<meta name="description" content="([^"]*)">/.exec(shell)?.[1];
  if(!title||!description)throw new Error('Esqueleto sem título ou descrição');
  const states=Object.keys(UFS).sort().map(uf=>`<li><a href="${statePath(uf)}">${esc(UFS[uf])}</a></li>`).join('');
  const fixed=FIXED_PAGES.map(([route,name])=>`<li><a href="/${route}">${name}</a></li>`).join('');
  const noscript=`<noscript><main id="main"><h1>O poder, em números</h1><p>${description}</p><p>Ative o JavaScript para explorar os dados.</p><nav aria-label="Deputados por estado"><h2>Deputados por estado</h2><ul>${states}</ul></nav><nav aria-label="Sobre o Clareia"><ul>${fixed}</ul></nav></main></noscript>`;
  const ld={'@graph':[{'@type':'WebSite',name:'Clareia',url:siteUrl+'/',inLanguage:'pt-BR',description},{'@type':'Organization',name:'Projeto Clareia',url:siteUrl+'/',logo:siteUrl+ICON,sameAs:['https://www.instagram.com/clareiaorg/','https://clareiaorg.substack.com']}]};
  return place(headTags(shell,{title,description,url:siteUrl+'/',type:'website',image:defaultCard(siteUrl)},ld),noscript);
}
const CEILING_EXCLUDED_NOTE='Meses parciais, em revisão e sem teto confirmado ficam fora do percentual. Por isso, o valor usado no percentual pode diferir do total.';
function deputyYearRow(y:DeputyYear):string{
  const label=y.period.coverage.length?spanOf(y.period):y.period.year;
  const amount=y.noExercise?'Sem exercício confirmado':y.heldMonths.length&&!y.hasCells?'Em revisão':`${money(y.cents)}${y.heldMonths.length?' (total parcial)':''}`;
  const ceil=!y.noExercise&&!(y.heldMonths.length&&!y.hasCells)?ceilingLine(y.use,null):'';
  const note=ceil?exclusionNote({heldMonths:y.heldMonths,exerciseReviewMonths:y.exerciseReviewMonths??[],exercisedMonths:y.exercisedMonths??y.period.minMonths},y.period):'';
  const excludedNote=ceil&&y.use?.status==='ok'&&y.use.excluded.length&&(!note||y.use.excluded.some(e=>e.reason!=='held'))?CEILING_EXCLUDED_NOTE:'';
  const tail=[ceil,note,excludedNote].filter(Boolean).map(t=>` · ${esc(t)}`).join('');
  return `<li>${esc(label)}: ${esc(amount)}${tail}</li>`;
}
function deputySuppliersHtml(p:Deputy,input?:{cells:SupplierCell[];labels:string[]}):string{
  if(!input?.cells.length||p.noExercise||(p.heldMonths.length&&!p.hasCells))return '';
  const held=new Set(p.heldMonths),sums=new Map<number,number>();
  for(const [month,,idx,cents] of input.cells){
    if(held.has(month-1))continue;
    sums.set(idx,(sums.get(idx)??0)+cents);
  }
  const top=[...sums].map(([idx,cents])=>[input.labels[idx],cents] as const).filter((e):e is readonly [string,number]=>typeof e[0]==='string').sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR')).slice(0,5);
  return top.length?`<h2>Principais fornecedores</h2><ul>${top.map(([name,cents])=>`<li>${esc(name)}: ${esc(money(cents))}</li>`).join('')}</ul>`:'';
}
function deputyMonthsHtml(p:Deputy,period:Period,months?:readonly Pick<MonthSummary,'month'|'cents'|'held'>[]):string{
  if(p.noExercise||!months?.length)return '';
  const list=[...months].filter(m=>Number.isInteger(m.month)&&m.month>=1&&m.month<=12).sort((a,b)=>a.month-b.month);
  if(!list.length)return '';
  const heldSet=new Set(p.heldMonths);
  let total=0,anyHeld=false,allHeld=true;
  const rows=list.map(m=>{
    const isHeld=m.held||heldSet.has(m.month-1);
    if(isHeld)anyHeld=true;else{allHeld=false;total+=m.cents;}
    return `<tr><th scope="row">${esc(MONTHS[m.month-1])}</th><td>${isHeld?'Em revisão':esc(money(m.cents))}</td></tr>`;
  }).join('');
  const totalText=(anyHeld&&!p.hasCells)||allHeld?'Em revisão':`${money(total)}${anyHeld?' (total parcial)':''}`;
  return `<h2>Despesas por mês (${esc(period.year)})</h2><table><caption>Despesas mensais em ${esc(period.year)}</caption><thead><tr><th scope="col">Mês</th><th scope="col">Valor</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th><td>${esc(totalText)}</td></tr></tfoot></table>`;
}
function deputyAttendanceHtml(period:Period,attendance?:{labels:string[];person:SiteAttendancePerson}|null):string{
  if(!attendance||!('totals' in attendance.person)||!attendance.person.totals.length)return '';
  const rows=attendance.person.totals.map(([count,pct],i)=>`<li>${esc(attendance.labels[i]??'')}: ${esc(count.toLocaleString('pt-BR'))} (${esc(pct)})</li>`).join('');
  return `<h2>Presença no plenário (${esc(period.year)})</h2><ul>${rows}</ul>`;
}
function deputyVotesHtml(votes?:DeputyActivityVote[],keyVoteIds?:ReadonlySet<string>):string{
  if(!votes?.length)return '';
  const items=votes.slice(0,5).map(v=>{
    const matter=clip(v.matters.join(', ')),description=clip(v.description);
    const label=matter||description||clip(v.id);
    const detail=matter&&description&&description!==matter?`: ${esc(description)}`:'';
    const head=keyVoteIds?.has(v.id)?`<a href="${esc(votePath(v.id))}">${esc(label)}</a>`:esc(label);
    return `<li>${head}${detail} — ${esc(clip(voteDate(v.date)))} — ${esc(clip(v.category))}</li>`;
  }).join('');
  return `<h2>Votações recentes</h2><ul>${items}</ul>`;
}
function deputyBillsHtml(bills?:DeputyActivityBill[]):string{
  if(!bills?.length)return '';
  const items=bills.slice(0,5).map(b=>{
    const url=`https://www.camara.leg.br/propostas-legislativas/${encodeURIComponent(String(b.id))}`;
    const title=clip(`${b.type} ${b.number}/${b.year}`),summary=clip(b.summary);
    return `<li><a href="${esc(url)}" rel="noopener noreferrer">${esc(title)}</a>${summary?`: ${esc(summary)}`:''}</li>`;
  }).join('');
  return `<h2>Projetos recentes</h2><ul>${items}</ul>`;
}
function deputyPeersHtml(p:Deputy,peers?:Deputy[],peerNames?:ReadonlyMap<number,string>):string{
  if(!p.uf||!UFS[p.uf]||!peers?.length)return '';
  const same=[...inState(peers,p.uf)].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.id-b.id);
  const idx=same.findIndex(d=>d.id===p.id);
  let rotated:Deputy[];
  if(idx>=0){
    rotated=[...same.slice(idx+1),...same.slice(0,idx)];
  }else{
    const others=same.filter(d=>d.id!==p.id);
    const start=others.findIndex(d=>d.name.localeCompare(p.name,'pt-BR')>0);
    rotated=start<0?others:[...others.slice(start),...others.slice(0,start)];
  }
  const picked=rotated.slice(0,5);
  if(!picked.length)return '';
  return `<h2>Outros deputados de ${esc(UFS[p.uf])}</h2><ul>${picked.map(d=>{const name=peerNames?.get(d.id)||d.name;return `<li><a href="${esc(deputyPath(d.id,name))}">${esc(name)}</a></li>`;}).join('')}</ul>`;
}
export function renderDeputy(shell:string,p:Deputy,period:Period,siteUrl:string,portrait:{url:string;width?:number;height?:number}|null,share:{url:string;alt:string}|null=null,content?:DeputyContent):string{
  const description=deputyDescription(p,period),title=PAGES.titles.deputy({...p,presence:content?.hasAttendance}),url=siteUrl+deputyPath(p.id,p.name);
  const image:Image=share?{url:share.url,width:SHARE_WIDTH,height:SHARE_HEIGHT,alt:share.alt,large:true}:portrait?{...portrait,alt:`Retrato oficial de ${p.name}, da Câmara dos Deputados`}:defaultCard(siteUrl);
  const official=/^https:\/\//.test(p.sourceUrl);
  const source=official?` <a href="${esc(p.sourceUrl)}" rel="noopener noreferrer">Cadastro na Câmara</a>`:'';
  const state=p.uf&&UFS[p.uf]?`<p><a href="${statePath(p.uf)}">Deputados de ${esc(UFS[p.uf])}</a></p>`:'';
  const blocked=p.noExercise||(p.heldMonths.length>0&&!p.hasCells);
  const yearsHtml=content?.years?.length?`<h2>Despesas por ano</h2><ul>${[...content.years].sort((a,b)=>Number(b.period.year)-Number(a.period.year)).map(deputyYearRow).join('')}</ul>`:'';
  const topCats=!content||blocked?[]:[...(p.categories??[])].sort((a,b)=>b.cents-a.cents||a.category.localeCompare(b.category,'pt-BR')).slice(0,5);
  const categoriesHtml=topCats.length?`<h2>Principais categorias de despesa</h2><ul>${topCats.map(c=>`<li>${esc(c.category)}: ${esc(money(c.cents))}</li>`).join('')}</ul>`:'';
  const sections=[yearsHtml,categoriesHtml,deputySuppliersHtml(p,content?.suppliers),deputyMonthsHtml(p,period,content?.months),deputyAttendanceHtml(period,content?.attendance),deputyVotesHtml(content?.votes,content?.keyVoteIds),deputyBillsHtml(content?.bills)].join('');
  const peersHtml=deputyPeersHtml(p,content?.peers,content?.peerNames);
  const noscript=`<noscript><main id="main"><h1>${esc(p.name)}</h1><p>${esc(description)}</p><p class="cutoff">${esc(cutoffOf(period))}</p><p>Ative o JavaScript para explorar os dados.${source}</p>${sections}${state}${peersHtml}${homeLink}</main></noscript>`;
  const ld={'@type':'Person',name:p.name,jobTitle:'Deputado(a) federal',url,...portrait?{image:portrait.url}:{},...official||p.social?.length?{sameAs:[...official?[p.sourceUrl]:[],...(p.social??[]).map(l=>l.url)]}:{}};
  const trail:Crumb[]=p.uf&&UFS[p.uf]?[[`Deputados ${PAGES.ofUf(p.uf)} ${UFS[p.uf]}`,statePath(p.uf)]]:[];
  return page(shell,{title,description,url,type:'profile',image},noscript,[ld,breadcrumbs(siteUrl,...trail,[p.name,deputyPath(p.id,p.name)])]);
}
export function renderState(shell:string,uf:string,deputies:Deputy[],period:Period,siteUrl:string,share:Share|null=null):string{
  const description=stateDescription(uf,deputies,period),title=PAGES.titles.state(uf,UFS[uf]);
  const people=[...inState(deputies,uf)].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const amount=(p:Deputy)=>p.heldMonths.length&&!p.hasCells?'Em revisão':`${money(p.cents)}${p.heldMonths.length?' (total parcial)':''}`;
  const list=people.length?`<h2>Deputados</h2><ul>${people.map(p=>`<li><a href="${esc(deputyPath(p.id,p.name))}">${esc(p.name)}</a>: ${esc(amount(p))}</li>`).join('')}</ul>`:'';
  const sums=new Map<string,number>();
  for(const p of people)for(const c of p.categories??[])sums.set(c.category,(sums.get(c.category)??0)+c.cents);
  const top=[...sums].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR')).slice(0,5);
  const categories=top.length?`<h2>Principais categorias de despesa</h2><ul>${top.map(([name,cents])=>`<li>${esc(name)}: ${esc(money(cents))}</li>`).join('')}</ul>`:'';
  const noscript=`<noscript><main id="main"><h1>${esc(`Deputados federais ${PAGES.ofUf(uf)} ${UFS[uf]}`)}</h1><p>${esc(description)}</p><p class="cutoff">${esc(cutoffOf(period))}</p><p>Ative o JavaScript para explorar os dados.</p>${list}${categories}${homeLink}</main></noscript>`;
  return page(shell,{title,description,url:siteUrl+statePath(uf),type:'website',image:share?shareImage(share):defaultCard(siteUrl)},noscript,[breadcrumbs(siteUrl,[UFS[uf],statePath(uf)]),...people.length?[deputyList(siteUrl,people)]:[]]);
}

function partiesOf(deputies:Deputy[]){
  return Object.entries(PARTIES).flatMap(([sigla,party])=>{
    const people=deputies.filter(p=>p.party===sigla);
    return people.length?[{...party,sigla,people}]:[];
  });
}
function renderParty(shell:string,{sigla,slug,name,people}:ReturnType<typeof partiesOf>[number],siteUrl:string,votes:boolean):string{
  const title=PAGES.titles.party({sigla,name,votes});
  const description=`${name} (${sigla}): ${people.length} ${people.length===1?'deputado':'deputados'}, gastos da cota parlamentar somados, quem mais gastou e como o partido votou.`;
  const sorted=[...people].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const list=sorted.map(p=>`<li><a href="${esc(deputyPath(p.id,p.name))}">${esc(p.name)}</a></li>`).join('');
  const noscript=`<noscript><main id="main"><h1>${esc(name)} (${esc(sigla)})</h1><p>${esc(description)}</p><h2>Deputados</h2><ul>${list}</ul>${homeLink}</main></noscript>`;
  return page(shell,{title,description,url:siteUrl+partyPath(slug),type:'website',image:defaultCard(siteUrl)},noscript,[breadcrumbs(siteUrl,[`${name} (${sigla})`,partyPath(slug)]),deputyList(siteUrl,sorted)]);
}

export function renderEmbedState(uf:string,deputies:Deputy[],period:Period,publicationId:string):string{
  const people=inState(deputies,uf),uses=people.map(p=>p.use);
  const total=people.length?money(people.reduce((n,p)=>n+p.cents,0)):'indisponível';
  let percent='indisponível';
  if(uses.length&&uses.every(use=>use?.status==='ok')&&uses.every(use=>use.counted.every(m=>m.uf===uf))){
    const expense=uses.reduce((n,use)=>n+use.expenseCents,0),ceiling=uses.reduce((n,use)=>n+use.ceilingCents,0);
    const value=(tenthsOf(expense,ceiling)/10).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
    percent=`${value}% (${money(expense)} de ${money(ceiling)} de teto)`;
  }
  const partial=people.filter(p=>p.heldMonths.length).length,unconfirmed=people.filter(p=>p.ufNote).length;
  const name=esc(UFS[uf]);
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${name} | Clareia</title>
  <style>body{font:1rem/1.5 system-ui,sans-serif;margin:1rem}h1{font-size:1.25rem}p{margin:.5rem 0}</style>
</head>
<body>
  <main>
    <h1>${name}</h1>
    <p>Total: ${esc(total)}</p>
    <p>Percentual do teto: ${esc(percent)}</p>
    ${uses.some(use=>use?.excluded.length)?'<p>Meses parciais, em revisão e sem teto confirmado ficam fora do percentual. Por isso, o valor usado no percentual pode diferir do total.</p>':''}
    <p>Período: ${esc(spanOf(period))} · ${esc(cutoffOf(period))}</p>
    <p>Versão dos dados: ${esc(publicationId)}</p>
    <p>Dados oficiais da Câmara dos Deputados. Indisponível não significa zero. Gastar abaixo do teto, por si só, não indica regularidade nem irregularidade.
    ${partial?`Inclui ${partial} ${partial===1?'deputado com total parcial':'deputados com total parcial'}; meses em revisão ficam fora da soma.`:''}
    ${unconfirmed?`Inclui ${unconfirmed} ${unconfirmed===1?'deputado':'deputados'} com UF não confirmada mês a mês.`:''}</p>
    <p><a href="${esc(DEFAULT_SITE_URL+statePath(uf))}" target="_blank" rel="noopener noreferrer">Ver no Clareia</a></p>
  </main>
</body>
</html>`;
}

const SENATOR_PHOTO=/^\/senadores\/portraits\/\d+\.jpg$/;
export function senatorParty(months:Senator['months']):string|null{
  const withParty=[...months].filter((m):m is Senator['months'][number]&{party:string}=>Boolean(m.party)).sort((a,b)=>a.month-b.month);
  return withParty.at(-1)?.party??null;
}
export function senatorPartyNote(months:Senator['months'],year:number):string|null{
  const withParty=[...months].filter((m):m is Senator['months'][number]&{party:string}=>Boolean(m.party)).sort((a,b)=>a.month-b.month);
  if(!withParty.length)return null;
  const latest=withParty.at(-1)!.party,last=new Map<string,number>();
  for(const m of withParty)last.set(m.party,m.month);
  const earlier=[...last].filter(([p])=>p!==latest).sort((a,b)=>a[1]-b[1]);
  return earlier.length?`antes ${earlier.map(([p,mo])=>`${p}, até ${MONTH_ABBR[mo-1].toLowerCase()}/${year}`).join('; ')}`:null;
}
export function senatorUf(months:Senator['months']):string|null{
  const ufs=[...new Set(months.map(m=>m.uf).filter((u):u is string=>Boolean(u)))];
  return ufs.length?ufs.join(' / '):null;
}
export function senatorDescription(s:Senator):string{
  const who=['Senador(a)',senatorParty(s.months),senatorUf(s.months)].filter(Boolean).join(' · ');
  const spend=`Despesas da CEAPS em ${s.year}: ${money(s.totalCents)} (${s.records} ${s.records===1?'registro':'registros'}).`;
  const empty=s.review['empty-type']??0;
  const emptyNote=empty>0?`${empty} ${empty===1?'lançamento sem tipo de despesa fica':'lançamentos sem tipo de despesa ficam'} fora dos totais.`:'';
  return [`${who}.`,spend,emptyNote,'Dados oficiais do Senado Federal (CEAPS).'].filter(Boolean).join(' ');
}
const topRecord=(rec?:Record<string,number>)=>Object.entries(rec??{}).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR')).slice(0,5);
function senatorMonthsHtml(year:number,byMonth?:Record<string,Record<string,number>>):string{
  const list=Object.entries(byMonth??{}).filter(([k])=>/^(?:[1-9]|1[0-2])$/.test(k)).map(([k,cats])=>({month:Number(k),cents:Object.values(cats).reduce((n,v)=>n+v,0)})).sort((a,b)=>a.month-b.month);
  if(!list.length)return '';
  const rows=list.map(m=>`<tr><th scope="row">${esc(MONTHS[m.month-1])}</th><td>${esc(money(m.cents))}</td></tr>`).join('');
  const total=list.reduce((n,m)=>n+m.cents,0);
  return `<h2>Despesas por mês (${esc(String(year))})</h2><table><caption>Despesas mensais em ${esc(String(year))}</caption><thead><tr><th scope="col">Mês</th><th scope="col">Valor</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Total</th><td>${esc(money(total))}</td></tr></tfoot></table>`;
}
export function renderSenator(shell:string,s:Senator,siteUrl:string,portraitSize:{width:number;height:number}|null=null,share:{url:string;alt:string}|null=null):string{
  if(!s.name||!plain(s.name))throw new Error(`Senador ${s.senatorId} sem nome não recebe página`);
  const name=plain(s.name),description=senatorDescription(s),title=PAGES.titles.senator({name,party:senatorParty(s.months),uf:senatorUf(s.months)}),url=siteUrl+senatorPath(s.senatorId,name);
  const photoUrl=typeof s.photo==='string'&&SENATOR_PHOTO.test(s.photo)?siteUrl+s.photo:null;
  const image:Image=share?{url:share.url,width:SHARE_WIDTH,height:SHARE_HEIGHT,alt:share.alt,large:true}:photoUrl?{url:photoUrl,...portraitSize??{},alt:`Retrato oficial de ${name}, do Senado Federal`}:defaultCard(siteUrl);
  const coverage=s.months.map(m=>m.month-1).filter(m=>m>=0&&m<12);
  const cutoff=s.collectedAt&&coverage.length?`<p class="cutoff">${esc(cutoffOf({year:String(s.year),coverage,minMonths:1,collectedAt:s.collectedAt}))}</p>`:'';
  const yearsHtml=s.years?.length?`<h2>Despesas por ano</h2><ul>${[...s.years].sort((a,b)=>b.year-a.year).map(y=>`<li>${esc(String(y.year))}: ${esc(money(y.totalCents))} (${esc(y.records.toLocaleString('pt-BR'))} ${y.records===1?'registro':'registros'})</li>`).join('')}</ul>`:'';
  const topTypes=topRecord(s.byType);
  const typesHtml=topTypes.length?`<h2>Principais tipos de despesa</h2><ul>${topTypes.map(([k,v])=>`<li>${esc(k)}: ${esc(money(v))}</li>`).join('')}</ul>`:'';
  const topSuppliers=topRecord(s.suppliers);
  const suppliersHtml=topSuppliers.length?`<h2>Principais fornecedores</h2><ul>${topSuppliers.map(([k,v])=>`<li>${esc(k)}: ${esc(money(v))}</li>`).join('')}</ul>`:'';
  const monthsHtml=senatorMonthsHtml(s.year,s.byMonth);
  const noscript=`<noscript><main id="main"><h1>${esc(name)}</h1><p>${esc(description)}</p>${cutoff}<p>Ative o JavaScript para explorar os dados.</p>${yearsHtml}${typesHtml}${suppliersHtml}${monthsHtml}<p><a href="/?casa=senado">Senadores no Clareia</a></p>${homeLink}</main></noscript>`;
  const ld={'@type':'Person',name,jobTitle:'Senador(a)',url,...photoUrl?{image:photoUrl}:{}};
  return page(shell,{title,description,url,type:'profile',image},noscript,[ld,breadcrumbs(siteUrl,['Senadores no Clareia','/?casa=senado'],[name,senatorPath(s.senatorId,name)])]);
}

const voteTitle=(v:PartyVote)=>v.objects.map(o=>o.title?.trim()).find((t):t is string=>Boolean(t))||v.description;
const voteContext=(v:PartyVote)=>{
  const object=v.objects.find(o=>o.title?.trim())??v.objects[0];
  return [object?.summary,v.description].map(s=>plain((s??'').replace(/nº\?(?=\d)/g,'nº '))).find(s=>s&&s!==plain(voteTitle(v)))??'';
};
const voteDate=(value:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(value||'');return m?`${m[3]}/${m[2]}/${m[1]}`:value;};
const voteResult=(v:PartyVote)=>`${v.approved==='1'||v.approved===true?'Aprovado':'Rejeitado'} ${v.declared.yes} a ${v.declared.no}`;
export const voteDetails=(v:PartyVote)=>({name:plain(voteTitle(v)),date:voteDate(v.date),result:voteResult(v)});
const voteListHtml=(votes:PartyVote[])=>votes.length?`<ul>${votes.map(v=>`<li><a href="${votePath(v.id)}">${esc(voteTitle(v))}</a> — ${esc(voteDate(v.date))} — ${esc(voteResult(v))}${voteContext(v)?`<p>${esc(voteContext(v))}</p>`:''}</li>`).join('')}</ul>`:'';

export function renderVotesIndex(shell:string,votes:PartyVote[],siteUrl:string):string{
  const title=PAGES.titles.votacoes,description='Votações nominais-chave na Câmara dos Deputados por partido, com dados oficiais.';
  const noscript=`<noscript><main id="main"><h1>Votações por partido</h1><p>${esc(description)}</p><p>Ative o JavaScript para explorar os dados.</p>${voteListHtml(votes)}${homeLink}</main></noscript>`;
  return page(shell,{title,description,url:siteUrl+'/votacoes',type:'website',image:defaultCard(siteUrl)},noscript);
}
const SECTION_PAGES={
  rankings:['Rankings de gastos dos deputados','Quem mais e quem menos gastou da cota parlamentar, por ano e por estado, com dados oficiais da Câmara.'],
  presenca:['Presença no plenário','Faltas sem justificativa dos deputados em sessões deliberativas do plenário, com dados oficiais da Câmara.']
} as const;
type SectionPage=keyof typeof SECTION_PAGES;
const sectionPages=(hasAttendance:boolean):SectionPage[]=>hasAttendance?['rankings','presenca']:['rankings'];
function renderSectionPage(shell:string,siteUrl:string,kind:SectionPage):string{
  const [heading,description]=SECTION_PAGES[kind],title=PAGES.titles[kind];
  const noscript=`<noscript><main id="main"><h1>${esc(heading)}</h1><p>${esc(description)}</p><p>Ative o JavaScript para explorar os dados.</p>${homeLink}</main></noscript>`;
  return page(shell,{title,description,url:`${siteUrl}/${kind}`,type:'website',image:defaultCard(siteUrl)},noscript);
}
export function renderVote(shell:string,v:PartyVote,siteUrl:string,votes:PartyVote[]=[],share:Share|null=null):string{
  const url=siteUrl+votePath(v.id),{name,date,result}=voteDetails(v);
  const note=plain(v.note??'');
  const title=PAGES.titles.vote(name),description=`${note?`${note}. `:''}${name}. ${date}. ${result}. Votação por partido na Câmara dos Deputados, com dados oficiais.`;
  const list=voteListHtml(votes.length?votes:[v]);
  const context=voteContext(v);
  const noscript=`<noscript><main id="main"><h1>${esc(name)}</h1><p>${esc(date)} · ${esc(result)}</p>${context?`<p>${esc(context)}</p>`:''}<p>Ative o JavaScript para explorar os dados.</p>${list}<p><a href="/votacoes">Votações por partido</a></p>${homeLink}</main></noscript>`;
  return page(shell,{title,description,url,type:'website',image:share?shareImage(share):defaultCard(siteUrl)},noscript,breadcrumbs(siteUrl,['Votações por partido','/votacoes'],[name,votePath(v.id)]));
}

export function jpegSize(b:Buffer):{width:number;height:number}|null{
  if(b.length<4||b[0]!==0xff||b[1]!==0xd8)return null;
  let i=2;
  while(i+9<b.length){
    if(b[i]!==0xff){i++;continue;}
    const m=b[i+1];
    if(m===0xff){i++;continue;}
    if(m>=0xc0&&m<=0xcf&&m!==0xc4&&m!==0xc8&&m!==0xcc)return {height:b.readUInt16BE(i+5),width:b.readUInt16BE(i+7)};
    if(m===0xd8||m===0x01||(m>=0xd0&&m<=0xd7)){i+=2;continue;}
    i+=2+b.readUInt16BE(i+2);
  }
  return null;
}

// Collection timestamp of the newest run shown on each page, by path; a page without one gets no lastmod.
export type LastMod=ReadonlyMap<string,string>;
const SITE_DAY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
export function sitemapXml(siteUrl:string,deputies:Deputy[],senators:Senator[]=[],votes:PartyVote[]=[],hasAttendance=false,currentDeputies=deputies,lastmod:LastMod=new Map()):string{
  // Senators with name: null get no page or sitemap entry.
  const senatorUrls=[...senators].filter((s):s is Senator&{name:string}=>Boolean(s.name&&plain(s.name))).sort((a,b)=>a.senatorId-b.senatorId).map(s=>siteUrl+senatorPath(s.senatorId,plain(s.name)));
  const voteUrls=votes.length?[siteUrl+'/votacoes',...votes.map(v=>siteUrl+votePath(v.id))]:[];
  const partyUrls=partiesOf(currentDeputies).map(({slug})=>siteUrl+partyPath(slug)).sort();
  const urls=[siteUrl+'/',...sectionPages(hasAttendance).map(kind=>`${siteUrl}/${kind}`),...FIXED_PAGES.map(([route])=>`${siteUrl}/${route}`),...Object.keys(UFS).sort().map(uf=>siteUrl+statePath(uf)),...partyUrls,...[...deputies].sort((a,b)=>a.id-b.id).map(p=>siteUrl+deputyPath(p.id,p.name)),...senatorUrls,...voteUrls];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>{const collected=Date.parse(lastmod.get(u.slice(siteUrl.length))??'');return `  <url><loc>${esc(u)}</loc>${Number.isNaN(collected)?'':`<lastmod>${SITE_DAY.format(collected)}</lastmod>`}</url>`;}).join('\n')}\n</urlset>\n`;
}
export function slugsJson(deputies:Deputy[],senators:Senator[]):string{
  const byId=(entries:[number,string][])=>Object.fromEntries([...entries].sort((a,b)=>a[0]-b[0]).map(([id,slug])=>[String(id),slug]));
  return JSON.stringify({deputado:byId(deputies.map(p=>[p.id,slugOf(p.name)])),senador:byId(senators.filter((s):s is Senator&{name:string}=>Boolean(s.name&&plain(s.name))).map(s=>[s.senatorId,slugOf(plain(s.name))]))})+'\n';
}
export function robotsTxt(o:ResolvedOptions):string{
  if(o.noindex)return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\n${o.sitemap?`\nSitemap: ${o.siteUrl}/sitemap.xml\n`:''}`;
}

export type CorrectionEntry={date:string;title:string;detail:string};
type PersonTitle={name:string;party?:string|null;uf?:string|null};
type Titles={home:string;rankings:string;presenca:string;votacoes:string;deputy:(p:PersonTitle&{partyInReview?:boolean;noExercise?:boolean;presence?:boolean})=>string;senator:(p:PersonTitle)=>string;state:(uf:string,name:string)=>string;party:(p:{sigla:string;name:string;votes:boolean})=>string;vote:(name:string)=>string};
type StaticPages={titles:Titles;ofUf:(uf:string)=>string;sortedBy:<T extends {name:string}>(people:readonly T[],key:(p:T)=>number)=>T[];CONTACT_EMAIL:string;POLICY:string;layout:(name:string,eyebrow:string,title:string,lede:string,inner:string,toc?:string)=>string;sections:(html:string)=>{html:string;toc:string};pages:{sobre:{title:string;description:string;body:()=>string};apoie:{title:string;description:string;body:()=>string};correcoes:{title:string;description:string;body:(list:CorrectionEntry[],email:string)=>string};metodologia:{title:string;description:string;senado:string;naoConcluimos:string;privacidade:string};'dados-abertos':{title:string;description:string;body:(manifest:unknown,base:string)=>string}}};
export async function loadCorrections():Promise<CorrectionEntry[]>{
  const list:unknown=JSON.parse(await fs.readFile(path.join(REPO,'config','corrections.json'),'utf8'));
  if(!Array.isArray(list)||list.some(e=>typeof e!=='object'||e===null||typeof e.date!=='string'||typeof e.title!=='string'||typeof e.detail!=='string'))throw new Error('config/corrections.json deve ser uma lista de {date, title, detail}');
  return list as CorrectionEntry[];
}
type OpenDataSite={manifest:OpenData;base:string;months:number[]};
async function readOpenData(outDir:string):Promise<OpenDataSite|null>{
  try{
    const site=JSON.parse(await fs.readFile(path.join(outDir,'manifest.json'),'utf8')) as {base:string;years?:{year:number;months:number[]}[]};
    const manifest=JSON.parse(await fs.readFile(path.join(outDir,site.base,'dados-abertos.json'),'utf8')) as OpenData;
    return {base:'/'+site.base,manifest,months:site.years?.find(y=>y.year===manifest.year)?.months??[]};
  }catch{return null;}
}
// Only what the page shows: its files, the published months and who publishes. The page states no license, so none is claimed.
function datasetOf({manifest,base,months}:OpenDataSite,siteUrl:string,name:string,description:string){
  const month=(m:number)=>`${manifest.year}-${String(m).padStart(2,'0')}`,media={zip:'application/zip',month:'text/csv',json:'application/json'};
  return {'@type':'Dataset',name,description,url:siteUrl+'/dados-abertos',inLanguage:'pt-BR',isAccessibleForFree:true,creator:{'@type':'Organization',name:'Projeto Clareia',url:siteUrl+'/'},...months.length?{temporalCoverage:`${month(Math.min(...months))}/${month(Math.max(...months))}`}:{},distribution:manifest.files.map(f=>({'@type':'DataDownload',name:f.name,encodingFormat:media[f.kind],contentUrl:`${siteUrl}${base}/${f.path}`}))};
}
// The API page needs no script: it drops the app's scripts and renders the contract from api/openapi.yaml at build time.
async function writeApiPage(outDir:string,shell:string,pages:StaticPages,options:ResolvedOptions):Promise<void>{
  const title='API | Clareia',description='O contrato da API somente leitura do Clareia: endpoints, parâmetros e respostas. A API ainda não é pública.';
  const s=pages.sections(apiDocsInner(await loadSpec(REPO)));
  const body=`<body data-model="editorial">
  <a class="skip-link" href="#main">Ir para o conteúdo</a>
  <div class="site"><header class="site-header"><a class="logo" href="/" aria-label="Clareia, início">${(await fs.readFile(path.join(REPO,'real','app.js'),'utf8')).match(/const logo = '(<svg class="logo-mark"[\s\S]*?<\/svg>)'/)![1]}</a></header><main id="main" class="text-page">${pages.layout('api','Contrato da API','API','O contrato da API somente leitura do Clareia: endpoints, parâmetros e respostas.',s.html,s.toc)}</main></div>
</body>`;
  const html=page(shell,{title,description,url:options.siteUrl+'/api',type:'website',image:defaultCard(options.siteUrl)})
    .replace(/<script[^>]*><\/script>\s*/g,'').replace(/<link rel="preload"[^>]*as="(?:script|font)"[^>]*>\s*/g,'').replace(/<body[\s\S]*<\/body>/,()=>body);
  await fs.writeFile(path.join(outDir,'api.html'),html);
}

export function renderImprensa(publicationId:string,deputies:Deputy[],facts:Map<number,ShareFact>|undefined,period:Period,siteUrl:string,email:string):string{
  const byUf=new Map<string,ShareFact[]>();
  for(const deputy of deputies){
    const fact=facts?.get(deputy.id);
    if(!fact)continue;
    const uf=deputy.uf??'';
    const group=byUf.get(uf)??[];
    group.push(fact);
    byUf.set(uf,group);
  }
  const states=[...byUf.keys()].sort((a,b)=>Number(!a)-Number(!b)||a.localeCompare(b)).map(uf=>{
    const list=byUf.get(uf)!.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(fact=>`<li><h3><a href="${esc(deputyPath(fact.deputyId,fact.name))}">${esc(fact.name)}</a></h3><p>${esc(fact.context)}</p><p>${esc([fact.label,fact.value].filter(Boolean).join(': '))}</p>${fact.ceiling?`<p>${esc(fact.ceiling)}</p>`:''}<p><strong>${esc(DISCLAIMER)}</strong>${fact.notes.length?`. ${fact.notes.map(esc).join(' ')}`:''}</p></li>`).join('');
    return `<section><h2>${esc(uf?`${uf} — ${UFS[uf]??uf}`:'Sem UF informada')}</h2><ul>${list}</ul></section>`;
  }).join('');
  return `<p>Versão dos dados <code>${esc(publicationId)}</code></p><p>Contato para a imprensa <a href="mailto:${esc(email)}">${esc(email)}</a></p><p><a href="https://clareiaorg.substack.com" target="_blank" rel="noopener">Resumo semanal por e-mail</a></p>
<section><h2>Como citar</h2><p>Clareia, ${esc(siteUrl)}/imprensa, dados oficiais da Câmara dos Deputados, versão dos dados ${esc(publicationId)}, recorte ${esc(spanOf(period))}, acesso em &lt;data&gt;.</p>${states?'<p>Inclua também o link para a página do deputado, disponível no nome de cada fato.</p>':''}</section>
<section><h2>Regras de uso</h2><ul><li>Cite a fonte.</li><li>Mantenha sempre o aviso junto ao valor.</li><li>Não apresente os dados como auditoria nem como constatação de irregularidade.</li></ul><p>Consulte a <a href="/metodologia">metodologia</a> e o registro de <a href="/correcoes">correções</a>.</p></section>
${states||'<p>Os fatos para a imprensa estão indisponíveis nesta versão do site.</p>'}`;
}

export async function writeImprensaPage(outDir:string,publicationId:string,deputies:Deputy[],facts:Map<number,ShareFact>|undefined,period:Period,options:ResolvedOptions):Promise<void>{
  const title='Para a imprensa | Clareia',description='Fatos por estado para a imprensa, com regras de uso e citação dos dados do Clareia.';
  const lede=`Fatos para a imprensa com dados do ano padrão do site (${esc(period.year)}).`;
  const inner=renderImprensa(publicationId,deputies,facts,period,options.siteUrl,PAGES.CONTACT_EMAIL);
  await writePlainPage(outDir,options,'imprensa',{title,description,eyebrow:'Para a imprensa',heading:'Para a imprensa',lede,inner});
}

// A page that reads without JavaScript: the site's head and header, one text column and no scripts but the structured data.
export async function writePlainPage(outDir:string,options:ResolvedOptions,route:FixedRoute,p:{title:string;description:string;eyebrow:string;heading:string;lede:string;inner:string},ld?:object):Promise<void>{
  // index.html may already be the rendered home; the deputy pages are cut from the bare one, so this must run before the prerender.
  const shell=await fs.readFile(path.join(outDir,'index.html'),'utf8');
  const body=`<body data-model="editorial">
  <a class="skip-link" href="#main">Ir para o conteúdo</a>
  <div class="site"><header class="site-header"><a class="logo" href="/" aria-label="Clareia, início">${(await fs.readFile(path.join(REPO,'real','app.js'),'utf8')).match(/const logo = '(<svg class="logo-mark"[\s\S]*?<\/svg>)'/)![1]}</a></header><main id="main" class="text-page">${PAGES.layout(route,p.eyebrow,p.heading,p.lede,p.inner)}</main></div>
</body>`;
  const html=page(shell,{title:p.title,description:p.description,url:`${options.siteUrl}/${route}`,type:'website',image:defaultCard(options.siteUrl)},undefined,ld)
    .replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>\s*/g,'').replace(/<link rel="preload"[^>]*as="(?:script|font)"[^>]*>\s*/g,'').replace(/<body[\s\S]*<\/body>/,()=>body);
  await fs.writeFile(path.join(outDir,`${route}.html`),html);
}

export async function writeStaticPages(outDir:string,options:ResolvedOptions):Promise<void>{
  const shell=await fs.readFile(path.join(outDir,'index.html'),'utf8');
  const pages=PAGES,corrections=await loadCorrections();
  await fs.copyFile(path.join(REPO,'config','corrections.json'),path.join(outDir,'corrections.json'));
  const published=await readOpenData(outDir);
  for(const name of FIXED_PAGES.map(([route])=>route).filter((route):route is Exclude<FixedRoute,'imprensa'|'perguntas'>=>route!=='imprensa'&&route!=='perguntas')){
    const entry=pages.pages[name];
    const inner=name==='sobre'?pages.pages.sobre.body():name==='apoie'?pages.pages.apoie.body():name==='correcoes'?pages.pages.correcoes.body(corrections,pages.CONTACT_EMAIL):name==='dados-abertos'?pages.pages['dados-abertos'].body(published?.manifest??null,published?.base??''):pages.layout('metodologia','Metodologia',`Metodologia`,esc(entry.description),`<p>Para senadores, os dados vêm da API de dados abertos do Senado Federal (CEAPS); lançamentos sem tipo de despesa ficam fora dos totais.</p>`);
    const noscript=`<noscript><main id="main">${inner}</main></noscript>`;
    // Same rule as the deputy pages: <route>.html, so the route answers without a redirect.
    await fs.writeFile(path.join(outDir,`${name}.html`),page(shell,{title:entry.title,description:entry.description,url:options.siteUrl+`/${name}`,type:'website',image:defaultCard(options.siteUrl)},noscript,name==='dados-abertos'&&published?datasetOf(published,options.siteUrl,'Dados abertos do Clareia: despesas da cota parlamentar',entry.description):undefined));
  }
  await writeApiPage(outDir,shell,pages,options);
}

async function writeEmbedPages(outDir:string,publicationId:string,deputies:Deputy[],period:Period):Promise<void>{
  const dir=path.join(outDir,'embed','estado');
  await fs.mkdir(dir,{recursive:true});
  for(const uf of Object.keys(UFS))await fs.writeFile(path.join(dir,`${uf}.html`),renderEmbedState(uf,deputies,period,publicationId));
}

type PageShares={states?:ReadonlyMap<string,{name:string;alt:string}>;votes?:ReadonlyMap<string,{name:string;alt:string}>};
export async function writePrerendered(outDir:string,publicationId:string,deputies:Deputy[],period:Period,options:ResolvedOptions,shares:Map<number,{name:string;alt:string}>=new Map(),extras:{deputies:Deputy[];period:Period}[]=[],senators:Senator[]=[],votes:PartyVote[]=[],deputyContent?:Map<number,DeputyContent>,senatorShares:Map<number,{name:string;alt:string}>=new Map(),hasAttendance=false,pageShares:PageShares={},lastmod:LastMod=new Map()):Promise<void>{
  const shell=await fs.readFile(path.join(outDir,'index.html'),'utf8');
  const keyVoteIds=votes.length?new Set(votes.map(v=>v.id)):undefined;
  const groups=[{deputies,period},...extras];
  const canonicalName=new Map<number,string>();
  for(const {deputies:group} of groups)for(const d of group)if(!canonicalName.has(d.id))canonicalName.set(d.id,d.name);
  for(const {deputies:group,period:own} of groups){
    for(const p of group){
      const file=path.join(outDir,'data',publicationId,'portraits',`${p.id}.jpg`),bytes=await fs.readFile(file).catch(()=>null);
      const portrait=bytes?{url:`${options.siteUrl}/data/${publicationId}/portraits/${p.id}.jpg`,...jpegSize(bytes)??{}}:null;
      // A file named <route>.html is served at <route> with no redirect; a folder index would answer 307 to a trailing slash.
      const page=path.join(outDir,`${deputyPath(p.id,p.name).slice(1)}.html`);
      await fs.mkdir(path.dirname(page),{recursive:true});
      const detail=deputyContent?.get(p.id);
      const resolved=detail?{...keyVoteIds?{keyVoteIds}:{},...detail,peers:detail.peers??group,peerNames:detail.peerNames??canonicalName}:undefined;
      await fs.writeFile(page,renderDeputy(shell,p,own,options.siteUrl,portrait,shares.has(p.id)?{url:`${options.siteUrl}/data/${publicationId}/share/${shares.get(p.id)!.name}.jpg`,alt:shares.get(p.id)!.alt}:null,resolved));
    }
  }
  for(const s of senators){
    if(!s.name||!plain(s.name))continue;
    const portraitBytes=typeof s.photo==='string'&&SENATOR_PHOTO.test(s.photo)?await fs.readFile(path.join(outDir,s.photo.slice(1))).catch(()=>null):null;
    const file=path.join(outDir,`${senatorPath(s.senatorId,plain(s.name)).slice(1)}.html`);
    await fs.mkdir(path.dirname(file),{recursive:true});
    const share=senatorShares.get(s.senatorId);
    await fs.writeFile(file,renderSenator(shell,s,options.siteUrl,portraitBytes?jpegSize(portraitBytes):null,share?{url:`${options.siteUrl}/senadores/share/${share.name}.jpg`,alt:share.alt}:null));
  }
  for(const uf of Object.keys(UFS)){
    await fs.mkdir(path.join(outDir,'estado'),{recursive:true});
    const share=pageShares.states?.get(uf);
    await fs.writeFile(path.join(outDir,'estado',`${uf}.html`),renderState(shell,uf,deputies,period,options.siteUrl,share?{url:`${options.siteUrl}/estado/share/${share.name}.jpg`,alt:share.alt}:null));
  }
  for(const party of partiesOf(deputies)){
    const file=path.join(outDir,`${partyPath(party.slug).slice(1)}.html`);
    await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,renderParty(shell,party,options.siteUrl,votes.length>0));
  }
  await writeEmbedPages(outDir,publicationId,deputies,period);
  for(const kind of sectionPages(hasAttendance)){
    await fs.writeFile(path.join(outDir,`${kind}.html`),renderSectionPage(shell,options.siteUrl,kind));
  }
  if(votes.length){
    await fs.writeFile(path.join(outDir,'votacoes.html'),renderVotesIndex(shell,votes,options.siteUrl));
    await fs.mkdir(path.join(outDir,'votacao'),{recursive:true});
    for(const v of votes){
      const share=pageShares.votes?.get(v.id);
      await fs.writeFile(path.join(outDir,'votacao',`${safeVoteId(v.id)}.html`),renderVote(shell,v,options.siteUrl,votes,share?{url:`${options.siteUrl}/votacao/share/${share.name}.jpg`,alt:share.alt}:null));
    }
  }
  await fs.writeFile(path.join(outDir,'index.html'),renderHome(shell,options.siteUrl));
  await fs.writeFile(path.join(outDir,'robots.txt'),robotsTxt(options));
  await fs.writeFile(path.join(outDir,'slugs.json'),slugsJson([...deputies,...extras.flatMap(x=>x.deputies)],senators));
  if(options.sitemap)await fs.writeFile(path.join(outDir,'sitemap.xml'),sitemapXml(options.siteUrl,[...deputies,...extras.flatMap(x=>x.deputies)],senators,votes,hasAttendance,deputies,lastmod));
}
