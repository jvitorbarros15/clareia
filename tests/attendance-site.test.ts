import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {snapshotId} from '../src/model.ts';
import type {Expense} from '../src/model.ts';
import {TOTAL_LABELS,attendanceReport,attendanceUrl,unavailablePage} from '../src/attendance.ts';
import type {AttendancePage} from '../src/attendance.ts';
import {attendanceCounts,attendanceForScope,buildSiteAttendance} from '../src/attendance-site.ts';
import {attendanceRanking,exerciseNote} from '../src/attendance-view.ts';
import {openDB} from '../src/store.ts';
import {publishDomain,recordDomainAudit} from '../src/publications.ts';
import {buildSite} from '../src/build-site.ts';

const counts=(unjustified:number,justified=0,days=100):[number,string][]=>[[days+5,'100,00%'],[unjustified+1,'1,00%'],[days,'100,00%'],[days-unjustified-justified,'90,00%'],[justified,'5,00%'],[unjustified,(unjustified*100/days).toFixed(2).replace('.',',')+'%']];
const clean=(deputyId:number,unjustified:number,justified=0,days=100):AttendancePage=>({deputyId,year:2025,totals:counts(unjustified,justified,days).map(([count,percent],i)=>({label:TOTAL_LABELS[i],count,percent})),days:[],issues:[]});
const pages=():AttendancePage[]=>[clean(1,3,2),clean(2,9,1,40),{deputyId:3,year:2025,totals:null,days:[],issues:['no-data']},{...clean(4,50),issues:['days-mismatch']},unavailablePage(5,2025)];
const made=(list=pages())=>{const report=attendanceReport(2025,list,list,[],'2026-12-02T00:00:00Z');return {report,audit:{status:'passed',contentSha256:report.contentSha256,sample:{daysChecked:3}}};};
const site=(list=pages())=>{const {report,audit}=made(list);return buildSiteAttendance(report,audit,2025);};

