import {TOTAL_LABELS,attendanceContentId,attendanceUrl} from './attendance.ts';
import type {AttendanceReport} from './attendance.ts';

export type SiteAttendancePerson={totals:[number,string][];url:string}|{noData:true;url:string}|{held:true};
export type SiteAttendance={schema:'clareia.site-attendance.v1';year:number;reportSha256:string;labels:string[];people:Record<string,SiteAttendancePerson>};

// The site only carries a report whose own audit passed for exactly this content. The Câmara totals go out as given:
// a page with no issue publishes its six totals, the Câmara's own "no data" is said as such, anything else is held.
export function buildSiteAttendance(report:AttendanceReport,audit:{status?:unknown;contentSha256?:unknown;sample?:{daysChecked?:unknown}}|null|undefined,year:number):SiteAttendance{
  if(audit?.status!=='passed'||!(Number(audit.sample?.daysChecked)>0)||audit.contentSha256!==report?.contentSha256||attendanceContentId(report)!==report.contentSha256)throw new Error('Presença sem auditoria aprovada para esta versão');
  if(report.schema!=='clareia.attendance.v1'||report.year!==year)throw new Error('Presença de outro ano ou formato');
  const people:Record<string,SiteAttendancePerson>={};
  for(const p of report.pages){
    if(p.year!==year||!Number.isSafeInteger(p.deputyId)||p.deputyId<=0||String(p.deputyId) in people)throw new Error('Página de presença inválida ou repetida');
    const url=attendanceUrl(p.deputyId,year);
    if(p.issues.length){people[p.deputyId]=p.issues.length===1&&p.issues[0]==='no-data'?{noData:true,url}:{held:true};continue;}
    if(p.totals?.length!==TOTAL_LABELS.length||p.totals.some((t,i)=>t.label!==TOTAL_LABELS[i]||!Number.isSafeInteger(t.count)||t.count<0||!/^\d{1,3},\d{2}%$/.test(t.percent)))throw new Error('Quadro de totais de presença fora do formato');
    people[p.deputyId]={totals:p.totals.map(t=>[t.count,t.percent]),url};
  }
  return {schema:'clareia.site-attendance.v1',year,reportSha256:report.contentSha256,labels:[...TOTAL_LABELS],people};
}
// Only the deputies of the year's published scope travel; a deputy of the scope without a page gets nothing.
export function attendanceForScope(attendance:SiteAttendance,ids:readonly number[]):SiteAttendance{
  return {...attendance,people:Object.fromEntries(ids.filter(id=>id in attendance.people).map(id=>[id,attendance.people[id]]))};
}
export const attendanceCounts=(attendance:SiteAttendance)=>{const all=Object.values(attendance.people);return {published:all.filter(p=>'totals' in p).length,noData:all.filter(p=>'noData' in p).length,held:all.filter(p=>'held' in p).length};};
