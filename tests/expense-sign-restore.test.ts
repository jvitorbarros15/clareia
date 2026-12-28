import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {zipSync,strToU8} from 'fflate';
import {hash} from '../src/model.ts';
import {PeopleCapture} from '../src/people-discovery.ts';
import {collectExpenseBatch,expenseBatchContentId} from '../src/expense-intermediate.ts';
import {auditExpenseBatch} from '../src/expense-intermediate-audit.ts';
import {compareExpenseBatches} from '../src/expense-changes.ts';
import {open} from '../src/vault.ts';
import type {ExpenseBatch} from '../src/expense-intermediate.ts';
import type {TemporalReport,MonthlyCoverage} from '../src/people-temporal.ts';

const scope={year:2026,months:[10,11],ids:[1],legislature:57};
const dimension={status:'single' as const,value:'SP',values:['SP'],rows:[0]};
const temporal={schema:'clareia.people-temporal.v1',ruleVersion:'camara.history-reported-change.v1',historySha256:hash('history'),scope:{legislature:57,start:'2026-01-01',end:'2026-12-28'},createdAt:'2026-12-28T12:00:00Z',status:'review-required',publicAttributionEnabled:false,people:[{id:1,collectionStatus:'stable',events:[],intervals:[],issues:[],months:[10,11].map<MonthlyCoverage>(month=>({year:2026,month,start:`2026-${month}-01T00:00:00`,end:`2026-${month+1}-01T00:00:00`,exercise:'full',party:{...dimension,value:'A',values:['A']},uf:dimension,partialScope:false,financialCollection:'not-collected'}))}]} as unknown as TemporalReport;
const contract={paths:{'/deputados/{id}/despesas':{get:{parameters:['ano','mes','idLegislatura','itens','pagina','ordem','ordenarPor'].map(name=>({name,in:'query'}))}}}};
type Row={doc?:string;category?:string;face?:number;glosa?:number|null;net?:number;parcel?:number;month?:number;number?:string};
const full=(r:Row)=>({doc:'10',category:'COMBUSTÍVEIS',face:100,glosa:0 as number|null,net:-100,parcel:0,month:10,number:'N1',...r});
const apiRow=(row:Row)=>{const r=full(row);return {ano:2026,mes:r.month,codDocumento:r.doc,codLote:1,codTipoDocumento:1,parcela:r.parcel,numDocumento:r.number,numRessarcimento:'',tipoDespesa:r.category,tipoDocumento:'Recibos/Outros',nomeFornecedor:'Empresa',cnpjCpfFornecedor:'11222333000181',dataDocumento:'2026-10-02T00:00:00',urlDocumento:null,valorDocumento:r.face,valorGlosa:r.glosa,valorLiquido:r.net};};
const columns='ideCadastro;numAno;numMes;codLegislatura;txtDescricao;vlrLiquido;vlrDocumento;vlrGlosa;ideDocumento;txtFornecedor;txtCNPJCPF;urlDocumento;txtNumero;datEmissao;numLote;numParcela';
const line=(row:Row)=>{const r=full(row);return `1;2026;${r.month};57;${r.category};${r.net};${r.face};${r.glosa??''};${r.doc};Empresa;11222333000181;;${r.number};2026-10-02T00:00:00;1;${r.parcel}`;};

async function run(t:test.TestContext,annualRows:Row[],apiRows:Row[]=annualRows,restoreSign=true,selected=scope){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-sign-')),key=randomBytes(32);t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const csv=zipSync({'Ano-2026.csv':strToU8(columns+'\n'+annualRows.map(line).join('\n')+'\n')},{mtime:'2026-01-01'});
  const capture=(pass:number)=>new PeopleCapture(path.join(dir,'pass-'+pass),key,async url=>{
    const u=new URL(url);
    if(u.pathname.endsWith('.zip'))return new Response(Buffer.from(csv));
    return new Response(JSON.stringify(u.pathname.endsWith('api-docs')?contract:{dados:apiRows.filter(r=>full(r).month===Number(u.searchParams.get('mes'))).map(apiRow),links:[{rel:'self',href:url}]}));
  },async()=>{});
  const report=await collectExpenseBatch(selected,temporal,hash('proposal'),capture(1),capture(2),{wait:async()=>{},restoreSign});
  const read=async(s:{pass:number;file:string})=>open(await fs.readFile(path.join(dir,'pass-'+s.pass,s.file)),key);
  const audit=async(r:ExpenseBatch=report)=>(await auditExpenseBatch(r,temporal,selected,hash('proposal'),read)).failures;
  assert.deepEqual(await audit(),[]);
  return {report,audit,cell:report.cells[0]};
}
const tampered=(report:ExpenseBatch,change:(r:ExpenseBatch)=>void)=>{const copy=structuredClone(report);change(copy);copy.contentSha256=expenseBatchContentId(copy);return copy;};

