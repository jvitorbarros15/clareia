import {canonical,cents,hash} from './model.ts';
import type {FinancialBasis,Scope,SourceRef} from './model.ts';

export type EquationInput={kind:'annual'|'api';personId:number;raw:Record<string,any>;source:SourceRef};
export type EquationDecision={basis:FinancialBasis;personId:number;year:number;documentKey:string;annualKeys:string[];apiKeys:string[];months:number[];documentBudget?:{faceCents:number;disallowedCents:number;observedNetCents:string;annualKeys:string[];apiKeys:string[]}};
export type EquationHold={personId:number;year:number;documentKey:string;months:number[];annualKeys:string[];apiKeys:string[];reason:'over-document-limit'|'document-group-unconfirmed'};
export type MultiplicityDecision={personId:number;year:number;month:number;apiRowHash:string;count:number;distinctAnnualRoutes:number;annualKeys:string[];apiKeys:string[]};
export const equationKey=(input:Pick<EquationInput,'kind'|'personId'|'source'>)=>hash(canonical([input.kind,input.personId,input.source.url,input.source.sha256,input.source.row]));
type Payment={input:EquationInput;key:string;group:string;signature:string;documentKey:string;year:number;month:number;face:number|null;glosa:number|null;net:number;installment:number|null};
function payment(input:EquationInput,scope:Scope):Payment|null{
  try{
    const r=input.raw,a=input.kind==='annual',year=Number(a?r.numAno:r.ano),month=Number(a?r.numMes:r.mes),document=String((a?r.ideDocumento:r.codDocumento)??'');
    if(!document||document==='0'||document==='Não informado'||year!==scope.year||!scope.ids.includes(input.personId)||!scope.months.includes(month)||a&&(Number(r.codLegislatura)!==scope.legislature||Number(r.ideCadastro)!==input.personId))return null;
    const money=(value:unknown)=>value===null||value===undefined||String(value).trim()===''?null:cents(String(value).trim().replace(',','.'));
    const face=money(a?r.vlrDocumento:r.valorDocumento),glosa=money(a?r.vlrGlosa:r.valorGlosa),net=money(a?r.vlrLiquido:r.valorLiquido);if(net===null)return null;
    const parcel=a?r.numParcela:r.parcela,installment=/^\d+$/.test(String(parcel))&&Number.isSafeInteger(Number(parcel))?Number(parcel):null;
    const group=canonical([input.personId,year,document]),documentKey=hash(group);
    const signature=canonical([year,month,document,a?r.txtDescricao:r.tipoDespesa,(a?r.txtNumero:r.numDocumento)||'',(a?r.datEmissao:r.dataDocumento)?.slice(0,10)||null,String((a?r.numLote:r.codLote)??''),face,glosa,net,installment]);
    return {input,key:equationKey(input),group,signature,documentKey,year,month,face,glosa,net,installment};
  }catch{return null;}
}
// An exemption only explains the document equation. It never changes the
// reported net, authorizes a duplicate, joins by supplier or declares legitimacy.
const hasInstallment=(i:EquationInput)=>{const value=i.kind==='annual'?i.raw.numParcela:i.raw.parcela;return /^[1-9]\d*$/.test(String(value))&&Number.isSafeInteger(Number(value));};
export function reviewExpenseEquations(scope:Scope,inputs:EquationInput[]){
  const payments:Payment[]=[],invalidGroups=new Set<string>(),permissions=new Map<string,FinancialBasis>(),documentGaps=new Map<string,number>(),decisions:EquationDecision[]=[],holds:EquationHold[]=[],blockedKeys=new Set<string>(),inputGroups=new Map<string,EquationInput[]>();
  for(const input of inputs){const r=input.raw;if(r&&typeof r==='object'){const group=canonical([input.personId,Number(input.kind==='annual'?r.numAno:r.ano),String((input.kind==='annual'?r.ideDocumento:r.codDocumento)??'')]);inputGroups.set(group,[...(inputGroups.get(group)??[]),input]);const p=payment(input,scope);if(p)payments.push(p);else invalidGroups.add(group);}}
  const pool=new Map<string,{annual:Payment[];api:Payment[]}>();
  for(const p of payments){const bucket=pool.get(p.group)??{annual:[],api:[]};bucket[p.input.kind].push(p);pool.set(p.group,bucket);}
  const partial=(p:Payment)=>p.face!==null&&p.glosa!==null&&p.face>=0&&p.glosa>=0&&p.net>=0&&p.face-p.glosa>p.net;
  for(const [group,bucket] of [...pool].sort(([a],[b])=>a.localeCompare(b))){
    const pairs:{annual:Payment;api:Payment}[]=[],signatures=[...new Set([...bucket.annual,...bucket.api].map(p=>p.signature))].sort();
    for(const signature of signatures){const ar=bucket.annual.filter(p=>p.signature===signature),br=bucket.api.filter(p=>p.signature===signature);if(ar.length===1&&br.length===1)pairs.push({annual:ar[0],api:br[0]});}
    const face=bucket.annual[0]?.face,glosa=bucket.annual[0]?.glosa;
    // Count each corroborated occurrence once, including non-installment members.
    // Missing/invalid/unpaired members, variable budgets or refunds cannot be
    // used to authorize a partial payment or conceal an over-budget group.
    const groupNet=bucket.annual.reduce((sum,p)=>sum+BigInt(p.net),0n);
    const knownBudget=!invalidGroups.has(group)&&pairs.length>0&&pairs.length===bucket.annual.length&&pairs.length===bucket.api.length&&face!==null&&face!==undefined&&glosa!==null&&glosa!==undefined&&face>=0&&glosa>=0&&face>=glosa&&bucket.annual.every(p=>p.face===face&&p.glosa===glosa&&p.net>=0);
    const withinBudget=knownBudget&&groupNet<=BigInt(face!)-BigInt(glosa!);
    const members=inputGroups.get(group)!;
    // The ceiling does not depend on parcela. Rows with another face are another budget: one document ID can cover several.
    const overDocument=(['annual','api'] as const).some(kind=>{const rows=bucket[kind],first=rows[0];if(!first)return false;const budgets=new Map<number,Payment[]>();for(const p of rows)if(p.face!==null&&p.glosa!==null)budgets.set(p.face,[...(budgets.get(p.face)??[]),p]);return [...budgets.entries()].some(([documentFace,same])=>new Set(same.map(p=>p.signature)).size>1&&same.reduce((sum,p)=>sum+BigInt(p.net),0n)>BigInt(documentFace)-BigInt(Math.min(...same.map(p=>p.glosa!))));});
    if(overDocument||members.some(hasInstallment)&&!withinBudget){
      for(const input of members)blockedKeys.add(equationKey(input));
      const sample=members[0];holds.push({personId:sample.personId,year:scope.year,documentKey:hash(group),months:[...new Set(members.map(i=>Number(i.kind==='annual'?i.raw.numMes:i.raw.mes)))].sort((a,b)=>a-b),annualKeys:members.filter(i=>i.kind==='annual').map(equationKey).sort(),apiKeys:members.filter(i=>i.kind==='api').map(equationKey).sort(),reason:knownBudget||overDocument?'over-document-limit':'document-group-unconfirmed'});continue;
    }
    const approve=(basis:FinancialBasis,rows:typeof pairs)=>{
      if(!rows.length)return;
      for(const pair of rows){permissions.set(pair.annual.key,basis);permissions.set(pair.api.key,basis);}
      const sample=rows[0].annual;
      decisions.push({basis,personId:sample.input.personId,year:sample.year,documentKey:sample.documentKey,annualKeys:rows.map(p=>p.annual.key).sort(),apiKeys:rows.map(p=>p.api.key).sort(),months:[...new Set(rows.map(p=>p.annual.month))].sort((a,b)=>a-b),...(basis==='reported-installment'?{documentBudget:{faceCents:face!,disallowedCents:glosa!,observedNetCents:String(groupNet),annualKeys:pairs.map(p=>p.annual.key).sort(),apiKeys:pairs.map(p=>p.api.key).sort()}}:{})});
    };
    if(withinBudget)approve('reported-installment',pairs.filter(({annual:p})=>partial(p)&&p.installment!==null&&p.installment>0));
    if(invalidGroups.has(group)||!pairs.length||pairs.length!==bucket.annual.length||pairs.length!==bucket.api.length)continue;
    const values=bucket.annual;
    // A split must sum exactly to the document, with every occurrence paired
    // exactly once and a single document face/glosa. No inferred share. The
    // scope may be a partial year: the exact sum is required either way.
    const netSum=values.reduce((sum,p)=>sum+BigInt(p.net),0n);
    const sharedGlosa=pairs.length>=2&&face!==null&&face!==undefined&&glosa!==null&&glosa!==undefined&&face>=0&&glosa>=0&&face-glosa>0&&values.every(p=>p.face===face&&p.glosa===glosa&&p.net>=0&&p.net<=face-glosa)&&netSum===BigInt(face)-BigInt(glosa);
    // Rows may each carry their own glosa instead of repeating the document's: then the glosas add up, and the sum must still be exact.
    const ownGlosa=!sharedGlosa&&pairs.length>=2&&face!==null&&face!==undefined&&face>0&&values.every(p=>p.face===face&&p.glosa!==null&&p.glosa>=0&&p.net>=0&&p.net<=face)&&values.some(p=>p.glosa!==values[0].glosa)&&netSum+values.reduce((sum,p)=>sum+BigInt(p.glosa!),0n)===BigInt(face);
    if(!sharedGlosa&&!ownGlosa){
      // Nothing explains the gap, but the annual file and the API report the
      // same row: it is published as reported and marked, never recalculated.
      // Installment groups, any negative net in the document and nets above the document stay held.
      if(members.some(hasInstallment)||values.some(p=>p.net<0))continue;
      // The shortfall belongs to the document, not to the row: face minus glosa minus the net of every row with that face.
      // One glosa repeated on every row is the document's glosa, counted once; glosas that differ are each row's own and add up.
      const shortfall=(p:Payment)=>{const same=values.filter(o=>o.face===p.face),glosas=same.map(o=>o.glosa??0);return p.face!-(glosas.every(g=>g===glosas[0])?glosas[0]:glosas.reduce((sum,g)=>sum+g,0))-same.reduce((sum,o)=>sum+o.net,0);};
      const gaps=pairs.filter(({annual:p})=>partial(p)&&p.face!-p.glosa!-p.net>5&&shortfall(p)>5&&!permissions.has(p.key));
      if(gaps.length){
        for(const pair of gaps){permissions.set(pair.annual.key,'unexplained-document-gap');permissions.set(pair.api.key,'unexplained-document-gap');documentGaps.set(pair.annual.key,shortfall(pair.annual));}
        const sample=gaps[0].annual;decisions.push({basis:'unexplained-document-gap',personId:sample.input.personId,year:sample.year,documentKey:sample.documentKey,annualKeys:gaps.map(p=>p.annual.key).sort(),apiKeys:gaps.map(p=>p.api.key).sort(),months:[...new Set(gaps.map(p=>p.annual.month))].sort((a,b)=>a-b)});
      }
      continue;
    }
    // Keep already explained installments distinct; attach the split rule only
    // to the remaining mismatched rows, with the full group as evidence below.
    const mismatched=pairs.filter(({annual:p})=>p.face!-p.glosa! !==p.net&&!permissions.has(p.key));
    if(mismatched.length){
      for(const pair of mismatched){permissions.set(pair.annual.key,'balanced-document-split');permissions.set(pair.api.key,'balanced-document-split');}
      const sample=values[0];decisions.push({basis:'balanced-document-split',personId:sample.input.personId,year:sample.year,documentKey:sample.documentKey,annualKeys:pairs.map(p=>p.annual.key).sort(),apiKeys:pairs.map(p=>p.api.key).sort(),months:[...new Set(values.map(p=>p.month))].sort((a,b)=>a-b)});
    }
  }
  for(const [group,members] of [...inputGroups].filter(([group])=>!pool.has(group)).sort(([a],[b])=>a.localeCompare(b))){
    if(!members.some(hasInstallment))continue;
    for(const input of members)blockedKeys.add(equationKey(input));
    holds.push({personId:members[0].personId,year:scope.year,documentKey:hash(group),months:[...new Set(members.map(i=>Number(i.kind==='annual'?i.raw.numMes:i.raw.mes)))].sort((a,b)=>a-b),annualKeys:members.filter(i=>i.kind==='annual').map(equationKey).sort(),apiKeys:members.filter(i=>i.kind==='api').map(equationKey).sort(),reason:'document-group-unconfirmed'});
  }
  return {permissions,decisions,holds,blockedKeys,documentGaps};
}

