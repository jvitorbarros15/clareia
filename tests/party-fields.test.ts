import test from 'node:test';
import assert from 'node:assert/strict';
import {partyFieldsOf} from '../src/site-summary.ts';
import type {MonthSummary} from '../src/site-summary.ts';

// The logic real/data.js and src/prerender.ts applied before the build published it.
function oldRule(months:MonthSummary[],coverageId:string|null,current:string|null,note:string|null|undefined){
  const partyOfPeriod=()=>{
    if(!coverageId)return current?(note?current:`${current} (atual)`):null;
    const served=months.filter(m=>m.partyStatus!=='not-applicable');
    const doubt=served.some(m=>m.partyStatus==='review'||m.partyStatus==='conflict');
    if(!served.length||served.some(m=>m.partyStatus==='unavailable'||m.partyStatus==='unknown'))return note&&current&&!doubt?current:'Partido indisponível';
    if(doubt)return 'Partido em revisão';
    return [...new Set(served.flatMap(m=>m.party?[m.party]:m.partyValues))].join(' / ');
  };
  const party=partyOfPeriod();
  const last=[...months].filter(m=>m.partyStatus==='single'&&m.party).sort((a,b)=>b.month-a.month)[0]?.party??null;
  return {party,partyNote:current&&party===current&&!months.some(m=>m.partyStatus==='single')?note??null:null,partyInReview:party==='Partido em revisão',lastConfirmedParty:last};
}
const m=(month:number,partyStatus:string,party:string|null=null,partyValues:string[]=[]):MonthSummary=>({month,cents:0,records:0,exercise:null,exerciseReview:false,partyStatus,party,partyValues,ufStatus:'single',uf:'SP',held:false});
const check=(months:MonthSummary[],coverageId:string|null,current:string|null,note:string|null|undefined,year=2026)=>{
  const got=partyFieldsOf(months,coverageId,current,note,year);
  assert.deepEqual(got,{...oldRule(months,coverageId,current,note),partyBefore:null});
  return got;
};

test('party fields match the old browser rule on every unchanged edge case',()=>{
  assert.equal(check([],null,null,null).party,null);
  assert.equal(check([m(1,'single','PL')],null,'PL',null).party,'PL (atual)');
  assert.equal(check([],null,'PL','eventos').partyNote,'eventos');
  const un=[m(1,'unavailable'),m(2,'unknown')];
  assert.equal(check(un,'c','PL','eventos').party,'PL');
  assert.equal(check(un,'c','PL','eventos').partyNote,'eventos');
  assert.equal(check(un,'c','PL',null).party,'Partido indisponível');
  assert.equal(check(un,'c',null,'eventos').party,'Partido indisponível');
  assert.equal(check([m(1,'single','PL'),m(2,'single','PL')],'c','PL','eventos').partyNote,null);
  assert.equal(check([m(1,'not-applicable'),m(2,'single','PT')],'c','PT',null).party,'PT');
  assert.equal(check([m(1,'not-applicable')],'c','PT','eventos').party,'PT');
  assert.equal(check([m(1,'not-applicable')],'c',null,null).party,'Partido indisponível');
  assert.equal(check([m(1,'unavailable'),m(2,'single','PL')],'c','PL','eventos').partyNote,null);
});

test('the latest month with a party status decides the label',()=>{
  // (a) latest single wins over earlier review months
  assert.deepEqual(partyFieldsOf([1,2,3,4,5,6,7].map(n=>m(n,'single','PT')).concat([m(8,'review'),m(9,'review'),m(10,'single','PT')]),'c','PT',null,2026),{
    party:'PT',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:'PT',
  });
  assert.equal(partyFieldsOf([m(1,'single','A'),m(2,'review'),m(3,'single','B')],'c','B',null,2026).partyBefore,'antes A, até jan/2026');
  // (b) latest changed: the new party of the switch, the previous one with its last month
  assert.deepEqual(partyFieldsOf([m(1,'single','PL'),m(2,'changed',null,['PL','PT'])],'c','PL',null,2026),{
    party:'PT',partyBefore:'antes PL, até fev/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PL',
  });
  assert.equal(partyFieldsOf([m(1,'changed',null,['PL','PT']),m(2,'unavailable')],'c',null,null,2026).party,'Partido em revisão');
  // (c) latest review: last confirmed party with a note, review only when no month is single
  assert.deepEqual(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'single','PP'),m(3,'review')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até jan/2026',partyNote:'meses seguintes em revisão',partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.equal(partyFieldsOf([m(1,'single','PL'),m(2,'conflict')],'c','PL',null,2026).party,'PL');
  assert.deepEqual(partyFieldsOf([m(1,'unavailable'),m(2,'review')],'c','PL','eventos',2026),{
    party:'Partido em revisão',partyBefore:null,partyNote:null,partyInReview:true,lastConfirmedParty:null,
  });
  assert.equal(partyFieldsOf([m(1,'unavailable'),m(2,'single','PL'),m(3,'unknown')],'c','PL',null,2026).party,'PL');
});