test('restore publishes the positive net, with and without glosa, and counts it',async t=>{
  const r=await run(t,[{},{doc:'11',number:'N2',face:80,glosa:30,net:-50},{doc:'12',number:'N3',face:20,net:20}]);
  assert.equal(r.report.signRule,'camara.ceap.source-sign.v1');assert.equal(r.cell.status,'complete');assert.equal(r.cell.totalCents,17000);
  assert.deepEqual(r.cell.records.map(x=>x.cents).sort((a,b)=>a-b),[2000,5000,10000]);assert.ok(r.cell.records.every(x=>x.origin==='both'));
  assert.equal(r.cell.diagnostics?.sourceSignRestored,2);
  assert.equal(r.report.cells[1].status,'no-expenses-confirmed');assert.equal(r.report.cells[1].diagnostics?.sourceSignRestored,undefined);
});
test('without the option nothing changes: the month stays held and the report has no new field',async t=>{
  const r=await run(t,[{}],[{}],false);
  assert.equal(r.cell.status,'held-review');assert.equal('signRule' in r.report,false);assert.equal('sourceSignRestored' in (r.cell.diagnostics??{}),false);
});
test('a restored short row of a split and a restored installment follow the existing rules',async t=>{
  const split=await run(t,[{face:100,net:-40},{face:100,net:-60,month:11}]);
  assert.equal(split.report.totalCents,10000);assert.equal(split.cell.records[0].financialBasis,'balanced-document-split');
  const installment=await run(t,[{face:100,net:-40,parcel:1}]);
  assert.equal(installment.cell.totalCents,4000);assert.equal(installment.cell.records[0].financialBasis,'reported-installment');
});
test('an over-budget restored document and a net above document minus glosa stay held',async t=>{
  const over=await run(t,[{face:100,net:-100},{face:100,net:-100,month:11}]);
  assert.deepEqual(over.report.cells.map(c=>c.status),['held-review','held-review']);assert.deepEqual(over.cell.reasons,['installment-document-review']);
  const above=await run(t,[{face:100,glosa:10,net:-95}]);
  assert.equal(above.cell.status,'held-review');assert.equal(above.cell.totalCents,null);assert.deepEqual(above.cell.records,[]);
});
test('a refund with a negative document is never touched',async t=>{
  const r=await run(t,[{},{doc:'11',number:'N2',face:-30,net:-30}]);
  assert.equal(r.cell.totalCents,7000);assert.equal(r.cell.diagnostics?.sourceSignRestored,1);
});
for(const category of ['PASSAGEM AÉREA - SIGEPA','PASSAGEM AÉREA - RPA','COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA','LOCAÇÃO OU FRETAMENTO DE AERONAVES'])
  test(`the shape in ${category} holds the month`,async t=>{
    const r=await run(t,[{},{doc:'11',number:'N2',category}]);
    assert.equal(r.cell.status,'held-review');assert.deepEqual(r.cell.reasons,['source-sign-excluded-category']);assert.deepEqual(r.cell.records,[]);
  });
