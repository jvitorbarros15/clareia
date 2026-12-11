import {canonical,hash} from './model.ts';
import {exclusionNote,money,partyText,senatorParty,senatorUf,spanOf,stateCaveats,stateOverview,voteDetails} from './prerender.ts';
import type {Deputy,PartyVote,Period,Senator} from './prerender.ts';
import type {CeilingUse,Standing} from './ceiling-use.ts';

export const TEMPLATE_VERSION=4,JPEG_QUALITY=85;
export const FORMATS={wide:{width:1200,height:630,suffix:''},square:{width:1080,height:1080,suffix:'-square'}} as const;
export type ShareFormat=keyof typeof FORMATS;

export const DISCLAIMER='Gasto maior não indica irregularidade';
export const SOURCE='Dados oficiais da Câmara dos Deputados';
export const SENATOR_SOURCE='Dados oficiais do Senado Federal (CEAPS)';

export type ShareStatus='full'|'partial'|'review'|'few-months'|'no-exercise';
export type ShareFact<Id extends string|number=number>={deputyId:Id;name:string;context:string;status:ShareStatus;label:string;value:string;ceiling:string;notes:string[];alt:string;source?:string;badge?:string;clampName?:boolean};

const OF_UF:Record<string,string>={BA:'da',PB:'da',AL:'de',GO:'de',MT:'de',MS:'de',MG:'de',PE:'de',RO:'de',RR:'de',SC:'de',SP:'de',SE:'de'};
const pct=(tenths:number)=>(tenths/10).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
// The position only appears with at least two comparable peers; a figure that is not confirmed gets no line at all.
export function ceilingLine(use:CeilingUse|undefined,standing:Standing|null,note?:string):string{
  if(use?.status!=='ok')return '';
  const ufs=[...new Set(use.counted.map(c=>c.uf))];
  if(ufs.length!==1)return '';
  const head=`${pct(use.tenths)}% do teto da cota ${OF_UF[ufs[0]!]??'do'} ${ufs[0]}`;
  const line=!standing||standing.uf!==ufs[0]||standing.total<2
    ?head
    :`${head} · ${standing.rank===1?'maior uso':standing.rank===standing.total?'menor uso':`${standing.rank}º maior uso`} entre ${standing.total} deputados comparáveis do estado`;
  return note?`${line} · ${note}`:line;
}

// The words come from the same helpers as deputyDescription, so the image says what the page says for the same person.
export function shareFactOf(p:Deputy,period:Period,standing:Standing|null=null,note?:string):ShareFact{
  const context=['Deputado(a) federal',p.uf,p.ufNote,partyText(p)].filter(Boolean).join(' · ');
  const exNote=p.noExercise?'':exclusionNote(p,period);
  const status:ShareStatus=p.noExercise?'no-exercise':p.heldMonths.length&&!p.hasCells?'review':p.heldMonths.length?'partial':exNote?'few-months':'full';
  const label=p.noExercise?'':`Despesas no recorte (${spanOf(period)})`;
  const value=p.noExercise?`Sem exercício confirmado em ${period.year}`:status==='review'?'Em revisão':money(p.cents);
  const ceiling=status==='full'||status==='few-months'?ceilingLine(p.use,standing,note):'';
  return {deputyId:p.id,name:p.name,context,status,label,value,ceiling,notes:exNote?[exNote]:[],alt:`Imagem de compartilhamento de ${p.name}. ${[label,value].filter(Boolean).join(': ')}. ${ceiling?ceiling+'. ':''}${DISCLAIMER}.`};
}

export function senatorShareFactOf(s:Senator):ShareFact{
  const name=(s.name??'').replace(/\s+/g,' ').trim();
  if(!name)throw new Error(`Senador ${s.senatorId} sem nome`);
  const context=['Senador(a)',senatorParty(s.months),senatorUf(s.months)].filter(Boolean).join(' · ');
  const label=`Despesas da CEAPS em ${s.year}`;
  const value=money(s.totalCents);
  const empty=s.review['empty-type']??0;
  const emptyNote=empty>0?`${empty} ${empty===1?'lançamento sem tipo de despesa fica':'lançamentos sem tipo de despesa ficam'} fora dos totais.`:'';
  return {deputyId:s.senatorId,name,context,status:'full',label,value,ceiling:'',notes:emptyNote?[emptyNote]:[],alt:`Imagem de compartilhamento de ${name}. ${label}: ${value}. ${DISCLAIMER}.`,source:SENATOR_SOURCE};
}