test('all-single multi-party months show the latest month party and note earlier parties by last month',()=>{
  assert.deepEqual(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'single','UNIÃO'),m(3,'single','UNIÃO'),m(4,'single','PP')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(4,'single','PP'),m(1,'single','UNIÃO'),m(3,'single','UNIÃO')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(1,'single','A'),m(3,'single','A'),m(4,'single','B'),m(6,'single','B'),m(7,'single','C')],'c','C',null,2026),{
    party:'C',partyBefore:'antes A, até mar/2026; B, até jun/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'C',
  });
  assert.deepEqual(partyFieldsOf([m(1,'single','A'),m(2,'single','B'),m(3,'single','A')],'c','A',null,2026),{
    party:'A',partyBefore:'antes B, até fev/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'A',
  });
  assert.deepEqual(partyFieldsOf([m(1,'not-applicable'),m(2,'single','UNIÃO'),m(3,'single','PP')],'c','PP',null,2024),{
    party:'PP',partyBefore:'antes UNIÃO, até fev/2024',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(3,'single','PL'),m(1,'single','PT'),m(2,'single',null)],'c','PL',null,2025),{
    party:'PL',partyBefore:'antes PT, até jan/2025',partyNote:null,partyInReview:false,lastConfirmedParty:'PL',
  });
});

test('a switch month with two parties uses the latest single month and notes earlier parties up to the switch month',()=>{
  assert.deepEqual(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'single','UNIÃO'),m(3,'changed',null,['PP','UNIÃO']),m(4,'single','PP')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(4,'single','PP'),m(3,'changed',null,['PP','UNIÃO']),m(1,'single','UNIÃO')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até mar/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(1,'changed',null,['PP','UNIÃO']),m(2,'single','PP')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até jan/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(1,'single','A'),m(3,'changed',null,['A','B']),m(4,'single','B'),m(6,'changed',null,['B','C']),m(7,'single','C')],'c','C',null,2026),{
    party:'C',partyBefore:'antes A, até mar/2026; B, até jun/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'C',
  });
  assert.deepEqual(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'changed',null,['PP','UNIÃO']),m(3,'single','PP'),m(4,'not-applicable')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até fev/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.deepEqual(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'changed',null,['PP','UNIÃO']),m(3,'single','PP'),m(4,'review')],'c','PP',null,2026),{
    party:'PP',partyBefore:'antes UNIÃO, até fev/2026',partyNote:'meses seguintes em revisão',partyInReview:false,lastConfirmedParty:'PP',
  });
  assert.equal(partyFieldsOf([m(1,'single','UNIÃO'),m(2,'changed',null,['PP','UNIÃO']),m(3,'single','PP'),m(4,'unavailable')],'c','PP',null,2026).party,'PP');
});

test('a cadastro party overrides review months and keeps the last confirmed one as the earlier party',()=>{
  const cadastro={party:'PL',checkedAt:'2026-12-09'};
  assert.deepEqual(partyFieldsOf([m(1,'single','PT'),m(2,'single','PT'),m(3,'review')],'c','PT','eventos',2026,cadastro),{
    party:'PL',partyBefore:'antes PT, até fev/2026',partyNote:null,partyInReview:false,lastConfirmedParty:'PT',partySource:'camara-cadastro',partySourceDate:'2026-12-09',
  });
  assert.deepEqual(partyFieldsOf([m(1,'unavailable')],'c',null,null,2026,cadastro),{
    party:'PL',partyBefore:null,partyNote:null,partyInReview:false,lastConfirmedParty:null,partySource:'camara-cadastro',partySourceDate:'2026-12-09',
  });
  assert.equal(partyFieldsOf([m(1,'single','PL'),m(2,'review')],'c','PL',null,2026,cadastro).partyBefore,null);
});

test('without a cadastro entry the party fields are unchanged',()=>{
  const months=[m(1,'single','PT'),m(2,'review')];
  assert.deepEqual(partyFieldsOf(months,'c','PT',null,2026,null),partyFieldsOf(months,'c','PT',null,2026));
  assert.equal(partyFieldsOf(months,'c','PT',null,2026,null).party,'PT');
  assert.ok(!('partySource' in partyFieldsOf(months,'c','PT',null,2026)));
});
