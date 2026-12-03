import test from 'node:test';
import assert from 'node:assert/strict';
import {gapReviewItems,gapReviewMarkdown,partyReviewItems,reviewMarkdown,ufReviewItems} from '../src/review-list.ts';
import type {Expense,Person} from '../src/model.ts';

const person=(id:number,uf:string|null,ufNote?:string):Person=>({id,name:'Pessoa '+id,photo:null,sourceUrl:'',profileFetchedAt:'2026-01-01T00:00:00Z',uf,ufNote,party:null});
const items=ufReviewItems([person(1,'SP'),person(2,'RS','UF dos eventos da legislatura'),person(3,null)]);

test('a confirmed UF is not listed; a fallback and a missing UF are, with their source',()=>{
  assert.deepEqual(items.map(i=>[i.id,i.used,i.from]),[[2,'RS','eventos da legislatura'],[3,'sem UF','sem UF confirmada']]);
  assert.match(reviewMarkdown('p',items),/- 3 \| Pessoa 3 \| usada: sem UF \| fonte: sem UF confirmada/);
});

test('a confirmed party is not listed; a fallback and a missing party are',()=>{
  const list=partyReviewItems([{...person(1,'SP'),party:'PL'},{...person(2,'SP'),party:'PP',partyNote:'partido dos eventos da legislatura'},{...person(3,'SP'),partyNote:'evento sem partido'},{...person(4,'SP'),party:'PL',partyNote:'partido registrado em fev/2023, nos eventos da legislatura'}]);
  assert.deepEqual(list.map(i=>[i.id,i.used,i.from]),[[2,'PP','partido dos eventos da legislatura'],[3,'sem partido','evento sem partido'],[4,'PL','partido registrado em fev/2023, nos eventos da legislatura']]);
  assert.match(reviewMarkdown('p',[],undefined,list),/## Partido\n\n- 2 \| Pessoa 2 \| usado: PP \| fonte: partido dos eventos da legislatura/);
  assert.doesNotMatch(reviewMarkdown('p',items),/## Partido/);
});
test('only records published with the unexplained-gap notice are listed for review, with the difference',()=>{
  const record=(id:string,extra:Partial<Expense>):Expense=>({id,personId:1,year:2023,month:3,category:'TELEFONIA',supplier:'Empresa',supplierVerified:true,documentId:'10',documentNumber:'N1',date:null,receipt:null,cents:4000,documentCents:10000,disallowedCents:500,source:{url:'u',row:0,fetchedAt:'2026-01-01T00:00:00Z'},...extra});
  const listed=gapReviewItems([record('a',{financialBasis:'unexplained-document-gap',documentGapCents:986}),record('b',{financialBasis:'balanced-document-split'}),record('c',{})],[person(1,'SP')]);
  assert.deepEqual(listed.map(i=>i.recordId),['a']);
  assert.ok(gapReviewMarkdown('p',listed).includes('- 1 | Pessoa 1 | mês 3 | TELEFONIA | documento R$ 100.00 | glosa R$ 5.00 | líquido deste lançamento R$ 40.00 | falta no documento R$ 9.86 | a'));
});