test('a reconciled page publishes the six Câmara totals as given, with the labels once and the source page',()=>{
  const {report,audit}=made(),built=buildSiteAttendance(report,audit,2025);
  assert.deepEqual(built.labels,TOTAL_LABELS);assert.equal(built.reportSha256,report.contentSha256);
  assert.deepEqual(built.people[1],{totals:counts(3,2),url:attendanceUrl(1,2025)});
  assert.deepEqual(built.people[2],{totals:counts(9,1,40),url:'https://www.camara.leg.br/deputados/2/presenca-plenario/2025'});
});
test('the Câmara saying it has no data is published as such; any other issue is held and carries no number',()=>{
  const built=site();
  assert.deepEqual(built.people[3],{noData:true,url:attendanceUrl(3,2025)});
  assert.deepEqual(built.people[4],{held:true});assert.deepEqual(built.people[5],{held:true});
  assert.deepEqual(site([{deputyId:3,year:2025,totals:null,days:[],issues:['no-data','year-mismatch']}]).people[3],{held:true});
  assert.deepEqual(attendanceCounts(built),{published:2,noData:1,held:2});
  assert.doesNotMatch(JSON.stringify(built),/"days"|justification/);
});
test('a missing, failed or foreign audit refuses the attendance, and so does a report changed after it',()=>{
  const {report,audit}=made(),refused=/Presença sem auditoria aprovada/;
  assert.throws(()=>buildSiteAttendance(report,null,2025),refused);
  assert.throws(()=>buildSiteAttendance(report,{...audit,status:'failed'},2025),refused);
  assert.throws(()=>buildSiteAttendance(report,{...audit,sample:{daysChecked:0}},2025),refused);
  assert.throws(()=>buildSiteAttendance(report,{status:'passed',contentSha256:made([clean(1,0)]).report.contentSha256},2025),refused);
  assert.throws(()=>buildSiteAttendance({...report,pages:report.pages.map(p=>p.deputyId===2?clean(2,0):p)},audit,2025),refused);
  assert.throws(()=>buildSiteAttendance(report,audit,2024),/outro ano/);
});
test('a clean page whose totals are not the six known rows refuses the whole report',()=>{
  const short=clean(1,3);short.totals=short.totals!.slice(0,5);
  const relabelled=clean(1,3);relabelled.totals![5]={...relabelled.totals![5],label:'Outro total'};
  for(const bad of [short,relabelled])assert.throws(()=>site([bad]),/fora do formato/);
});
test('only the deputies of the published scope travel, and one of the scope without a page gets nothing',()=>{
  assert.deepEqual(Object.keys(attendanceForScope(site(),[1,3,99]).people),['1','3']);
});
test('the ranking orders by days of unjustified absence, breaks ties by name and counts who stays out',()=>{
  const entries=site([...pages(),clean(6,9,7),clean(7,0)]).people;
  const people=([[1,'Ana'],[2,'Érica'],[3,'Caio'],[4,'Davi'],[5,'Eva'],[6,'Bruno'],[7,'Zeca'],[8,'Sem página']] as [number,string][]).map(([officialId,name])=>({officialId,name}));
  const {rows,noData,held}=attendanceRanking(people,entries);
  assert.deepEqual(rows.map(r=>[r.person.name,r.unjustified,r.justified,r.days,r.percent]),[['Bruno',9,7,100,'9,00%'],['Érica',9,1,40,'22,50%'],['Ana',3,2,100,'3,00%'],['Zeca',0,0,100,'0,00%']]);
  assert.deepEqual({noData,held},{noData:1,held:2});
  assert.deepEqual(attendanceRanking(people.slice(0,1),entries),{rows:[rows[2]],noData:0,held:0});
});
test('the exercise note names the edge of a partial year and stays empty for a full or unknown one',()=>{
  const year=[1,2,3,4,5,6,7,8,9,10,11,12],months=(outside:number[],over:Record<number,object>={})=>year.map(month=>({month,exercise:outside.includes(month)?'outside':'full' as string|null,records:0,exerciseReview:false,...over[month]}));
  assert.equal(exerciseNote(months([]),year),'');
  assert.equal(exerciseNote(months([12],{1:{exercise:'unknown'}}),year),'');assert.equal(exerciseNote(months([12],{2:{exercise:'conflict'}}),year),'');
  assert.equal(exerciseNote(months([12]),year),'em exercício até novembro');
  assert.equal(exerciseNote(months([1,2,3]),year),'em exercício desde abril');
  assert.equal(exerciseNote(months([1,2,11,12]),year),'em exercício de março a outubro');
  assert.equal(exerciseNote(months([1,2,3,4,5,7,8,9,10,11,12]),year),'em exercício só em junho');
  assert.equal(exerciseNote(months([5,6]),year),'em exercício em 10 de 12 meses');
  assert.equal(exerciseNote(months([11],{12:{exercise:'partial'}}),year),'em exercício em 11 de 12 meses');
  assert.equal(exerciseNote(months([12],{12:{records:2}}),year),'');
  assert.equal(exerciseNote(months([12],{12:{exerciseReview:true}}),year),'');
  assert.equal(exerciseNote(months([12],{3:{exercise:null}}),year),'');
  assert.equal(exerciseNote(months([]).slice(0,6),year),'');
  assert.equal(exerciseNote(null,year),'');assert.equal(exerciseNote(months(year),year),'');
  assert.equal(exerciseNote(months([6]),[1,2,3,4,5,6]),'em exercício até maio');
});
test('buildSite writes presenca.json for the scope and names its version in the index; a year without attendance has neither',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-attendance-')),db=await openDB(true);
  try{
    await fs.mkdir(path.join(dir,'portraits'));
    const person={id:1,name:'Pessoa 1',photo:null,sourceUrl:'https://x',profileFetchedAt:'2025-03-01T00:00:00Z'};
    const records=[{id:'r1',personId:1,year:2025,month:1,category:'TEST',supplier:'F',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents:100,documentCents:100,disallowedCents:0,source:{url:'https://dadosabertos.camara.leg.br/api/v2/x',sha256:'s',row:0,fetchedAt:'2025-03-01T00:00:00Z'}}] as unknown as Expense[];
    const body={metric:'test.metric',scope:{year:2025,months:[1],ids:[1],legislature:57},people:[person],records,collectedAt:'2025-03-01T00:00:00Z',publishedAt:'2025-03-01T00:00:00Z',pages:[],validation:{stablePasses:2,recordCount:1,totalCents:100,independentTotalCents:'100',duplicatePolicy:'x',limitations:[]}};
    const v={...body,id:snapshotId(body as never)} as never,id=(v as {id:string}).id,out=path.join(dir,'dist'),portraits=path.join(dir,'portraits'),file=(folder:string,name:string)=>fs.readFile(path.join(out,'data',folder,name),'utf8');
    await publishDomain(db,'despesas',v);await recordDomainAudit(db,id,'passed',{checkedAt:'2025-03-02T00:00:00Z',status:'passed'} as never);
    const attendance=site(),year={year:2025,publicationId:id,ceiling:null};
    const without=await buildSite(db,out,portraits,{},{defaultYear:2025,years:[year]});
    assert.equal(JSON.parse(await file(without.publicationId,'index.json')).attendance,undefined);
    await assert.rejects(file(without.publicationId,'presenca.json'));
    const summaryWithout=await file(without.publicationId,'summary.json');
    const {publicationId}=await buildSite(db,out,portraits,{},{defaultYear:2025,years:[{...year,attendance}]});
    assert.deepEqual(JSON.parse(await file(publicationId,'presenca.json')),{...attendance,people:{1:attendance.people[1]}});
    assert.equal(JSON.parse(await file(publicationId,'index.json')).attendance,attendance.reportSha256);
    assert.equal(await file(publicationId,'summary.json'),summaryWithout);
    await assert.rejects(buildSite(db,out,portraits,{},{defaultYear:2025,years:[{...year,attendance:{...attendance,year:2024}}]}),/Presença de 2024 no ano 2025/);
  }finally{await db.close();await fs.rm(dir,{recursive:true,force:true});}
});