// The API returns the net with the opposite sign on many rows, and sometimes 1-5 cents off in face and net. An API row takes the annual face and net when it is the only API row and the only annual row sharing every other field (document, category, number, date, lot, installment, glosa), the faces differ by at most 5 cents and the absolute nets by at most 5 cents, with either sign. Anything else keeps the API value.
export type SignTwin={net:number;face:number|null;tolerated:boolean};
export function signTwinNets(scope:Scope,inputs:EquationInput[]):Map<string,SignTwin>{
  const groups=new Map<string,{annual:{key:string;net:number;face:number|null}[];api:{key:string;net:number;face:number|null}[]}>(),out=new Map<string,SignTwin>();
  for(const input of inputs){
    const r=input.raw,a=input.kind==='annual';
    try{
      const money=(v:unknown)=>v===null||v===undefined||String(v).trim()===''?null:cents(String(v).trim().replace(',','.')),net=money(a?r.vlrLiquido:r.valorLiquido);
      const month=Number(a?r.numMes:r.mes),year=Number(a?r.numAno:r.ano);
      if(net===null||net===0||year!==scope.year||!scope.months.includes(month)||a&&Number(r.codLegislatura)!==scope.legislature)continue;
      const doc=String((a?r.ideDocumento:r.codDocumento)??''),parcel=Number(a?r.numParcela:r.parcela)||0,number=String((a?r.txtNumero:r.numDocumento)??''),date=(a?r.datEmissao:r.dataDocumento)??null;
      const k=canonical([input.personId,year,month,doc==='Não informado'?'':doc,a?r.txtDescricao:r.tipoDespesa,number==='Não informado'?'':number,date?String(date).slice(0,10):null,String((a?r.numLote:r.codLote)??''),money(a?r.vlrGlosa:r.valorGlosa),parcel]);
      const g=groups.get(k)??{annual:[],api:[]};g[a?'annual':'api'].push({key:equationKey(input),net,face:money(a?r.vlrDocumento:r.valorDocumento)});groups.set(k,g);
    }catch{}
  }
  type Entry={key:string;net:number;face:number|null};
  const tolerate=(x:Entry,y:Entry)=>{
    const sameFace=x.face===y.face,faceClose=x.face!==null&&y.face!==null&&Math.abs(x.face-y.face)<=5;
    if(!(sameFace||faceClose)||Math.abs(Math.abs(x.net)-Math.abs(y.net))>5||sameFace&&x.net===y.net)return;
    out.set(y.key,{net:x.net,face:x.face,tolerated:!(sameFace&&y.net===-x.net)});
  };
  for(const g of groups.values()){
    const left={annual:[] as Entry[],api:[] as Entry[]},faces=new Set([...g.annual,...g.api].map(e=>e.face));
    for(const face of faces){
      const ar=g.annual.filter(e=>e.face===face),br=g.api.filter(e=>e.face===face);
      if(ar.length===1&&br.length===1&&(br[0].net===ar[0].net||br[0].net===-ar[0].net)){if(br[0].net!==ar[0].net)out.set(br[0].key,{net:ar[0].net,face,tolerated:false});}
      else{left.annual.push(...ar);left.api.push(...br);}
    }
    if(left.annual.length===1&&left.api.length===1)tolerate(left.annual[0],left.api[0]);
  }
  return out;
}
export const withTwinNets=(inputs:EquationInput[],twins:Map<string,SignTwin>)=>inputs.map(i=>{const t=i.kind==='api'?twins.get(equationKey(i)):undefined;return t===undefined?i:{...i,raw:twinRaw(i.raw,t)};});
export const twinRaw=(raw:Record<string,any>,t:SignTwin)=>({...raw,valorLiquido:Number((t.net/100).toFixed(2)),...(t.face===null?{}:{valorDocumento:Number((t.face/100).toFixed(2))})});

