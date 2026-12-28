import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {canonical,hash,snapshotId} from '../src/model.ts';
import type {Expense} from '../src/model.ts';
import {auditExpenseVersion,buildExpenseVersion,mergeExpenseVersions} from '../src/expense-publication.ts';
import type {ExpenseLotRun} from '../src/expense-publication.ts';
import {parseFullSiteConfig,siteCoverageOf,coverageOf} from '../src/full-site-config.ts';
import {publishDomain} from '../src/publications.ts';
import {openDB} from '../src/store.ts';

const RULE='camara.ceap.source-sign.v1';
const historyOf=(ids:number[],tag:string)=>({tag,scope:{legislature:57},legislature:{id:57,start:'2023-02-01',end:'2027-01-31'},people:ids.map(id=>({id,profile:{name:'Pessoa '+id,photo:null,source:{fetchedAt:'2026-11-07T00:00:00Z'}}}))}) as any;
type Exercise=(id:number,month:number)=>string;
const temporalOf=(history:any,exercise:Exercise,months=[9,10,11],sworn:Record<number,string>={})=>({historySha256:hash(canonical(history)),scope:{legislature:57,start:'2026-01-01',end:'2026-12-28'},people:history.people.map(({id}:{id:number})=>({id,events:sworn[id]?[{time:'2023-02-01T00:00:00',original:{situacao:null}},{time:sworn[id]+'T18:00:00',original:{situacao:'Exercício'}}]:[],months:months.map(month=>({year:2026,month,exercise:exercise(id,month),uf:{status:'single',value:'SP'},party:{status:'single',value:'X'}}))}))}) as any;
const record=(personId:number,month:number,cents:number,set='base'):Expense=>({id:`${set}-${personId}-${month}`,personId,year:2026,month,category:'C',supplier:'S',supplierKey:'k',supplierVerified:false,documentId:'1',documentNumber:'1',date:null,receipt:null,cents,documentCents:cents,disallowedCents:0,source:{url:'https://www.camara.leg.br/cotas/Ano-2026.csv.zip',sha256:set,row:personId*100+month,fetchedAt:'2026-11-09T00:00:00Z'}});
type Cells=(id:number,month:number)=>{cents?:number;held?:string;restored?:number};
function lotsOf(set:string,ids:number[],months:number[],history:any,temporal:any,cells:Cells,rule?:string):ExpenseLotRun[]{
  const proposal={schema:'clareia.expense-lot.v1',year:2026,months,lot:0,lotSize:50,lots:1,universeSize:ids.length,universeSha256:hash(canonical(ids)),people:ids.map(id=>({id})),temporalSha256:hash(canonical(temporal)),crosscheckSha256:'c'};
  const proposalSha256=hash(canonical(proposal)),input={schema:'clareia.expense-lot-input.v1',selectionRun:'s',proposal,temporal,originAudit:{}};
  const list=ids.flatMap(personId=>months.map(month=>{
    const c=cells(personId,month),records=c.cents?[record(personId,month,c.cents,set)]:[];
    return {personId,year:2026,month,status:c.held?'held-review':c.cents?'complete':'no-expenses-confirmed',reasons:c.held?[c.held]:[],records,totalCents:c.held?null:c.cents??0,diagnostics:!c.held&&c.cents&&rule?{annualOnly:{},apiOnly:{},sourceSignRestored:c.restored??0}:null};
  }));
  const report={peopleVersion:hash(canonical(temporal)),scope:{year:2026,months,ids,legislature:57},proposalSha256,createdAt:set==='base'?'2026-11-18T00:00:00Z':'2026-12-28T00:00:00Z',contentSha256:set,cells:list,...rule?{signRule:rule}:{}} as any;
  const reportSha256=hash(canonical(report));
  return [{runId:set,manifest:{runId:set,status:'review-required',reportSha256,proposalSha256,inputSha256:hash(canonical(input))},input:input as any,report,audit:{status:'passed',reportSha256,proposalSha256,checkedAt:'2026-12-28T10:00:00Z',competences:list.length,scope:report.scope,peopleVersion:report.peopleVersion}}];
}
const full:Exercise=()=>'full';
type Setup={ids?:number[];baseIds?:number[];updateIds?:number[];exercise?:Exercise;base?:Cells;update?:Cells;rule?:string;months?:number[];updateLotMonths?:number[];sworn?:Record<number,string>};
function setup({ids=[1,2],baseIds=ids,updateIds=ids,exercise=full,base=(id,month)=>({cents:id*1000+month}),update=(id,month)=>({cents:id*10000+month,restored:1}),rule=RULE,months=[10,11],updateLotMonths=months,sworn={}}:Setup={}){
  const oldHistory=historyOf(ids,'old'),history=historyOf(ids,'new');
  return {base:{lots:lotsOf('base',baseIds,[9,10],oldHistory,temporalOf(oldHistory,full),base),history:oldHistory},update:{lots:lotsOf('update',updateIds,updateLotMonths,history,temporalOf(history,exercise,undefined,sworn),update,rule),history,months}};
}
const NOW='2026-12-28T12:00:00Z';
const merge=(s:ReturnType<typeof setup>)=>mergeExpenseVersions(s.base,s.update,NOW);

