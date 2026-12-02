import {parse} from 'parse5';
import {BASE,canonical,hash} from './model.ts';
import {redactCpf} from './cpf-scan.ts';
import {portalAttr,portalNodes} from './cota-portal.ts';

export const ATTENDANCE_AGENT='Clareia (https://clareia.org; contato@clareia.org)';
export const attendanceUrl=(deputyId:number,year:number)=>`https://www.camara.leg.br/deputados/${deputyId}/presenca-plenario/${year}`;
export const attendanceEventsUrl=(deputyId:number,year:number,month:number,page:number)=>{const m=String(month).padStart(2,'0');return `${BASE}/deputados/${deputyId}/eventos?dataInicio=${year}-${m}-01&dataFim=${year}-${m}-${new Date(Date.UTC(year,month,0)).getUTCDate()}&itens=100&ordem=ASC&ordenarPor=dataHoraInicio&pagina=${page}`;};
export const DAY_HEADERS=['Data','Frequência por Sessão','Frequência por Dia/Justificativa'];
export const TOTAL_LABELS=[
  'Total de sessões deliberativas com Ordem do Dia iniciada, na Sessão Legislativa*',
  'Total de ausências não justificadas em sessões deliberativas com Ordem do Dia iniciada*',
  'Total de dias com sessões deliberativas realizadas no período',
  'Total de dias com presença nas sessões deliberativas',
  'Total de dias com ausências justificadas em sessões deliberativas',
  'Total de dias com ausências não justificadas em sessões deliberativas',
];
export const FOOTNOTES=['* Ato da Mesa n. 191 de 2017','Obs.: No período de exercício no mandato do parlamentar.'];
export type AttendanceTotal={label:string;count:number;percent:string};
export type AttendanceDay={date:string;sessions:{label:string;frequency:string}[];dayFrequency:string;justification:string|null};
export type AttendancePage={deputyId:number;year:number;totals:AttendanceTotal[]|null;days:AttendanceDay[];issues:string[]};
export type AttendanceSource={url:string;sha256:string;file:string;bytes:number;fetchedAt:string;pass:number};
export type AttendanceReport={schema:'clareia.attendance.v1';contentSha256:string;status:'review-required';publicationEligible:false;year:number;createdAt:string;sources:AttendanceSource[];pages:AttendancePage[];metrics:{deputies:number;reconciled:number;held:number;unavailable:number;noData:number}};

// The day column carries either the frequency or, for a justified absence, the justification itself.
// Any wording of presence or absence other than the three known ones is not guessed.
export const frequencyKind=(label:string):'presence'|'absence'|'justified'|'unknown'=>label==='Presença'||label==='Presença (~)'?'presence':label==='Ausência'?'absence':/^(presen|aus[eê]n)/i.test(label)||!/\p{L}/u.test(label)?'unknown':'justified';
// The help link inside a cell ("Observações ?") is not part of the frequency.
const text=(node:any):string=>{const own=(n:any):string=>n.nodeName==='#text'?n.value:n.tagName==='a'?'':(n.childNodes??[]).map(own).join(' ');return redactCpf(own(node).replace(/\s+/g,' ').trim());};
const inside=(node:any,tag:string):any[]=>portalNodes(node).filter(n=>n.tagName===tag);

