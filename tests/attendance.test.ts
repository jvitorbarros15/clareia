import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {hash} from '../src/model.ts';
import {ATTENDANCE_AGENT,attendanceEventsUrl,attendanceReport,attendanceUrl,deputiesInOffice,parseAttendance,politeFetch} from '../src/attendance.ts';
import type {AttendanceSource} from '../src/attendance.ts';
import {auditAttendance} from '../src/attendance-audit.ts';
import {findCpfs} from '../src/cpf-scan.ts';
import {sourceAllowed} from '../src/people-discovery.ts';

const html=fs.readFileSync(new URL('./fixtures/attendance/presenca-plenario-204351-2025.html',import.meta.url),'utf8');
const page=(text=html,id=204351)=>parseAttendance(new TextEncoder().encode(text),id,2025);
const tables=html.split('<table');

test('the real page gives the Câmara totals as written and a day table that matches them',()=>{
  const p=page(),days=(label:string)=>p.days.filter(d=>d.dayFrequency===label).length;
  assert.deepEqual(p.issues,[]);
  assert.deepEqual(p.totals!.map(t=>[t.count,t.percent]),[[127,'100,00%'],[2,'1,57%'],[121,'100,00%'],[114,'94,21%'],[7,'5,79%'],[0,'0,00%']]);
  assert.equal(p.totals![3].label,'Total de dias com presença nas sessões deliberativas');
  assert.equal(p.days.length,121);assert.equal(days('Presença')+days('Presença (~)'),114);assert.equal(days('Missão Autorizada'),7);
  assert.equal(p.days.filter(d=>d.justification==='Missão Autorizada').length,7);assert.equal(p.days.filter(d=>d.justification!==null).length,7);
  assert.equal(p.days.flatMap(d=>d.sessions).length,127);assert.equal(p.days.flatMap(d=>d.sessions).filter(s=>s.frequency==='Ausência').length,2);
  assert.deepEqual(p.days[0],{date:'2025-02-04',sessions:[{label:'EXTRAORDINÁRIA Nº 001 - 04/02/2025',frequency:'Presença'}],dayFrequency:'Presença',justification:null});
});
test('a page without the totals table is held',()=>{
  const p=page(tables.slice(0,2).join('<table'));
  assert.ok(p.issues.includes('totals-missing'));assert.equal(p.totals,null);
});
test('a changed header, total label, count or frequency wording is held',()=>{
  assert.ok(page(html.replace('<th>Frequência por Sessão</th>','<th>Frequência</th>')).issues.includes('headers-changed'));
  assert.ok(page(html.replace('Total de dias com presença nas sessões deliberativas','Dias com presença')).issues.includes('totals-changed'));
  assert.deepEqual(page(html.replace(/(>\s+)114(\s+<)/,'$1113$2')).issues,['days-mismatch']);
  assert.ok(page(html.replace('<span class="info-presenca-dia">Presença</span>','<span class="info-presenca-dia">Ausência</span>')).issues.includes('rows-changed'));
  assert.ok(page(html.replaceAll('Presença (~)','Presença parcial')).issues.includes('unknown-frequency'));
  assert.ok(page(html.replace('Ato da Mesa n. 191 de 2017','Ato da Mesa n. 1 de 2030')).issues.includes('footnote-changed'));
  assert.ok(parseAttendance(new TextEncoder().encode(html),204351,2024).issues.includes('year-mismatch'));
});
test('a page that changes between the two passes refuses the whole run',()=>{
  assert.throws(()=>attendanceReport(2025,[page()],[page(html.replaceAll('Missão Autorizada','Licença'))],[],'2026-12-02T00:00:00Z'),/mudaram entre os passes/);
  const r=attendanceReport(2025,[page()],[page()],[],'2026-12-02T00:00:00Z');
  assert.equal(r.schema,'clareia.attendance.v1');assert.equal(r.publicationEligible,false);assert.equal(r.status,'review-required');assert.deepEqual(r.metrics,{deputies:1,reconciled:1,held:0,unavailable:0,noData:0});
});
test('no CPF reaches the report, even one written in an official justification',()=>{
  const p=page(html.replaceAll('Missão Autorizada','Licença (CPF 529.982.247-25)')),r=attendanceReport(2025,[p],[p],[],'2026-12-02T00:00:00Z');
  assert.deepEqual(p.issues,[]);assert.equal(JSON.stringify(r).includes('529.982'),false);assert.equal(p.days.filter(d=>d.justification==='Licença (CPF [CPF omitido])').length,7);
  assert.equal(findCpfs(JSON.stringify(attendanceReport(2025,[page()],[page()],[],'2026-12-02T00:00:00Z')),new Set()),0);
});
test('only the presence page and the events list of one deputy are allowed',()=>{
  assert.ok(sourceAllowed(attendanceUrl(204351,2025)));assert.ok(sourceAllowed(attendanceEventsUrl(204351,2025,2,1)));assert.match(attendanceEventsUrl(204351,2025,2,1),/dataFim=2025-02-28/);
  for(const bad of [attendanceUrl(204351,2025)+'?x=1',attendanceUrl(204351,2025)+'/x','https://www.camara.leg.br/deputados/204351/biografia',attendanceEventsUrl(204351,2025,2,1)+'&x=1',attendanceEventsUrl(204351,2025,2,1).replace('itens=100','itens=1000')])assert.equal(sourceAllowed(bad),false,bad);
});
test('requests are a second apart and identify Clareia',async()=>{
  let clock=0;const waits:number[]=[],seen:RequestInit[]=[];
  const get=politeFetch(async(_url,init)=>{seen.push(init!);clock+=200;return new Response('');},async ms=>{waits.push(ms);clock+=ms;},()=>clock);
  await get(attendanceUrl(1,2025),{headers:{'User-Agent':'other',Accept:'application/json'}});await get(attendanceUrl(2,2025));await get(attendanceEventsUrl(1,2025,2,1),{headers:{Accept:'application/json'}});
  assert.deepEqual(waits,[800,800]);
  assert.deepEqual(seen.map(i=>i.headers),[{'User-Agent':ATTENDANCE_AGENT,Accept:'text/html'},{Accept:'text/html','User-Agent':ATTENDANCE_AGENT},{Accept:'application/json','User-Agent':ATTENDANCE_AGENT}]);
});
test('the deputies of a year are those in office in any month of it',()=>{
  const months=(year:number,exercise:string)=>[{year,exercise},{year,exercise:'outside'}];
  assert.deepEqual(deputiesInOffice({people:[{id:3,months:months(2025,'partial')},{id:1,months:months(2025,'full')},{id:2,months:months(2025,'outside')},{id:4,months:months(2024,'full')}]},2025),[1,3]);
});
test('the audit reads the captures again, compares the passes and checks presence against the API',async()=>{
  const bytes=new TextEncoder().encode(html),changed=new TextEncoder().encode(html.replaceAll('Missão Autorizada','Licença')),files=new Map<string,Uint8Array>();
  const source=(id:number,pass:number,content=bytes):AttendanceSource=>{const file=`${id}-${pass}`;files.set(file,content);return {url:attendanceUrl(id,2025),sha256:hash(content),file,bytes:content.length,fetchedAt:'2026-12-02T00:00:00Z',pass};};
  const pages=[page(html,1),page(html,2)],report=attendanceReport(2025,pages,pages,[1,2].flatMap(id=>[source(id,1),source(id,2)]),'2026-12-02T00:00:00Z'),read=async(s:AttendanceSource)=>files.get(s.file)!;
  const session=(id:number,day:string,organ='PLEN')=>({id,dataHoraInicio:day+'T13:55',descricaoTipo:'Sessão Deliberativa',orgaos:[{sigla:organ}]}),sample={deputyIds:[1,2],months:[2,3]};
  const api=(lists:Record<number,unknown[]>)=>async(id:number,month:number)=>month===2?lists[id]??[]:[];
  const both=await auditAttendance(report,read,api({1:[session(10,'2025-02-04'),session(11,'2025-02-05','CSAUDE')],2:[session(10,'2025-02-04')]}),sample);
  assert.deepEqual(both.failures,[]);assert.equal(both.status,'passed');assert.equal(both.sample.daysChecked,2);
  assert.deepEqual((await auditAttendance(report,read,api({}),sample)).failures,['api-sample-empty']);
  assert.deepEqual((await auditAttendance(report,read,api({1:[session(10,'2025-02-04')]}),sample)).failures,['api-presence-2-2025-02-04']);
  assert.deepEqual((await auditAttendance(report,read,async()=>{throw new Error('offline');},{deputyIds:[1],months:[2]})).failures,['api-unavailable-1-2','api-sample-empty']);
  const edit=(change:(r:typeof report)=>void)=>{const c=structuredClone(report);change(c);return auditAttendance(c,read,api({}),sample);};
  assert.ok((await edit(r=>{r.pages[0].totals![3].percent='99,00%';})).failures.includes('page-1'));
  assert.ok((await edit(r=>{r.pages[1].days[0].sessions[0].frequency='Ausência';})).failures.includes('page-2'));
  assert.ok((await edit(r=>{r.publicationEligible=true as false;})).failures.includes('publication-gate'));
  assert.ok((await edit(r=>{r.sources=r.sources.filter(s=>s.file!=='2-1');})).failures.includes('missing-source-2'));
  const drift=structuredClone(report);drift.sources=drift.sources.map(s=>s.file==='1-1'?source(1,1,changed):s);
  assert.ok((await auditAttendance(drift,read,api({}),sample)).failures.includes('passes-1'));
});
test('a page that says the year has no data is no-data, not held for layout changes',()=>{
  const noTables=html.replace(/<table[\s\S]*<\/table>/,'<p>Não há dados disponíveis para o ano de 2025.</p>');
  assert.deepEqual(page(noTables).issues,['no-data']);
  assert.deepEqual(page(noTables.replace('ano de 2025','ano de 2024')).issues.includes('no-data'),false);
});
