import assert from 'node:assert/strict';
import test from 'node:test';
import {zipSync} from 'fflate';
import {scanCpfs} from '../src/cpf-scan.ts';
import {buildPatrimonyPublication,capturePatrimonyAudit,chamberIdentities,chamberSource,deriveDeclarations,patrimonyReview,sourceDigest,tseNationalCsv,tseSource} from '../src/patrimony.ts';
import type {PatrimonyReport,PatrimonyReviewItem} from '../src/patrimony.ts';

const csv=(headers:string[],rows:string[][])=>Buffer.from([headers,...rows].map(row=>row.join(';')).join('\n'));
const syntheticCpf=(base:string)=>{
  const append=(value:string)=>{
    const check=[...value].reduce((sum,c,i)=>sum+Number(c)*(value.length+1-i),0)*10%11;
    return value+String(check===10?0:check);
  };
  return append(append(base));
};
const cpf=syntheticCpf('123498761'),otherCpf=syntheticCpf('987654981');
const chamber=csv(['uri','nomeCivil','dataNascimento','cpf'],[
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/11','Álvaro Exemplo','1970-02-05',cpf],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/12','Ana Exemplo','1980-04-07',''],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/13','Bia Exemplo','1981-01-03',otherCpf],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/14','Rui Exemplo','1982-07-09',''],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/15','Leo Exemplo','1986-01-03',''],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/16','Leo Exemplo','1986-01-03',''],
  ['https://dadosabertos.camara.leg.br/api/v2/deputados/17','Nina Exemplo','1987-05-15',''],
]);
const candidates=csv(['ANO_ELEICAO','CD_ELEICAO','SG_UF','SQ_CANDIDATO','CD_CARGO','NR_TURNO','NM_CANDIDATO','DT_NASCIMENTO','NR_CPF_CANDIDATO'],[
  ['2022','9','SP','21','6','1','Alvaro Nome Alterado','05/02/1970',cpf],
  ['2022','9','SP','22','6','1','Ana Exemplo','07/04/1980','#NULO#'],
  ['2022','9','SP','23','6','1','Bia Exemplo','03/01/1981',syntheticCpf('123987123')],
  ['2022','9','SP','24','6','1','Rui Exemplo','09/07/1982',''],
  ['2022','9','SP','25','6','1','Leo Exemplo','03/01/1986',''],
  ['2022','9','SP','27','6','1','Nina Exemplo','15/05/1987',''],
  ['2022','9','SP','28','6','1','Nina Exemplo','15/05/1987',''],
]);
const assets=csv(['ANO_ELEICAO','CD_ELEICAO','SG_UF','SQ_CANDIDATO','NR_ORDEM_BEM_CANDIDATO','VR_BEM_CANDIDATO','DS_BEM_CANDIDATO'],[
  ['2022','9','SP','21','1','100000,01','campo que nunca sai do CSV'],
  ['2022','9','SP','21','2','19,9',''],
  ['2022','9','RJ','21','3','999999,00',''],
  ['2022','9','SP','22','1','0,00',''],
  ['2022','9','SP','24','1','30,00',''],
  ['2022','9','SP','24','1','30,00',''],
  ['2022','9','SP','25','1','333,00',''],
]);

test('links by exact CPF or unique name and birth date and never counts a duplicate or conflicting declaration',()=>{
  // 13 (conflicting CPF) and 17 (two candidates with the same name and birth date) are ambiguous: one held row each, no total.
  assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),candidates,assets),[
    {deputyId:11,method:'cpf',status:'declarado',items:2,totalCents:10001991},
    {deputyId:12,method:'nome-data',status:'declarado',items:1,totalCents:0},
    {deputyId:13,method:'nome-data',status:'retido'},
    {deputyId:14,method:'nome-data',status:'retido'},
    {deputyId:17,method:'nome-data',status:'retido'},
  ]);
});