// Source-row corroboration only: N distinct annual routes can explain the API
// projection. This does not authorize summing N debits or release a competence.
export function reviewFlightMultiplicity(scope:Scope,inputs:EquationInput[]){
  const covered=new Set<string>(),decisions:MultiplicityDecision[]=[],annual=inputs.filter(r=>r.kind==='annual').map(input=>({input,payment:payment(input,scope)})),groups=new Map<string,EquationInput[]>();
  for(const input of inputs.filter(r=>r.kind==='api')){const key=hash(canonical([input.personId,input.raw]));groups.set(key,[...(groups.get(key)??[]),input]);}
  for(const [,rows] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
    if(rows.length<2||rows[0].raw?.tipoDespesa!=='PASSAGEM AÉREA - SIGEPA')continue;
    const first=payment(rows[0],scope);if(!first)continue;
    const matches=annual.filter(a=>a.input.personId===first.input.personId&&a.payment?.signature===first.signature);
    if(matches.length!==rows.length)continue;
    const routes=matches.map(a=>typeof a.input.raw.txtTrecho==='string'?a.input.raw.txtTrecho.replace(/\s/g,'').toUpperCase():'');
    if(routes.some(r=>!r)||new Set(routes).size!==rows.length)continue;
    const withoutRoute=matches.map(a=>canonical(Object.fromEntries(Object.entries(a.input.raw).filter(([key])=>key!=='txtTrecho'))));
    if(new Set(withoutRoute).size!==1)continue;
    const annualKeys=matches.map(a=>equationKey(a.input)).sort(),apiKeys=rows.map(equationKey).sort();if(new Set(annualKeys).size!==rows.length||new Set(apiKeys).size!==rows.length)continue;
    for(const key of apiKeys)covered.add(key);
    decisions.push({personId:first.input.personId,year:first.year,month:first.month,apiRowHash:hash(canonical(rows[0].raw)),count:rows.length,distinctAnnualRoutes:routes.length,annualKeys,apiKeys});
  }
  return {covered,decisions};
}
