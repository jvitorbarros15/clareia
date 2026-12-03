import fs from 'node:fs/promises';
import path from 'node:path';
import {lock as acquireLock} from '../src/lock.ts';
import {auditAttendance} from '../src/attendance-audit.ts';
import {attendanceEventsUrl,attendanceReport,attendanceUrl,deputiesInOffice,parseAttendance,politeFetch,unavailablePage} from '../src/attendance.ts';
import type {AttendancePage,AttendanceSource} from '../src/attendance.ts';
import {findCpfs} from '../src/cpf-scan.ts';
import {coverageOf,parseFullSiteConfig} from '../src/full-site-config.ts';
import {canonical,hash} from '../src/model.ts';
import {PeopleCapture} from '../src/people-discovery.ts';
import {readLocalPeopleKey} from '../src/people-history.ts';
import {open,vaultKey} from '../src/vault.ts';

const args=process.argv.slice(2),value=(name:string)=>{const i=args.indexOf(name);return i<0?'':args[i+1]??'';};
if(args.includes('--help')){console.log('npm run collect:attendance -- --local --year AAAA --run ID [--ids ARQUIVO] [--offline]\nDois passes da página de presença em plenário de cada deputado em exercício no ano, uma página por segundo. Sem --ids, a lista vem da cobertura de pessoas do ano em config/full-site.json; --ids lê números separados por espaço, vírgula ou linha. Resultado apenas para revisão, sem publicação.');process.exit(0);}
for(let i=0;i<args.length;i++){if(['--local','--offline'].includes(args[i]))continue;if(['--year','--run','--ids'].includes(args[i])&&args[i+1]&&!args[i+1].startsWith('--')){i++;continue;}throw new Error('Argumento inválido');}
const year=Number(value('--year')),runId=value('--run'),offline=args.includes('--offline');
if(!/^20\d{2}$/.test(String(year))||!/^[a-zA-Z0-9-]{1,80}$/.test(runId))throw new Error('Ano ou execução inválidos');
let ids:number[];
if(value('--ids')){
  const listed=(await fs.readFile(value('--ids'),'utf8')).split(/[\s,]+/).filter(Boolean);
  if(listed.some(id=>!/^[1-9]\d{0,8}$/.test(id)))throw new Error('Lista de deputados inválida');
  ids=[...new Set(listed.map(Number))].sort((a,b)=>a-b);
}else{
  const {historyRun}=coverageOf(parseFullSiteConfig(JSON.parse(await fs.readFile(path.resolve('config/full-site.json'),'utf8'))),year),load=async(file:string)=>JSON.parse(await fs.readFile(path.resolve('data/private/people-history',historyRun,file),'utf8'));
  const temporal=await load('temporal.json'),audit=await load('temporal-audit.json');
  if(audit.status!=='passed'||audit.temporalSha256!==hash(canonical(temporal)))throw new Error('Cobertura temporal sem auditoria aprovada');
  ids=deputiesInOffice(temporal,year);
}
if(!ids.length)throw new Error('Nenhum deputado em exercício no ano nesta cobertura; informe --ids');
const key=args.includes('--local')?await readLocalPeopleKey():vaultKey(),root=path.resolve('data/private/attendance',runId);
await fs.mkdir(root,{recursive:true});
const release=await acquireLock(path.join(root,'running.lock'));
try{
  const fetcher=offline?async()=>new Response('',{status:404}):politeFetch(),capture=(folder:string)=>new PeopleCapture(path.join(root,folder),key,fetcher);
  const passes:{pages:AttendancePage[];sources:AttendanceSource[]}[]=[];
  for(const pass of [1,2]){
    const c=capture('pass-'+pass),pages:AttendancePage[]=[];let failing=0;
    for(const [done,id] of ids.entries()){
      let bytes:Uint8Array|undefined;try{({bytes}=await c.get(attendanceUrl(id,year)));}catch{}
      failing=bytes?0:failing+1;if(failing===10&&!offline)throw new Error('Dez páginas seguidas indisponíveis; a coleta parou para não insistir');
      pages.push(bytes?parseAttendance(bytes,id,year):unavailablePage(id,year));
      if((done+1)%50===0||done+1===ids.length)console.log(`Presença passo ${pass}: ${done+1}/${ids.length}`);
    }
    passes.push({pages,sources:c.captures.map(s=>({...s,pass}))});
  }
  const report=attendanceReport(year,passes[0].pages,passes[1].pages,passes.flatMap(p=>p.sources),new Date().toISOString());
  if(findCpfs(JSON.stringify(report),new Set()))throw new Error('Identificador privado no relatório');
  const api=capture('api'),events=async(id:number,month:number)=>{
    const out:unknown[]=[];
    for(let page=1;page<=20;page++){const {data}=await api.json(attendanceEventsUrl(id,year,month,page));if(!Array.isArray(data.dados))throw new Error('Contrato de eventos mudou');out.push(...data.dados);if(data.dados.length<100)break;}
    return out;
  };
  const audit=await auditAttendance(report,async s=>open(await fs.readFile(path.join(root,'pass-'+s.pass,s.file)),key),events);
  await fs.writeFile(path.join(root,'attendance.json'),JSON.stringify(report));await fs.writeFile(path.join(root,'audit.json'),JSON.stringify(audit,null,2));
  const issues:Record<string,number>={};for(const p of report.pages)for(const i of p.issues)issues[i]=(issues[i]??0)+1;
  console.log(JSON.stringify({audit:audit.status,failures:audit.failures.length,sample:audit.sample,metrics:report.metrics,issues,publicationEligible:report.publicationEligible}));
  if(audit.status!=='passed')process.exitCode=1;
}catch(e){console.error('Coleta de presença recusada: '+(e instanceof Error?e.message.slice(0,200):'erro'));process.exitCode=1;}
finally{await release();}
