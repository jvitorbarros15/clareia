// The sitemap's lastmod: for each page, the collection date of the newest run whose data it shows. Never the build time.
import type {SiteAttendance} from './attendance-site.ts';
import {PARTIES} from './parties.ts';
import {UFS,deputyPath,senatorPath,statePath,votePath} from './prerender.ts';
import type {Deputy,LastMod,PartyVote,Senator} from './prerender.ts';

type Input={defaultYear:number;years:{year:number;collectedAt:string;deputies:Deputy[];attendance:SiteAttendance|null;attendanceCollectedAt?:string}[];names:ReadonlyMap<number,string>;senators:Senator[];votes:PartyVote[];votesCollectedAt?:string;billsCollectedAt?:string;activity:ReadonlyMap<number,{bills:unknown[];votes:unknown[]}>};

const newest=(...dates:(string|null|undefined)[])=>dates.filter((d):d is string=>Boolean(d)).sort().at(-1);

export function lastModified(input:Input):LastMod{
  const out=new Map<string,string>(),set=(path:string,date:string|undefined)=>{if(date)out.set(path,date);};
  const current=input.years.find(y=>y.year===input.defaultYear)!,expenses=current.collectedAt;
  const attendance=current.attendance?current.attendanceCollectedAt:undefined,votes=input.votes.length?input.votesCollectedAt:undefined;
  set('/',newest(...input.years.map(y=>y.collectedAt),attendance,votes,input.billsCollectedAt));
  for(const path of ['/rankings','/dados-abertos','/imprensa',...Object.keys(UFS).map(statePath)])set(path,expenses);
  set('/presenca',attendance);
  for(const {slug} of Object.values(PARTIES))set(`/partido/${slug}`,newest(expenses,votes));
  const latest=input.years.reduce((a,b)=>b.year>a.year?b:a);
  set('/perguntas',newest(latest.collectedAt,latest.attendance?latest.attendanceCollectedAt:undefined));
  for(const [id,name] of input.names){
    const own=input.years.filter(y=>y.deputies.some(d=>d.id===id)),activity=input.activity.get(id);
    // The page shows every year's total, and the attendance of the year it opens with.
    const shown=own.find(y=>y.year===input.defaultYear)??own.reduce((a,b)=>b.year>a.year?b:a);
    set(deputyPath(id,name),newest(...own.map(y=>y.collectedAt),shown.attendance?.people[id]?shown.attendanceCollectedAt:undefined,activity?.votes.length?input.votesCollectedAt:undefined,activity?.bills.length?input.billsCollectedAt:undefined));
  }
  for(const s of input.senators)if(s.name)set(senatorPath(s.senatorId,s.name.replace(/\s+/g,' ').trim()),newest(s.collectedAt,...(s.years??[]).map(y=>y.collectedAt)));
  if(votes){set('/votacoes',votes);for(const v of input.votes)set(votePath(v.id),votes);}
  return out;
}
