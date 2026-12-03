import {canonical,hash} from './model.ts';
import {redactCpf} from './cpf-scan.ts';
import {attendanceContentId,attendanceMetrics,attendanceUrl} from './attendance.ts';
import type {AttendancePage,AttendanceReport,AttendanceSource} from './attendance.ts';

export type AttendanceSample={deputyIds:number[];months:number[]};
// Chosen by the content itself, so a rerun of the same report checks the same deputies and months.
export function attendanceSample(report:AttendanceReport,deputies=5,months=2):AttendanceSample{
  const clean=report.pages.filter(p=>!p.issues.length),order=<T>(list:T[],key:(item:T)=>string)=>[...list].sort((a,b)=>hash(report.contentSha256+key(a)).localeCompare(hash(report.contentSha256+key(b))));
  return {deputyIds:order(clean,p=>'d'+p.deputyId).slice(0,deputies).map(p=>p.deputyId),months:order([...new Set(clean.flatMap(p=>p.days.map(d=>Number(d.date.slice(5,7)))))],m=>'m'+m).slice(0,months)};
}
// Reads the two tables again without the HTML parser the collector uses.
function reparse(bytes:Uint8Array){
  const html=new TextDecoder().decode(bytes),clean=(cell:string)=>redactCpf(cell.replace(/<a\b[\s\S]*?<\/a>/g,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim());
  const rows=(table='')=>[...table.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)].map(m=>({child:m[1].includes('info-data__child'),cells:[...m[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(c=>clean(c[1]))}));
  const [dayTable,totalsTable]=[...html.matchAll(/<table\b[\s\S]*?<\/table>/g)].map(m=>m[0]),days:[string,string,string[][]][]=[];
  for(const r of rows(dayTable)){
    if(r.cells.length!==3)continue;
    if(r.child)days.at(-1)?.[2].push([r.cells[0],r.cells[1]]);
    else days.push([r.cells[0].slice(6,10)+'-'+r.cells[0].slice(3,5)+'-'+r.cells[0].slice(0,2),r.cells[2],[]]);
  }
  return {days,totals:rows(totalsTable).map(r=>r.cells).filter(c=>c.length===3&&c[0].startsWith('Total'))};
}
const sameAsReport=(page:AttendancePage,seen:ReturnType<typeof reparse>)=>canonical(seen)===canonical({days:page.days.map(d=>[d.date,d.dayFrequency,d.sessions.map(s=>[s.label,s.frequency])]),totals:(page.totals??[]).map(t=>[t.label,String(t.count),t.percent])});
const consistent=({days,totals}:ReturnType<typeof reparse>)=>{
  const present=days.filter(d=>d[1].startsWith('Presença')).length,absent=days.filter(d=>d[1]==='Ausência').length;
  return totals.length===6&&Number(totals[3][1])===present&&Number(totals[4][1])===days.length-present-absent&&Number(totals[5][1])===absent;
};
const plenarySessions=(raw:unknown[]):{id:number;date:string}[]=>(raw as {id:number;dataHoraInicio:string;descricaoTipo:string;orgaos:{sigla:string}[]}[]).filter(e=>e.descricaoTipo==='Sessão Deliberativa'&&e.orgaos?.some(o=>o.sigla==='PLEN')).map(e=>({id:e.id,date:String(e.dataHoraInicio).slice(0,10)}));

// Shares the rules and the author with the collector, so the re-reading detects implementation
// differences only. The API check is the independent one: on a day when every Câmara session on the
// page is Presença, each plenary session the API lists for that day must be in the deputy's own list.
// A session is taken as listed when it appears for any sampled deputy; sessions of the Congresso
// and days the API lists nothing for are not compared.
export async function auditAttendance(report:AttendanceReport,read:(source:AttendanceSource)=>Promise<Uint8Array>,events:(deputyId:number,month:number)=>Promise<unknown[]>,sample:AttendanceSample=attendanceSample(report)):Promise<{status:'passed'|'failed';failures:string[];checkedAt:string;contentSha256:string;sample:AttendanceSample&{daysChecked:number}}>{
  const failures:string[]=[];
  if(report.status!=='review-required'||report.publicationEligible!==false)failures.push('publication-gate');
  if(attendanceContentId(report)!==report.contentSha256)failures.push('content-id');
  if(canonical(attendanceMetrics(report.pages))!==canonical(report.metrics)||new Set(report.pages.map(p=>p.deputyId)).size!==report.pages.length)failures.push('metrics');
  for(const page of report.pages){
    if(page.issues.includes('page-unavailable'))continue;
    const seen=[];
    for(const pass of [1,2]){
      const source=report.sources.find(s=>s.pass===pass&&s.url===attendanceUrl(page.deputyId,report.year));
      if(!source){failures.push('missing-source-'+page.deputyId);continue;}
      const bytes=await read(source);
      if(hash(bytes)!==source.sha256||bytes.length!==source.bytes){failures.push('source-hash-'+page.deputyId);continue;}
      seen.push(reparse(bytes));
    }
    if(seen.length!==2)continue;
    if(canonical(seen[0])!==canonical(seen[1]))failures.push('passes-'+page.deputyId);
    if(page.issues.length)continue;
    if(!sameAsReport(page,seen[1]))failures.push('page-'+page.deputyId);
    if(!consistent(seen[1]))failures.push('consistency-'+page.deputyId);
  }
  let daysChecked=0;
  for(const month of sample.months){
    const own=new Map<number,Set<number>>(),listed=new Map<string,Set<number>>();
    for(const id of sample.deputyIds)try{
      const sessions=plenarySessions(await events(id,month));own.set(id,new Set(sessions.map(s=>s.id)));
      for(const s of sessions)listed.set(s.date,(listed.get(s.date)??new Set()).add(s.id));
    }catch{failures.push(`api-unavailable-${id}-${month}`);}
    for(const [id,mine] of own)for(const day of report.pages.find(p=>p.deputyId===id)?.days??[]){
      const sessions=day.sessions.filter(s=>!s.label.startsWith('SESSÃO CONJUNTA')),api=listed.get(day.date);
      if(Number(day.date.slice(5,7))!==month||!api||!sessions.length||api.size>sessions.length||sessions.some(s=>s.frequency!=='Presença'))continue;
      daysChecked++;
      if([...api].some(session=>!mine.has(session)))failures.push(`api-presence-${id}-${day.date}`);
    }
  }
  // An audit that could not compare a single day against the API has not checked anything.
  if(!daysChecked)failures.push('api-sample-empty');
  return {status:failures.length?'failed':'passed',failures,checkedAt:new Date().toISOString(),contentSha256:report.contentSha256,sample:{...sample,daysChecked}};
}
