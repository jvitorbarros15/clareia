import assert from 'node:assert/strict';
import test from 'node:test';
import {zipSync} from 'fflate';
import {buildPatrimonyPublication,capturePatrimonyAudit,chamberIdentities,chamberSource,deriveDeclarations,sourceDigest,tseNationalCsv,tseSource} from '../src/patrimony.ts';
import type {PatrimonyReport} from '../src/patrimony.ts';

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
  assert.deepEqual(deriveDeclarations(2022,chamberIdentities(chamber),candidates,assets),[
    {deputyId:11,method:'cpf',status:'declarado',items:2,totalCents:10001991},
    {deputyId:12,method:'nome-data',status:'declarado',items:1,totalCents:0},
    {deputyId:14,method:'nome-data',status:'retido'},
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
    assert.deepEqual(history[2],{deputyId:14,method:'nome-data',status:'retido'});
  }
});

test('publishes only an audited capture and only totals and coverage for deputies in the site',()=>{
  const report:PatrimonyReport={schema:'clareia.patrimonio.v1',chamber:sourceDigest(chamberSource,chamber),elections:[
    {year:2022,candidates:sourceDigest(tseSource(2022,'consulta_cand'),candidates),assets:sourceDigest(tseSource(2022,'bem_candidato'),assets),declarations:deriveDeclarations(2022,chamberIdentities(chamber),candidates,assets)},
  ]};
  const first='2026-11-28T00:00:00.000Z',second='2026-11-28T00:01:00.000Z';
  const audit=capturePatrimonyAudit(report,report,first,second);
  const published=buildPatrimonyPublication(report,audit,[11,12,13]);
  assert.deepEqual(published.elections,[{year:2022,source:'https://dadosabertos.tse.jus.br/dataset/candidatos-2022',matched:2,declared:2,deputies:3}]);
  assert.deepEqual(published.deputies,{11:[{year:2022,status:'declarado',totalCents:10001991,items:2}],12:[{year:2022,status:'declarado',totalCents:0,items:1}]});
  assert.ok(!JSON.stringify(published).includes(cpf));
  const changed=structuredClone(report);changed.elections[0].declarations.pop();
  assert.throws(()=>buildPatrimonyPublication(changed,audit,[11]),/auditoria/);
  assert.throws(()=>buildPatrimonyPublication(report,capturePatrimonyAudit(report,changed,first,second),[11]),/auditoria/);
});