export function stateShareFactOf(uf:string,deputies:Deputy[],period:Period):ShareFact<string>|null{
  const {people,name,span,total}=stateOverview(uf,deputies,period);
  if(!people.length)return null;
  const caveats=stateCaveats(people);
  const alt=[`Em ${name}, o total da cota parlamentar em ${span} foi ${total}.`,...caveats,`${DISCLAIMER}.`].join(' ');
  return {deputyId:uf,name,context:`${people.length} ${people.length===1?'deputado federal':'deputados federais'} · ${span}`,status:caveats.length?'partial':'full',label:'Cota parlamentar gasta',value:total,ceiling:'',notes:[...caveats,DISCLAIMER],source:SOURCE,badge:uf,alt};
}

// A rejection with more Sim than Não needs the quorum note the page gives, and a missing result has no headline, so those votes keep the site icon.
export function voteShareFactOf(v:PartyVote):ShareFact<string>|null{
  const approved=v.approved==='1'||v.approved===true;
  if(v.approved===null||v.approved===undefined||(!approved&&v.declared.yes>v.declared.no))return null;
  const {name,date,result}=voteDetails(v);
  return {deputyId:v.id,name,context:`${date} · Câmara dos Deputados`,status:'full',label:'Resultado',value:result,ceiling:'',notes:[],source:SOURCE,badge:`Sim ${v.declared.yes}\nNão ${v.declared.no}`,clampName:true,alt:`${name} — votação de ${date}, com resultado: ${result}.`};
}

const PARTICLES=new Set(['de','da','do','das','dos','e']);
export function monogram(name:string):string{
  const words=name.normalize('NFC').split(/\s+/).filter(w=>/\p{L}/u.test(w));
  const main=words.filter(w=>!PARTICLES.has(w.toLowerCase()));
  const pick=main.length?main:words;
  const letter=(w:string)=>(w.match(/\p{L}/u)?.[0]??'').toLocaleUpperCase('pt-BR');
  if(!pick.length)return '?';
  return pick.length===1?letter(pick[0]):letter(pick[0])+letter(pick.at(-1)!);
}
const MONOGRAM_COLORS:[string,string][]=[['#e8edff','#1551ff'],['#e6eee5','#215e48'],['#f4e9d8','#7a4a0c'],['#efe6f3','#5b2a73'],['#f3e4e2','#9c2f28'],['#e3edf2','#1f5673']];
export const monogramColors=(id:number):{background:string;ink:string}=>{const [background,ink]=MONOGRAM_COLORS[Math.abs(id)%MONOGRAM_COLORS.length];return {background,ink};};

// Picks the type size from what has to fit, so a long name shrinks instead of overflowing; the renderer still rejects any overflow.
export type NameSize='xl'|'l'|'m'|'s'|'xs';
export function nameSize(name:string,format:ShareFormat):NameSize{
  const n=[...name].length,limits=format==='wide'?[22,32,44,60]:[18,28,40,56];
  return n<=limits[0]?'xl':n<=limits[1]?'l':n<=limits[2]?'m':n<=limits[3]?'s':'xs';
}
export function valueSize(value:string):'big'|'mid'|'small'{
  const n=[...value].length;
  return n<=15?'big':n<=21?'mid':'small';
}

export function shareHash(fact:ShareFact<string|number>,portrait:Uint8Array|null,assetsSha:string):string{
  return hash(canonical({version:TEMPLATE_VERSION,quality:JPEG_QUALITY,fact,portrait:portrait?hash(portrait):null,assets:assetsSha}));
}
export const shareName=(id:string|number,contentHash:string,format:ShareFormat)=>`${id}-${contentHash.slice(0,12)}${FORMATS[format].suffix}.jpg`;