test('separates a candidate without asset rows from zero and validates the national archive',()=>{
  const withoutZero=Buffer.from(assets.toString().split('\n').filter(row=>!row.includes(';22;')).join('\n'));
  const payload=tseNationalCsv(zipSync({'bem_candidato_2022_BRASIL.csv':withoutZero,'bem_candidato_2022_SP.csv':assets}),'bem_candidato',2022);
  assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),candidates,payload)[1],{deputyId:12,method:'nome-data',status:'sem-bens-publicados'});
  assert.throws(()=>tseNationalCsv(zipSync({'bem_candidato_2022_SP.csv':assets}),'bem_candidato',2022),/nacional/);
  assert.throws(()=>deriveDeclarations(2022,chamberIdentities(chamber),Buffer.from('WRONG'),assets),/CSV de patrimônio/);
});

test('reads the legacy sequence column for the 2006 and 2010 elections',()=>{
  for(const year of [2006,2010] as const){
    const atYear=(data:Uint8Array)=>Buffer.from(Buffer.from(data).toString().replace(/^2022;/gm,`${year};`));
    const legacyAssets=Buffer.from(atYear(assets).toString().replace('NR_ORDEM_BEM_CANDIDATO','NR_ORDEM_CANDIDATO'));
    const history=deriveDeclarations(year,chamberIdentities(chamber),atYear(candidates),legacyAssets);
    assert.deepEqual(history[0],{deputyId:11,method:'cpf',status:'declarado',items:2,totalCents:10001991});
    assert.deepEqual(history[3],{deputyId:14,method:'nome-data',status:'retido'});
  }
});

test('publishes only an audited capture and only totals and coverage for deputies in the site',()=>{
  const report:PatrimonyReport={schema:'clareia.patrimonio.v1',chamber:sourceDigest(chamberSource,chamber),elections:[
    {year:2022,candidates:sourceDigest(tseSource(2022,'consulta_cand'),candidates),assets:sourceDigest(tseSource(2022,'bem_candidato'),assets),declarations:deriveDeclarations(2022,chamberIdentities(chamber),candidates,assets)},
  ]};
  const first='2026-11-28T00:00:00.000Z',second='2026-11-28T00:01:00.000Z';
  const audit=capturePatrimonyAudit(report,report,first,second);
  const published=buildPatrimonyPublication(report,audit,[11,12]);
  assert.deepEqual(published.elections,[{year:2022,source:'https://dadosabertos.tse.jus.br/dataset/candidatos-2022',matched:2,declared:2,deputies:2}]);
  assert.deepEqual(published.deputies,{11:[{year:2022,status:'declarado',totalCents:10001991,items:2}],12:[{year:2022,status:'declarado',totalCents:0,items:1}]});
  assert.ok(!JSON.stringify(published).includes(cpf));
  const changed=structuredClone(report);changed.elections[0].declarations.pop();
  assert.throws(()=>buildPatrimonyPublication(changed,audit,[11]),/auditoria/);
  assert.throws(()=>buildPatrimonyPublication(report,capturePatrimonyAudit(report,changed,first,second),[11]),/auditoria/);
});

const withRow=(data:Uint8Array,row:string[])=>Buffer.from(`${Buffer.from(data).toString()}\n${row.join(';')}`);

test('holds a declaration with an amount outside the source format',()=>{
  for(const value of ['1.000,00','10,001','R$ 10','-5,00','']){
    const review:PatrimonyReviewItem[]=[];
    const rejected=Buffer.from(assets.toString().replace(';22;1;0,00;',`;22;1;${value};`));
    assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),candidates,rejected,review)[1],{deputyId:12,method:'nome-data',status:'retido'});
    assert.ok(review.some(item=>item.deputyId===12&&item.reason==='bens-fora-do-formato'));
  }
});

test('holds a deputy linked to two candidacies in the same year',()=>{
  const review:PatrimonyReviewItem[]=[];
  const twice=withRow(candidates,['2022','9','RJ','29','6','1','Alvaro Exemplo','05/02/1970','']);
  assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),twice,assets,review).filter(d=>d.deputyId===11).map(d=>d.status),['retido']);
  assert.deepEqual(review.filter(item=>item.deputyId===11),Array(2).fill({deputyId:11,year:2022,reason:'mais-de-uma-candidatura'}));
});

