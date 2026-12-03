import type {SiteAttendancePerson} from './attendance-site.ts';

const MONTHS=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
// Positions in the Câmara totals table: days with deliberative sessions, with justified and with unjustified absence.
const DAYS=2,JUSTIFIED=4,UNJUSTIFIED=5;

// Ranked by the Câmara's own count of days with unjustified absence. Whoever the Câmara has no data for, or is held, is counted and never read as zero.
export function attendanceRanking<P extends {officialId:number;name:string}>(people:readonly P[],entries:Record<string,SiteAttendancePerson>){
  const rows:{person:P;unjustified:number;percent:string;justified:number;days:number}[]=[];let noData=0,held=0;
  for(const person of people){
    const a=entries[person.officialId];
    if(!a)continue;
    if('held' in a)held++;else if('noData' in a)noData++;
    else rows.push({person,unjustified:a.totals[UNJUSTIFIED][0],percent:a.totals[UNJUSTIFIED][1],justified:a.totals[JUSTIFIED][0],days:a.totals[DAYS][0]});
  }
  rows.sort((a,b)=>b.unjustified-a.unjustified||a.person.name.localeCompare(b.person.name,'pt-BR'));
  return {rows,noData,held};
}
// Says when someone was in office for only part of the published months, from the same monthly coverage the expenses use.
// Only months reported outside the mandate move the edges: a partial month is still a month in office.
export function exerciseNote(months:readonly {month:number;exercise?:string|null;records?:number;exerciseReview?:unknown}[]|null|undefined,scopeMonths:readonly number[]):string{
  if(!months?.length||!scopeMonths.length)return '';
  const of=(month:number)=>months.find(m=>m.month===month);
  if(scopeMonths.some(month=>{const e=of(month)?.exercise;return !e||e==='unknown'||e==='conflict';}))return '';
  const inOffice=scopeMonths.filter(month=>{const m=of(month)!;return m.exercise!=='outside'||(m.records??0)>0||Boolean(m.exerciseReview);});
  if(!inOffice.length)return '';
  const first=inOffice[0],last=inOffice.at(-1)!,name=(month:number)=>MONTHS[month-1];
  if(inOffice.length!==scopeMonths.filter(m=>m>=first&&m<=last).length)return `em exercício em ${inOffice.length} de ${scopeMonths.length} meses`;
  const late=first!==scopeMonths[0],early=last!==scopeMonths.at(-1);
  if(first===last&&(late||early))return `em exercício só em ${name(first)}`;
  return late&&early?`em exercício de ${name(first)} a ${name(last)}`:late?`em exercício desde ${name(first)}`:early?`em exercício até ${name(last)}`:'';
}