test('without an update the publication id is the one published before this change',()=>{
  const s=setup(),v=buildExpenseVersion(s.base.lots,s.base.history,NOW);
  assert.equal(v.id,'67f36d028e1a8bb9cf2bd43fc3b8e84bc3b53ac8098e594b63cd2cbac2b5aeaa');assert.equal('sourceSignRestore' in v.validation,false);
});
test('the update replaces October, adds November and keeps September',async()=>{
  const s=setup(),v=merge(s);
  assert.deepEqual(v.scope.months,[9,10,11]);assert.deepEqual(v.scope.ids,[1,2]);
  assert.deepEqual(v.records.map(r=>r.id).sort(),['base-1-9','base-2-9','update-1-10','update-1-11','update-2-10','update-2-11']);
  const total=1009+2009+10010+10011+20010+20011;
  assert.equal(v.validation.totalCents,total);assert.equal(v.validation.independentTotalCents,String(total));assert.equal(v.validation.recordCount,6);
  assert.deepEqual(v.validation.sourceSignRestore,{rule:RULE,months:[10,11],count:4});
  assert.equal(v.collectedAt,'2026-12-28T00:00:00Z');assert.equal(v.id,snapshotId(v));assert.equal(v.validation.lots!.length,2);
  const db=await openDB(true);
  try{
    await publishDomain(db,'despesas',v);
    const update={lots:s.update.lots,months:s.update.months};
    assert.deepEqual((await auditExpenseVersion(db,v,s.base.lots,update)).failures,[]);
    const wrong={...v,validation:{...v.validation,sourceSignRestore:{...v.validation.sourceSignRestore!,count:3}}};
    assert.deepEqual((await auditExpenseVersion(db,wrong,s.base.lots,update)).failures,['source-sign-count']);
    assert.ok((await auditExpenseVersion(db,v,s.base.lots)).failures.includes('audited-total'));
    const failuresOf=async(change:(x:typeof v)=>void,from=s)=>{const x=structuredClone(merge(from));change(x);const {id:_id,...body}=x,changed={...body,id:snapshotId(body)};await publishDomain(db,'despesas',changed);return (await auditExpenseVersion(db,changed,from.base.lots,{lots:from.update.lots,months:from.update.months})).failures;};
    const held=setup({update:(id,month)=>id===2&&month===11?{held:'x'}:{cents:id*10000+month,restored:1}});
    assert.deepEqual(await failuresOf(()=>{},held),[]);
    assert.deepEqual(await failuresOf(x=>{x.validation.heldCompetences=[];x.validation.heldMonths={};},held),['held-competences']);
    const quiet=setup({base:(id,month)=>id===2?{}:{cents:month},update:(id,month)=>id===2?{}:{cents:month,restored:1}});
    assert.deepEqual(await failuresOf(x=>{x.scope.ids=[1];x.people=x.people.filter(p=>p.id===1);},quiet),['scope']);
    assert.deepEqual(await failuresOf(x=>{x.records[0].cents+=100;x.records[1].cents-=100;}),['competence-total']);
  }finally{await db.close();}
});
test('a held month of the update stays held and the old value is not reused',()=>{
  const v=merge(setup({update:(id,month)=>id===1&&month===10?{held:'source-sign-collision'}:{cents:5,restored:1}}));
  assert.equal(v.records.some(r=>r.personId===1&&r.month===10),false);
  assert.deepEqual(v.validation.heldCompetences,[{personId:1,month:10,reasons:['source-sign-collision']}]);assert.deepEqual(v.validation.heldMonths,{1:1});
});
test('a person with published records in a replaced month and missing from the update is refused',()=>{
  assert.throws(()=>merge(setup({updateIds:[1]})),/ficaria sem a competência/);
});
test('a person missing from one set is outside the mandate or shown as not covered, never a silent zero',()=>{
  const nothing:Cells=id=>id===2?{}:{cents:100};
  const gone=merge(setup({updateIds:[1],base:nothing,exercise:(id)=>id===2?'outside':'full'}));
  assert.deepEqual(gone.validation.heldCompetences,[]);
  const unsure=merge(setup({updateIds:[1],base:nothing,exercise:(id,month)=>id===2&&month===11?'unknown':'outside'}));
  assert.deepEqual(unsure.validation.heldCompetences,[{personId:2,month:11,reasons:['month-not-collected']}]);
  const held=merge(setup({updateIds:[1],base:(id,month)=>id===2&&month===10?{held:'x'}:nothing(id,month),exercise:(id)=>id===2?'outside':'full'}));
  assert.deepEqual(held.validation.heldCompetences,[{personId:2,month:10,reasons:['x']}]);
  const entered=merge(setup({baseIds:[1],exercise:(id,month)=>id===2&&month===9?'outside':'full'}));
  assert.deepEqual(entered.validation.heldCompetences,[]);assert.deepEqual(entered.scope.ids,[1,2]);
  const late=merge(setup({baseIds:[1]}));
  assert.deepEqual(late.validation.heldCompetences,[{personId:2,month:9,reasons:['month-not-collected']}]);
});
test('a newcomer with no spending and no exercise in the published months stays out until the month of the mandate',()=>{
  const nothing:Cells=id=>id===2?{}:{cents:100},unknown:Exercise=id=>id===2?'unknown':'full',sworn={2:'2026-12-10'};
  const v=merge(setup({baseIds:[1],update:nothing,exercise:unknown,sworn}));
  assert.deepEqual(v.scope.ids,[1]);assert.deepEqual(v.people.map(p=>p.id),[1]);assert.deepEqual(v.validation.heldCompetences,[]);
  const spent=merge(setup({baseIds:[1],exercise:unknown,sworn}));
  assert.deepEqual(spent.scope.ids,[1,2]);assert.deepEqual(spent.validation.heldCompetences,[]);
  // Once the month of the mandate is published, the months before it are not under review.
  const sameMonth=merge(setup({baseIds:[1],update:nothing,exercise:(id,month)=>id===2&&month<11?'unknown':'full',sworn:{2:'2026-11-10'}}));
  assert.deepEqual(sameMonth.scope.ids,[1,2]);assert.deepEqual(sameMonth.validation.heldCompetences,[]);
  // In office with an exercise nobody could confirm, or with no event that names a state: the person stays, under review.
  for(const events of [{2:'2026-11-10'},{}] as Record<number,string>[])assert.deepEqual(merge(setup({baseIds:[1],update:nothing,exercise:unknown,sworn:events})).scope.ids,[1,2]);
  assert.deepEqual(merge(setup({baseIds:[1],update:nothing,exercise:unknown})).validation.heldCompetences,[{personId:2,month:9,reasons:['month-not-collected']}]);
  assert.deepEqual(merge(setup({baseIds:[1],update:nothing,exercise:(id,month)=>id===2&&month===11?'conflict':unknown(id,month),sworn})).scope.ids,[1,2]);
  assert.deepEqual(merge(setup({baseIds:[1],update:(id,month)=>id===2&&month===11?{held:'x'}:nothing(id,month),exercise:unknown,sworn})).scope.ids,[1,2]);
});
test('missing months, gaps and mixed sign rules are refused',()=>{
  assert.throws(()=>merge(setup({updateLotMonths:[11]})),/meses configurados/);
  const gap=setup({months:[7],updateLotMonths:[7]});
  gap.update.lots=lotsOf('update',[1,2],[7],gap.update.history,temporalOf(gap.update.history,full,[7,9,10,11]),()=>({cents:1}),RULE);
  assert.throws(()=>merge(gap),/contíguos/);
  const s=setup(),temporal=s.update.lots[0].input.temporal;temporal.people[0].months=temporal.people[0].months.filter(m=>m.month!==9);
  const t=setup();t.update.lots=lotsOf('update',[1,2],[10,11],t.update.history,temporal,()=>({cents:1}),RULE);
  assert.throws(()=>merge(t),/Competência temporal/);
  const other=setup(),second=lotsOf('update',[1,2],[10,11],other.update.history,temporalOf(other.update.history,full),()=>({cents:1}));
  assert.throws(()=>buildExpenseVersion([...other.update.lots,...second],other.update.history,NOW),/regras de sinal/);
});
test('config accepts expenseUpdates and the year takes its people coverage from the update',()=>{
  const base={historyRun:'h',legacyRun:'l',expenseYears:{'2025':['a'],'2026':['b']},defaultYear:2026,billsRuns:['b1'],votesRuns:['v1']};
  const update={months:[10,11],lots:['u1','u2'],historyRun:'h2',legacyRun:'l2'};
  const config=parseFullSiteConfig({...base,expenseUpdates:{'2026':update}});
  assert.deepEqual(config.expenseUpdates,{2026:update});
  assert.deepEqual(siteCoverageOf(config,2026),{historyRun:'h2',legacyRun:'l2'});assert.deepEqual(coverageOf(config,2026),{historyRun:'h',legacyRun:'l'});
  assert.deepEqual(siteCoverageOf(config,2025),{historyRun:'h',legacyRun:'l'});
  assert.equal('expenseUpdates' in parseFullSiteConfig(base),false);
  for(const bad of [{'2024':update},{'2026':{...update,months:[]}},{'2026':{...update,months:[11,10]}},{'2026':{...update,months:[10,12]}},{'2026':{...update,months:[13]}},{'2026':{...update,lots:[]}},{'2026':{...update,lots:['b']}},{'2026':{...update,historyRun:'../x'}},{'2026':{months:[10],lots:['u']}},[update]])
    assert.throws(()=>parseFullSiteConfig({...base,expenseUpdates:bad}),/expenseUpdates/);
});
test('the methodology says how many records were restored, and nothing when there are none',async()=>{
  const context={window:{} as any};vm.runInNewContext(await fs.readFile('real/pages.js','utf8'),context);
  const note=context.window.ClareiaPages.pages.metodologia.sinalInvertido;
  assert.equal(note(undefined),'');
  const html=note({rule:RULE,months:[10,11],count:1234});
  assert.match(html,/outubro e novembro/);assert.match(html,/sinal invertido/);assert.match(html,/1\.234 registros/);assert.doesNotMatch(html,/—/);
});