export function parseAttendance(bytes:Uint8Array,deputyId:number,year:number):AttendancePage{
  const page:AttendancePage={deputyId,year,totals:null,days:[],issues:[]},hold=(issue:string)=>{page.issues.push(issue);};
  let html:string;try{html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return {...page,issues:['invalid-html']};}
  const root=parse(html),tables=inside(root,'table'),dayTable=tables.find(t=>inside(t,'th').length),totalsTable=tables.find(t=>t!==dayTable);
  if(!inside(root,'h2').some(h=>text(h)===`Presença em Plenário - ${year}`))hold('year-mismatch');
  // The Câmara says so in plain text when the deputy has no plenary record for the year.
  if(!tables.length&&!page.issues.length&&text(root).includes(`Não há dados disponíveis para o ano de ${year}.`))return {...page,issues:['no-data']};
  if(!FOOTNOTES.every(f=>html.replace(/\s+/g,' ').includes(f)))hold('footnote-changed');
  if(!dayTable||canonical(inside(dayTable,'th').map(text))!==canonical(DAY_HEADERS))hold('headers-changed');
  else for(const row of inside(dayTable,'tbody').flatMap(b=>inside(b,'tr'))){
    const cells=inside(row,'td'),kind=portalAttr(row,'class'),day=page.days.at(-1);
    if(cells.length!==3){hold('rows-changed');continue;}
    if(kind==='info-data'){
      const date=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(text(cells[0])),dayFrequency=text(cells[2]);
      if(!date||Number(date[3])!==year||text(cells[0])!==(date[0]+' '+dayFrequency).trim()){hold('rows-changed');continue;}
      page.days.push({date:`${date[3]}-${date[2]}-${date[1]}`,sessions:[],dayFrequency,justification:frequencyKind(dayFrequency)==='justified'?dayFrequency:null});
    }else if(kind==='info-data__child'&&day&&text(cells[0]))day.sessions.push({label:text(cells[0]),frequency:text(cells[1])});
    else hold('rows-changed');
  }
  if(page.days.some(d=>!d.sessions.length))hold('rows-changed');
  if(page.days.some(d=>frequencyKind(d.dayFrequency)==='unknown'||d.sessions.some(s=>frequencyKind(s.frequency)==='unknown')))hold('unknown-frequency');
  if(!totalsTable)hold('totals-missing');
  else{
    const rows=inside(totalsTable,'tr').map(r=>inside(r,'td').map(text)).filter(r=>r.length===3&&r[0]),totals=rows.slice(1).map(([label,count,percent])=>({label,count:Number(count),percent}));
    if(rows[0]?.[0]!==String(year))hold('year-mismatch');
    if(canonical(totals.map(t=>t.label))!==canonical(TOTAL_LABELS)||rows.slice(1).some(r=>!/^\d{1,4}$/.test(r[1])||!/^\d{1,3},\d{2}%$/.test(r[2])))hold('totals-changed');
    else{
      page.totals=totals;
      const count=(kind:string)=>page.days.filter(d=>frequencyKind(d.dayFrequency)===kind).length;
      if(!totals[2].count)hold('totals-empty');
      else if(!page.issues.includes('headers-changed')&&(count('presence')!==totals[3].count||count('justified')!==totals[4].count||count('absence')!==totals[5].count))hold('days-mismatch');
    }
  }
  page.issues=[...new Set(page.issues)].sort();
  return page;
}
export const unavailablePage=(deputyId:number,year:number):AttendancePage=>({deputyId,year,totals:null,days:[],issues:['page-unavailable']});
export const attendanceContentId=(r:Pick<AttendanceReport,'schema'|'year'|'pages'|'metrics'>)=>hash(canonical({schema:r.schema,year:r.year,pages:r.pages,metrics:r.metrics}));
export const attendanceMetrics=(pages:AttendancePage[])=>({deputies:pages.length,reconciled:pages.filter(p=>!p.issues.length).length,held:pages.filter(p=>p.issues.length).length,unavailable:pages.filter(p=>p.issues.includes('page-unavailable')).length,noData:pages.filter(p=>p.issues.includes('no-data')).length});
export function attendanceReport(year:number,first:AttendancePage[],second:AttendancePage[],sources:AttendanceSource[],createdAt:string):AttendanceReport{
  if(canonical(first)!==canonical(second))throw new Error('Páginas mudaram entre os passes; nada foi aprovado');
  const body={schema:'clareia.attendance.v1' as const,year,pages:second,metrics:attendanceMetrics(second)};
  return {...body,contentSha256:attendanceContentId(body),status:'review-required',publicationEligible:false,createdAt,sources};
}
// In office in any month of the year, from the same temporal coverage the expenses and votes use.
export const deputiesInOffice=(temporal:{people:{id:number;months:{year:number;exercise:string}[]}[]},year:number):number[]=>temporal.people.filter(p=>p.months.some(m=>m.year===year&&m.exercise!=='outside')).map(p=>p.id).sort((a,b)=>a-b);
// One request per second at most, counted from the start of the previous one, retries included.
export function politeFetch(fetcher:(url:string,init?:RequestInit)=>Promise<Response>=fetch,wait:(ms:number)=>Promise<void>=ms=>new Promise(r=>setTimeout(r,ms)),now:()=>number=Date.now){
  let next=0;
  return async(url:string,init?:RequestInit):Promise<Response>=>{
    const delay=next-now();if(delay>0)await wait(delay);
    next=Math.max(now(),next)+1000;
    return fetcher(url,{...init,headers:{...init?.headers as Record<string,string>,...new URL(url).hostname==='www.camara.leg.br'?{Accept:'text/html'}:{},'User-Agent':ATTENDANCE_AGENT}});
  };
}
