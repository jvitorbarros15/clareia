// A two-year build with parties, ceiling, attendance and votes, enough for every kind of public page.
import fs from 'node:fs/promises';
import path from 'node:path';
import {openDB} from '../../src/store.ts';
import {publishDomain,recordDomainAudit} from '../../src/publications.ts';
import {buildSite} from '../../src/build-site.ts';
import type {SiteOptions} from '../../src/prerender.ts';
import {canonical,hash,snapshotId} from '../../src/model.ts';
import type {Expense,Snapshot} from '../../src/model.ts';
import {storePeopleCoverage} from '../../src/people-publication.ts';
import type {PeopleCoverage} from '../../src/people-publication.ts';
import {storeVotesVersion} from '../../src/votes-publication.ts';
import type {SiteCeiling} from '../../src/ceiling-site.ts';
import type {SiteAttendance} from '../../src/attendance-site.ts';

export const PEOPLE=[
  {id:1,name:'Ana Souza',party:'PT',uf:'SP',cents:5_000_000,absences:2},
  {id:2,name:'Bruno Lima',party:'PL',uf:'SP',cents:7_000_000,absences:9},
  {id:3,name:'Maria Aparecida do Nascimento Albuquerque Cavalcanti',party:'PL',uf:'RN',cents:6_000_000,absences:0}
];
const UFS='AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ');
export const COLLECTED={2025:'2026-03-10T12:00:00Z',2026:'2026-12-05T02:00:00Z',attendance:'2026-12-20T12:00:00Z',votes:'2026-11-09T12:00:00Z'};
const report={checkedAt:'2026-12-21T00:00:00Z',status:'passed'};

// The first month takes the remainder, so each year adds up to the exact total.
const share=(cents:number,months:number[],month:number)=>Math.floor(cents/months.length)+(month===months[0]?cents%months.length:0);
function version(year:number,months:number[],collectedAt:string):Snapshot{
  const records:Expense[]=PEOPLE.flatMap(p=>months.map(month=>({id:`r${year}-${p.id}-${month}`,personId:p.id,year,month,category:'COMBUSTÍVEIS',supplier:'Posto Exemplo Ltda',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents:share(p.cents,months,month),documentCents:share(p.cents,months,month),disallowedCents:0,source:{url:'https://dadosabertos.camara.leg.br/api/v2/x',sha256:'s',row:month,fetchedAt:collectedAt}})));
  const total=records.reduce((n,r)=>n+r.cents,0),body={metric:'test.metric',scope:{year,months,ids:PEOPLE.map(p=>p.id),legislature:57},people:PEOPLE.map(p=>({id:p.id,name:p.name,photo:null,sourceUrl:`https://www.camara.leg.br/deputados/${p.id}`,uf:p.uf,profileFetchedAt:collectedAt})),records,collectedAt,publishedAt:collectedAt,pages:[],validation:{stablePasses:2,recordCount:records.length,totalCents:total,independentTotalCents:String(total),duplicatePolicy:'x',limitations:[]}};
  return {...body,id:snapshotId(body)};
}

export async function buildSeoSite(dir:string,options:SiteOptions):Promise<{dist:string;publicationId:string}>{
  const portraits=path.join(dir,'portraits'),dist=path.join(dir,'dist'),db=await openDB(true);
  await fs.mkdir(portraits,{recursive:true});
  try{
    const months={2025:[1,2,3,4,5,6,7,8,9,10,11,12],2026:[1,3,4,5,6,7,8,9,10,11]};
    const old=version(2025,months[2025],COLLECTED[2025]),latest=version(2026,months[2026],COLLECTED[2026]);
    // The default year is published last, so it is the active version.
    for(const v of [latest,old]){await publishDomain(db,'despesas',v);await recordDomainAudit(db,v.id,'passed',report);}
    const rows=([2025,2026] as const).flatMap(year=>PEOPLE.flatMap(p=>months[year].map(month=>({personId:p.id,year,month,exercise:'full',exerciseReview:false,partyStatus:'single',party:p.party,partyValues:[],ufStatus:'single',uf:p.uf,review:false,partialScope:false}))));
    const body={schema:'clareia.people-coverage.v1' as const,metric:'camara.people.monthly-coverage.v1' as const,scope:{legislature:57,start:'2025-01-01',end:'2026-11-30',sampleIds:[1]},temporalSha256:hash('t'),crosscheckSha256:hash('c'),collectedAt:'2026-12-01T12:00:00Z',rows};
    const coverage:PeopleCoverage={...body,id:hash(canonical({schema:body.schema,metric:body.metric,scope:body.scope,rows})),publishedAt:'2026-12-01T13:00:00Z'};
    await storePeopleCoverage(db,coverage);await recordDomainAudit(db,coverage.id,'passed',report);
    const vote={id:'2635476-36',date:'2025-05-15',organ:'PLEN',approved:'1',kind:'merito' as const,description:'Aprovado o Projeto',objects:[{billId:5,title:'PL 5/2025',summary:'Altera as regras de transparência.'}],declared:{yes:2,no:1,other:0},observed:{Sim:2,'Não':1},ballots:3,issues:[]};
    const ballots:[string,number,string][]=[[vote.id,1,'Sim'],[vote.id,2,'Não'],[vote.id,3,'Sim']];
    const meta={schema:'clareia.votes-version.v1' as const,metric:'camara.votes.nominal.v1' as const,scope:{years:[2025]}};
    const votes={...meta,id:hash(canonical({...meta,votes:[vote],ballotsSha256:hash(canonical(ballots))})),collectedAt:COLLECTED.votes,publishedAt:COLLECTED.votes,votes:[vote],ballots};
    await storeVotesVersion(db,votes);await recordDomainAudit(db,votes.id,'passed',report);
    const ceiling=(year:number):SiteCeiling=>({schema:'clareia.site-ceiling.v1',year,unit:'monthly-ceiling-per-uf-cents',act:'Ato da Mesa nº 270/2023, Anexo I',effectiveFrom:'2023-02-01',actUrl:'https://www2.camara.leg.br/ato',annexUrl:'https://www2.camara.leg.br/anexo',reportSha256:hash('ceiling'+year),byUf:Object.fromEntries(UFS.map((uf,i)=>[uf,Array.from({length:12},()=>4_000_000+i*50_000)]))});
    const attendance=(year:number):SiteAttendance=>({schema:'clareia.site-attendance.v1',year,reportSha256:hash('attendance'+year),labels:['Sessões','Presenças','Dias com sessão','Dias presentes','Ausências justificadas','Ausências não justificadas'],people:Object.fromEntries(PEOPLE.map(p=>[p.id,{totals:[[90,'100,00%'],[80,'88,89%'],[90,'100,00%'],[80,'88,89%'],[1,'1,11%'],[p.absences,'10,00%']],url:`https://www.camara.leg.br/deputados/${p.id}`}]))});
    const {publicationId}=await buildSite(db,dist,portraits,options,{defaultYear:2025,years:[
      {year:2025,publicationId:old.id,ceiling:ceiling(2025),attendance:attendance(2025),attendanceCollectedAt:COLLECTED.attendance,coverageId:coverage.id},
      {year:2026,publicationId:latest.id,ceiling:ceiling(2026),attendance:attendance(2026),attendanceCollectedAt:COLLECTED.attendance,coverageId:coverage.id}]});
    return {dist,publicationId};
  }finally{await db.close();}
}