test('holds a CPF link when another candidate has the same name and birth date',()=>{
  const review:PatrimonyReviewItem[]=[];
  const twin=withRow(candidates,['2022','9','RJ','30','6','1','Alvaro Nome Alterado','05/02/1970','']);
  assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),twin,assets,review).filter(d=>d.deputyId===11),[{deputyId:11,method:'cpf',status:'retido'}]);
  assert.deepEqual(review.filter(item=>item.deputyId===11),[{deputyId:11,year:2022,reason:'nome-data-repetido'}]);
});

test('refuses to publish when too few deputies link to the latest finished election',()=>{
  const election=(year:2022|2026,ids:number[],held:number[]=[])=>({year,candidates:sourceDigest(tseSource(year,'consulta_cand'),candidates),assets:sourceDigest(tseSource(year,'bem_candidato'),assets),declarations:[...ids.map(deputyId=>({deputyId,method:'cpf' as const,status:'sem-bens-publicados' as const})),...held.map(deputyId=>({deputyId,method:'cpf' as const,status:'retido' as const}))]});
  const report:PatrimonyReport={schema:'clareia.patrimonio.v1',chamber:sourceDigest(chamberSource,chamber),elections:[election(2022,[1,2,3,4],[6]),election(2026,[1])]};
  const audit=capturePatrimonyAudit(report,report,'2026-11-28T00:00:00.000Z','2026-11-28T00:01:00.000Z');
  // The election of the capture year is not measured: 2026 links one deputy in five and still passes.
  assert.deepEqual(buildPatrimonyPublication(report,audit,[1,2,3,4,5]).elections.map(e=>e.matched),[1,4]);
  // Deputy 6 is held in 2022: the row is published as under review, but it is not a link for the floor.
  assert.throws(()=>buildPatrimonyPublication(report,audit,[1,2,3,4,5,6]),/cobertura mínima: 4 de 6 deputados com candidatura vinculada em 2022; o mínimo é 80%/);
  const sameYear=capturePatrimonyAudit(report,report,'2022-11-28T00:00:00.000Z','2022-11-28T00:01:00.000Z');
  assert.throws(()=>buildPatrimonyPublication(report,sameYear,[1,2,3,4]),/sem eleição concluída/);
});

test('lists every held or ambiguous link for review without a CPF or a description',()=>{
  const items:PatrimonyReviewItem[]=[];
  const declarations=deriveDeclarations(2022,chamberIdentities(chamber),candidates,assets,items);
  const review=patrimonyReview(items),text=JSON.stringify(review);
  assert.deepEqual(review,{schema:'clareia.patrimonio-review.v1',counts:{'cpf-divergente':1,'nome-data-repetido':3,'bens-fora-do-formato':1},items:[
    {deputyId:13,year:2022,reason:'cpf-divergente'},
    {deputyId:null,year:2022,reason:'nome-data-repetido'},
    {deputyId:17,year:2022,reason:'nome-data-repetido'},
    {deputyId:17,year:2022,reason:'nome-data-repetido'},
    {deputyId:14,year:2022,reason:'bens-fora-do-formato'},
  ]});
  // The site says "Declaração em revisão" for the status retido: those are exactly the deputies named on the list, one row each.
  assert.deepEqual(declarations.filter(d=>d.status==='retido').map(d=>d.deputyId),[13,14,17]);
  assert.deepEqual([...new Set(items.flatMap(item=>item.deputyId??[]))].sort(),[13,14,17]);
  assert.equal(scanCpfs(text,new Set()),0);
  for(const secret of [cpf,otherCpf,'campo que nunca sai do CSV','Exemplo'])assert.ok(!text.includes(secret));
  assert.throws(()=>patrimonyReview([{deputyId:13,year:2022,reason:'cpf-divergente',cpf} as PatrimonyReviewItem]));
  assert.throws(()=>patrimonyReview([{deputyId:13,year:2022,reason:'campo que nunca sai do CSV'} as unknown as PatrimonyReviewItem]));
});