test('a repaid ticket is restored like any other expense, with and without glosa',async t=>{
  const r=await run(t,[{},{doc:'11',number:'N2',category:'PASSAGEM AÉREA - REEMBOLSO'},{doc:'12',number:'N3',category:'PASSAGEM AÉREA - REEMBOLSO',glosa:10,net:-90}]);
  assert.equal(r.cell.status,'complete');assert.equal(r.cell.totalCents,29000);assert.equal(r.cell.diagnostics?.sourceSignRestored,3);assert.deepEqual(await r.audit(),[]);
});
test('a negative net with a document and no glosa holds the month',async t=>{
  const r=await run(t,[{glosa:null}]);
  assert.equal(r.cell.status,'held-review');assert.deepEqual(r.cell.reasons,['source-sign-missing-glosa']);
});
test('rows that differ only in the sign are never merged into one published pair',async t=>{
  const r=await run(t,[{},{net:100}]);
  assert.equal(r.cell.status,'held-review');assert.deepEqual(r.cell.reasons,['source-sign-collision']);
});
test('a restored row found in one source only holds the month',async t=>{
  const annualOnly=await run(t,[{},{doc:'0',number:'T',category:'TELEFONIA'}],[{}]);
  assert.equal(annualOnly.cell.status,'held-review');assert.deepEqual(annualOnly.cell.reasons,['source-sign-unconfirmed']);
  const apiOnly=await run(t,[{}],[{},{doc:'11',number:'N2'}]);
  assert.equal(apiOnly.cell.status,'held-review');
});
test('one restored source next to a correct one is counted once',async t=>{
  const r=await run(t,[{net:100}],[{}]);
  assert.equal(r.cell.totalCents,10000);assert.equal(r.cell.diagnostics?.sourceSignRestored,1);
});
test('the audit rejects a tampered restored batch',async t=>{
  const r=await run(t,[{},{doc:'11',number:'N2',face:-30,net:-30}]);
  const codes=async(change:(x:ExpenseBatch)=>void)=>(await r.audit(tampered(r.report,change))).map(f=>f.code);
  const records=(x:ExpenseBatch)=>x.cells[0].records;
  assert.ok((await codes(x=>{const row=records(x).find(y=>y.cents>0)!;row.cents=-row.cents;x.cells[0].totalCents=-13000;x.totalCents=-13000;})).includes('financial-records-coverage-or-union'));
  assert.ok((await codes(x=>{delete x.cells[0].diagnostics!.sourceSignRestored;})).includes('financial-records-coverage-or-union'));
  assert.ok((await codes(x=>{const row=records(x).find(y=>y.cents<0)!;row.cents=-row.cents;x.cells[0].totalCents=13000;x.totalCents=13000;})).includes('financial-records-coverage-or-union'));
  assert.ok((await codes(x=>{delete x.signRule;})).includes('financial-records-coverage-or-union'));
  assert.ok((await codes(x=>{(x as {signRule:string}).signRule='other';})).includes('sign-rule-scope'));
});
test('the audit refuses the sign rule outside October to December 2026',async t=>{
  const r=await run(t,[{month:11,net:100}],[{month:11,net:100}],false,{...scope,months:[11]});
  assert.ok(!(await r.audit()).length);
  const wide=await run(t,[{net:100}],[{net:100}],false,{...scope,ids:[1],months:[10,11]});
  assert.deepEqual(await wide.audit(),[]);
  const year=structuredClone(temporal);year.scope.start='2026-01-01';for(const m of year.people[0].months)if(m.month===10)m.month=9;else m.month=10;
  const september=tampered(r.report,x=>{x.signRule='camara.ceap.source-sign.v1';x.scope={...x.scope,months:[9]};});
  const codes=await auditExpenseBatch(september,year,september.scope,hash('proposal'),async()=>new Uint8Array()).then(a=>a.failures.map(f=>f.code),(e:Error)=>[e.message]);
  assert.ok(codes.includes('Regra de sinal fora de outubro a dezembro de 2026'),codes.join());
});
test('the comparison reports a change of sign rule',async t=>{
  const on=await run(t,[{net:100}]),off=await run(t,[{net:100}],[{net:100}],false);
  assert.ok(compareExpenseBatches(off.report,on.report).reasons.includes('rules-changed'));
});
test('the collector refuses the option for another year or month',async()=>{
  for(const bad of [{...scope,year:2025},{...scope,months:[9,10]}])
    await assert.rejects(collectExpenseBatch(bad,temporal,hash('p'),null as never,null as never,{restoreSign:true}),/sinal/);
});
test('the CLI refuses --restore-sign without --lot, for another year or for another month',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-sign-cli-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const script=fileURLToPath(new URL('../scripts/collect-expense-intermediate.ts',import.meta.url)),tsx=import.meta.resolve('tsx'),base=['--selection-run','s','--run','r','--restore-sign'];
  for(const args of [base,[...base,'--lot','0','--year','2025','--months','10,11'],[...base,'--lot','0','--year','2026','--months','9,10'],[...base,'--lot','0','--months','10,11']])
    await assert.rejects(promisify(execFile)(process.execPath,['--import',tsx,script,...args],{cwd:dir}),/só vale com --lot/);
});
