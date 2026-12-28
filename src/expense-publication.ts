import {UFS,canonical,hash,snapshotId} from './model.ts';
import type {DuplicateReason,Expense,Person,Snapshot} from './model.ts';
import type {ExpenseBatch} from './expense-intermediate.ts';
import type {HistoryReport} from './people-history.ts';
import type {TemporalReport} from './people-temporal.ts';
import {readPublication} from './publications.ts';
import type {DB} from './store.ts';
import {validateExpenseTemporal} from './expense-period.ts';

export type ExpenseLotRun={runId:string;manifest:{runId:string;status:string;reportSha256:string;proposalSha256:string;inputSha256:string};input:{schema:string;proposal:any;temporal:TemporalReport};report:ExpenseBatch;audit:{status:string;reportSha256:string;proposalSha256:string;checkedAt:string;competences:number;scope:ExpenseBatch['scope'];peopleVersion:string}};

const MONTHS=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
// Parties that ceased to exist in 2023, the party that succeeded them and the day the TSE approved it (Câmara events keep the old label afterwards).
const MERGERS:Record<string,{to:string;on:string}>={PATRIOTA:{to:'PRD',on:'2023-11-09'},PTB:{to:'PRD',on:'2023-11-09'},PSC:{to:'PODE',on:'2023-06-15'},PROS:{to:'SOLIDARIEDADE',on:'2023-02-14'}};
const monthYear=(day:string)=>`${MONTHS[Number(day.slice(5,7))-1]}/${day.slice(0,4)}`;
type PartyEvent={time:string|null;original:{idLegislatura:number;siglaPartido?:string|null}};
// The party the legislature's own events give for the expense period: only events up to the period's last day count, so a later switch never leaks in. Without a party, note says why.
export function partyFromEvents(events:PartyEvent[],legislature:number,start:string,end:string):{value:string|null;note:string}{
  const none=(note:string)=>({value:null,note});
  if(events.some(e=>e.original.idLegislatura!==legislature&&e.time&&e.time>=start&&e.time<=end+'T23:59:59'))return none('evento de outra legislatura dentro do período');
  const own=events.filter(e=>e.original.idLegislatura===legislature);
  if(own.some(e=>!e.time))return none('evento sem data válida');
  const upto=own.filter(e=>e.time!<=end+'T23:59:59').sort((a,b)=>a.time!.localeCompare(b.time!));
  if(!upto.length)return none('sem eventos até o fim do período');
  if(upto.some(e=>!e.original.siglaPartido?.trim()))return none('evento sem partido');
  const party=(e:PartyEvent)=>e.original.siglaPartido!.trim(),last=upto.at(-1)!,day=last.time!.slice(0,10);
  if(new Set(upto.filter(e=>e.time===last.time).map(party)).size>1)return none('eventos de partidos diferentes no mesmo instante');
  const merger=MERGERS[party(last)];
  if(merger&&merger.on<=end)return {value:merger.to,note:`${party(last)} registrado em ${monthYear(day)}; partido extinto, sucedido pelo ${merger.to} (${monthYear(merger.on)})`};
  const agree=new Set(upto.map(party)).size===1&&day>=start;
  return {value:party(last),note:agree?'partido dos eventos da legislatura':`partido registrado em ${monthYear(day)}, nos eventos da legislatura`};
}
export const SIGN_NOTE='sinal corrigido conforme a página da Câmara';
export const SIGN_CATEGORIES=['COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA','PASSAGEM AÉREA - MISSÃO OFICIAL'];
// The source reports document > 0, no glosa and net = -document; the Câmara's own pages count it as positive. Only this shape in the two listed categories is flipped (the signed source net stays in sourceCents); the same shape elsewhere stops the build for a human decision.
export const fixSign=(r:Expense):Expense=>{
  if(r.financialBasis||r.documentCents===null||r.documentCents<=0||r.disallowedCents!==null||r.cents!==-r.documentCents)return r;
  if(!SIGN_CATEGORIES.includes(r.category))throw Error(`Sinal invertido em categoria não prevista (${r.category}): decisão necessária antes de publicar`);
  return {...r,cents:r.documentCents,sourceCents:r.cents,note:SIGN_NOTE};
};

function peopleOf(ids:number[],history:HistoryReport,temporal:TemporalReport,year:number,monthList:number[]):Person[]{
  const periodStart=`${year}-${String(Math.min(...monthList)).padStart(2,'0')}-01`,periodEnd=new Date(Date.UTC(year,Math.max(...monthList),0)).toISOString().slice(0,10);
  return ids.map<Person>(id=>{
    const h=history.people.find(p=>p.id===id),t=temporal.people.find(p=>p.id===id);
    if(!h?.profile||!t)throw Error(`Cadastro ausente para ${id}`);
    // The UF is fixed for the legislature, so any confirmed month serves. Without one, the UF the legislature's own events all agree on stands, marked; a month showing two UFs (changed/conflict) is never settled this way.
    const months=[...t.months].reverse(),temporalUf=months.find(m=>m.uf.status==='single')?.uf.value??null,contested=months.some(m=>m.uf.status==='changed'||m.uf.status==='conflict');
    const eventUfs=new Set(t.events.filter(e=>e.original.idLegislatura===temporal.scope.legislature).map(e=>e.original.siglaUf)),only=eventUfs.size===1?[...eventUfs][0]:null;
    const fallback=temporalUf===null&&!contested&&only&&UFS.has(only)?only:null,uf=temporalUf??fallback,confirmed=months.find(m=>m.year===year&&m.party.status==='single')?.party.value??null,partyContested=months.some(m=>m.year===year&&(m.party.status==='changed'||m.party.status==='conflict')),eventParty=confirmed!==null?null:partyContested?{value:null,note:'mês do ano com partido em disputa'}:partyFromEvents(t.events,temporal.scope.legislature,periodStart,periodEnd),party=confirmed??eventParty?.value??null;
    return {id,name:h.profile.name,photo:h.profile.photo,sourceUrl:'https://www.camara.leg.br/deputados/'+id,profileFetchedAt:h.profile.source.fetchedAt,uf,...(fallback?{ufNote:'UF dos eventos da legislatura'}:{}),party,...(eventParty?{partyNote:eventParty.note}:{})};
  });
}

// Only audited lots of one universe, all of them, each once: a missing or repeated lot would silently change the totals.
export function buildExpenseVersion(lots:ExpenseLotRun[],history:HistoryReport,now:string):Snapshot{
  if(!lots.length)throw Error('Nenhum lote informado');
  for(const l of lots){
    const reportSha=hash(canonical(l.report));
    if(l.input.schema!=='clareia.expense-lot-input.v1'||l.manifest.runId!==l.runId||l.manifest.status!=='review-required')throw Error(`Lote ${l.runId} não é uma coleta por lote concluída`);
    if(l.audit.status!=='passed'||l.audit.reportSha256!==reportSha||l.manifest.reportSha256!==reportSha)throw Error(`Lote ${l.runId} sem auditoria aprovada do mesmo relatório`);
    if(hash(canonical(l.input))!==l.manifest.inputSha256||hash(canonical(l.input.proposal))!==l.manifest.proposalSha256||l.audit.proposalSha256!==l.manifest.proposalSha256||l.report.proposalSha256!==l.manifest.proposalSha256)throw Error(`Lote ${l.runId} com seleção divergente`);
    const p=l.input.proposal,t=l.input.temporal,scope={year:p.year,months:p.months,ids:p.people.map((person:{id:number})=>person.id),legislature:t.scope.legislature};
    validateExpenseTemporal(scope,t);
    if(canonical(scope)!==canonical(l.report.scope)||canonical(scope)!==canonical(l.audit.scope)||l.audit.peopleVersion!==hash(canonical(t))||l.report.peopleVersion!==hash(canonical(t))||p.temporalSha256!==hash(canonical(t)))throw Error('Escopo ou origem do lote diverge');
    if(history.scope?.legislature!==scope.legislature||history.legislature?.id!==scope.legislature||history.legislature.start>t.scope.start||history.legislature.end<t.scope.end)throw Error('Histórico fora da legislatura');
    const expected=scope.ids.flatMap((id:number)=>scope.months.map((month:number)=>`${id}:${month}`)).sort(),actual=l.report.cells.map(c=>`${c.personId}:${c.month}`).sort();
    if(canonical(expected)!==canonical(actual)||l.audit.competences!==expected.length)throw Error('Competências incompletas ou repetidas');
    for(const c of l.report.cells)if(c.year!==scope.year||c.records.some(r=>r.year!==scope.year||r.month!==c.month||r.personId!==c.personId||!Number.isSafeInteger(r.cents)))throw Error('Registro fora da competência');
  }
  const rules=new Set(lots.map(l=>l.report.signRule??null));if(rules.size>1)throw Error('Lotes com regras de sinal diferentes no mesmo conjunto');
  const first=lots[0].input.proposal,same=(key:string)=>lots.every(l=>canonical(l.input.proposal[key])===canonical(first[key]));
  if(!['year','months','lotSize','lots','universeSize','universeSha256','temporalSha256','crosscheckSha256'].every(same))throw Error('Lotes de universos ou versões diferentes');
  const numbers=lots.map(l=>l.input.proposal.lot).sort((a:number,b:number)=>a-b);
  if(canonical(numbers)!==canonical(Array.from({length:first.lots},(_,i)=>i)))throw Error(`Lotes incompletos ou repetidos: ${numbers.join(', ')} de ${first.lots}`);
  const ordered=[...lots].sort((a,b)=>a.input.proposal.lot-b.input.proposal.lot),ids=ordered.flatMap(l=>l.report.scope.ids);
  if(new Set(ids).size!==ids.length||ids.length!==first.universeSize||hash(canonical([...ids].sort((a,b)=>a-b)))!==first.universeSha256)throw Error('Pessoas dos lotes não formam o universo declarado');
  const temporal=ordered[0].input.temporal;
  if(hash(canonical(temporal))!==first.temporalSha256||temporal.historySha256!==hash(canonical(history)))throw Error('Histórico de pessoas diverge do usado na coleta');
  const signRule=ordered[0].report.signRule;let restoredCount=0;
  const records:Expense[]=[],heldMonths:Record<string,number>={},heldCompetences:{personId:number;month:number;reasons:string[]}[]=[],duplicateCompetences:{personId:number;month:number;reason:DuplicateReason}[]=[];let cellTotal=0n,fixCount=0,fixDelta=0n,apiSignCount=0;
  for(const l of ordered)for(const c of l.report.cells){
    if(c.status==='complete'||c.status==='no-expenses-confirmed'){
      if(c.status==='no-expenses-confirmed'&&c.records.length)throw Error('Célula sem despesas com registros');
      if(c.totalCents===null||!Number.isSafeInteger(c.totalCents)||c.records.reduce((n,r)=>n+BigInt(r.cents),0n)!==BigInt(c.totalCents))throw Error('Soma diverge das células auditadas');
      if(signRule&&c.status==='complete'){const n=c.diagnostics?.sourceSignRestored;if(!Number.isInteger(n)||n!<0||n!>c.records.length)throw Error('Contagem de sinal restaurado ausente ou inválida');restoredCount+=n!;}
      const fixed=c.records.map(fixSign);records.push(...fixed);cellTotal+=BigInt(c.totalCents??0);apiSignCount+=c.diagnostics?.apiSignCorrected??0;for(const r of fixed)if(r.sourceCents!==undefined){fixCount++;fixDelta+=BigInt(r.cents-r.sourceCents);}
      if(c.duplicateReason)duplicateCompetences.push({personId:c.personId,month:c.month,reason:c.duplicateReason});
    }else if(c.status==='held-review'||c.status==='source-failure'){if(c.records.length)throw Error('Célula retida com registros');heldMonths[c.personId]=(heldMonths[c.personId]??0)+1;heldCompetences.push({personId:c.personId,month:c.month,reasons:[...c.reasons].sort()});}
    else throw Error('Situação de célula desconhecida');
  }
  const total=records.reduce((n,r)=>n+BigInt(r.cents),0n);
  if(total!==cellTotal+fixDelta||!Number.isSafeInteger(Number(total)))throw Error('Soma dos registros diverge das células auditadas');
  const people=peopleOf(ids,history,temporal,first.year,first.months);
  const collectedAt=ordered.map(l=>l.report.createdAt).sort().at(-1)!;
  const body={metric:'camara.ceap.valor-liquido-uniao-fontes.v1',scope:{year:first.year,months:first.months,ids,legislature:temporal.scope.legislature},people,records,collectedAt,publishedAt:now,pages:[],
    validation:{sourceKind:'annual-api-union',stablePasses:2,recordCount:records.length,totalCents:Number(total),independentTotalCents:String(cellTotal+fixDelta),signFix:{count:fixCount,deltaCents:Number(fixDelta)},...(apiSignCount?{apiSignFix:{count:apiSignCount}}:{}),...(signRule?{sourceSignRestore:{rule:signRule,months:[...first.months],count:restoredCount}}:{}),duplicatePolicy:'Documento não é chave. Ocorrências do CSV preservadas; linhas repetidas são publicadas, como a Câmara as conta, e sinalizadas como possível duplicidade.',limitations:['Competências retidas para revisão ficam fora dos totais e são indicadas por deputado.'],heldMonths,heldCompetences:heldCompetences.sort((a,b)=>a.personId-b.personId||a.month-b.month),duplicateCompetences:duplicateCompetences.sort((a,b)=>a.personId-b.personId||a.month-b.month),lots:ordered.map(l=>({runId:l.runId,lot:l.input.proposal.lot,reportSha256:l.manifest.reportSha256,contentSha256:l.report.contentSha256,auditCheckedAt:l.audit.checkedAt}))}};
  return {...body,id:snapshotId(body)};
}
export type ExpenseSet={lots:ExpenseLotRun[];history:HistoryReport};
// One year from two collections: the update replaces its months entirely and may add the next ones. Each set passes every check on its own first.
export function mergeExpenseVersions(base:ExpenseSet,update:ExpenseSet&{months:number[]},now:string):Snapshot{
  const old=buildExpenseVersion(base.lots,base.history,now),next=buildExpenseVersion(update.lots,update.history,now),year=old.scope.year,replaced=new Set(update.months);
  if(next.scope.year!==year||next.scope.legislature!==old.scope.legislature)throw Error('A atualização é de outro ano ou legislatura');
  if(canonical([...next.scope.months].sort((a,b)=>a-b))!==canonical(update.months))throw Error('Os lotes da atualização não cobrem exatamente os meses configurados');
  if(old.validation.sourceSignRestore)throw Error('A base não pode ter a regra de sinal');
  if([...base.lots,...update.lots].some((l,i,all)=>all.findIndex(o=>o.runId===l.runId)!==i))throw Error('Execução repetida entre a base e a atualização');
  const months=[...new Set([...old.scope.months,...update.months])].sort((a,b)=>a-b);
  if(months.some((m,i)=>i>0&&m!==months[i-1]+1))throw Error('Os meses publicados não ficam contíguos');
  const temporal=update.lots[0].input.temporal,baseIds=new Set(old.scope.ids),spent=new Set(next.records.map(r=>r.personId)),doubt=new Set(next.validation.heldCompetences!.map(h=>h.personId));
  // The first event that says something about the mandate. Without one, nothing proves that the person was still out of office.
  const beforeMandate=(id:number,month:number)=>{
    const person=temporal.people.find(p=>p.id===id),first=person?.events.filter(e=>e.original.situacao?.trim()&&e.time).map(e=>e.time!.slice(0,10)).sort()[0],exercise=person?.months.find(m=>m.year===year&&m.month===month)?.exercise;
    return first!==undefined&&first>new Date(Date.UTC(year,month,0)).toISOString().slice(0,10)&&(exercise==='unknown'||exercise==='outside');
  };
  // Someone who took office after the published months has nothing in them: the person enters with the month of the mandate, not as months under review.
  const later=(id:number)=>!baseIds.has(id)&&!spent.has(id)&&!doubt.has(id)&&months.every(month=>beforeMandate(id,month));
  const updateIds=new Set(next.scope.ids.filter(id=>!later(id))),ids=[...new Set([...baseIds,...updateIds])].sort((a,b)=>a-b);
  validateExpenseTemporal({year,months,ids,legislature:old.scope.legislature},temporal);
  const key=(x:{personId:number;month:number})=>x.personId+':'+x.month,kept=(x:{month:number})=>!replaced.has(x.month);
  const records=[...old.records.filter(kept),...next.records];
  if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('Identificador de ocorrência repetido entre as coletas');
  const heldCompetences=[...old.validation.heldCompetences!.filter(kept),...next.validation.heldCompetences!];
  // A competence its own set never collected is either outside the mandate or shown as not covered; it never turns into a confirmed zero.
  const had=new Set(old.records.map(key)),wasHeld=new Map(old.validation.heldCompetences!.map(h=>[key(h),h]));
  for(const personId of ids)for(const month of months){
    if((replaced.has(month)?updateIds:baseIds).has(personId))continue;
    const at={personId,month};
    if(had.has(key(at)))throw Error(`A pessoa ${personId} ficaria sem a competência ${month}, que já tem despesas publicadas`);
    const held=wasHeld.get(key(at)),exercise=temporal.people.find(p=>p.id===personId)!.months.find(m=>m.year===year&&m.month===month)!.exercise;
    if(held)heldCompetences.push(held);else if(exercise!=='outside'&&(baseIds.has(personId)||!beforeMandate(personId,month)))heldCompetences.push({...at,reasons:['month-not-collected']});
  }
  const cells=[...base.lots.flatMap(l=>l.report.cells).filter(kept),...update.lots.flatMap(l=>l.report.cells)].filter(c=>c.status==='complete'||c.status==='no-expenses-confirmed');
  let fixCount=0,fixDelta=0n;for(const r of records)if(r.sourceCents!==undefined){fixCount++;fixDelta+=BigInt(r.cents-r.sourceCents);}
  const total=records.reduce((n,r)=>n+BigInt(r.cents),0n),cellTotal=cells.reduce((n,c)=>n+BigInt(c.totalCents!),0n),apiSignCount=cells.reduce((n,c)=>n+(c.diagnostics?.apiSignCorrected??0),0);
  if(total!==cellTotal+fixDelta||!Number.isSafeInteger(Number(total)))throw Error('Soma dos registros diverge das células auditadas');
  const heldMonths:Record<string,number>={};for(const h of heldCompetences)heldMonths[h.personId]=(heldMonths[h.personId]??0)+1;
  const byCompetence=(a:{personId:number;month:number},b:{personId:number;month:number})=>a.personId-b.personId||a.month-b.month;
  const restored=next.validation.sourceSignRestore,{apiSignFix:_a,...validation}=old.validation,{id:_id,...rest}=old;
  const body={...rest,scope:{...old.scope,months,ids},people:peopleOf(ids,update.history,temporal,year,months),records,collectedAt:[old.collectedAt,next.collectedAt].sort().at(-1)!,
    validation:{...validation,recordCount:records.length,totalCents:Number(total),independentTotalCents:String(cellTotal+fixDelta),signFix:{count:fixCount,deltaCents:Number(fixDelta)},...(apiSignCount?{apiSignFix:{count:apiSignCount}}:{}),...(restored?{sourceSignRestore:restored}:{}),heldMonths,heldCompetences:heldCompetences.sort(byCompetence),
      duplicateCompetences:[...old.validation.duplicateCompetences!.filter(kept),...next.validation.duplicateCompetences!].sort(byCompetence),lots:[...old.validation.lots!,...next.validation.lots!]}};
  return {...body,id:snapshotId(body)};
}
// Re-reads what the database now holds; the lot audits already re-derived every competence from the sealed originals.
export async function auditExpenseVersion(db:DB,version:Snapshot,baseLots:ExpenseLotRun[],update?:{lots:ExpenseLotRun[];months:number[]}){
  const lots=[...baseLots,...update?.lots??[]];
  const stored=await readPublication(db,version.id),failures:string[]=[];
  if(!stored)failures.push('not-stored');
  else{
    if(snapshotId(stored)!==version.id)failures.push('content-id');
    if(stored.records.length!==version.validation.recordCount)failures.push('record-count');
    if(String(stored.records.reduce((n,r)=>n+BigInt(r.cents),0n))!==version.validation.independentTotalCents)failures.push('total');
    // The sign rule is written again here on purpose: a bug in fixSign must not pass its own check.
    const cells=[...baseLots.flatMap(l=>l.report.cells).filter(c=>!update?.months.includes(c.month)),...(update?.lots??[]).flatMap(l=>l.report.cells)].filter(c=>c.status==='complete'||c.status==='no-expenses-confirmed'),allowed=['COMPLEMENTAÇÃO DO AUXÍLIO-MORADIA','PASSAGEM AÉREA - MISSÃO OFICIAL'];
    let source=0n,count=0,delta=0n,bad=false;
    for(const r of stored.records){
      const d=r.documentCents,shape=d!==null&&d>0&&r.disallowedCents===null&&!r.financialBasis;
      if(r.sourceCents===undefined){source+=BigInt(r.cents);if(shape&&r.cents===-d)bad=true;}
      else{source+=BigInt(r.sourceCents);count++;delta+=BigInt(r.cents-r.sourceCents);if(!shape||r.sourceCents!==-d||r.cents!==d||r.note!==SIGN_NOTE||!allowed.includes(r.category))bad=true;}
    }
    const fix=version.validation.signFix;
    if(source!==cells.reduce((n,c)=>n+BigInt(c.totalCents??0),0n))failures.push('audited-total');
    if(bad||count!==fix?.count||Number(delta)!==fix?.deltaCents)failures.push('sign-correction');
    if(cells.reduce((n,c)=>n+(c.diagnostics?.apiSignCorrected??0),0)!==(version.validation.apiSignFix?.count??0))failures.push('api-sign-count');
    const signed=(update?.lots??baseLots).filter(l=>l.report.signRule),restore=version.validation.sourceSignRestore;
    if(signed.length){
      const rows=signed.flatMap(l=>l.report.cells).filter(c=>c.status==='complete'),months=[...new Set(signed.flatMap(l=>l.report.scope.months))].sort((a,b)=>a-b);
      if(!restore||signed.some(l=>l.report.signRule!==restore.rule)||canonical(restore.months)!==canonical(months)||rows.reduce((n,c)=>n+(c.diagnostics?.sourceSignRestored??0),0)!==restore.count)failures.push('source-sign-count');
    }else if(restore)failures.push('source-sign-count');
    if(update){
      // Every stored record sits in a competence the right collection approved, and each competence keeps its own total.
      const sums=new Map<string,bigint>();for(const r of stored.records)sums.set(r.personId+':'+r.month,(sums.get(r.personId+':'+r.month)??0n)+BigInt(r.sourceCents??r.cents));
      const approved=new Map(cells.map(c=>[c.personId+':'+c.month,BigInt(c.totalCents??0)]));
      if([...sums].some(([k,v])=>approved.get(k)!==v)||[...approved].some(([k,v])=>(sums.get(k)??0n)!==v))failures.push('competence-total');
      const right=[...baseLots.flatMap(l=>l.report.cells).filter(c=>!update.months.includes(c.month)),...update.lots.flatMap(l=>l.report.cells)],open=right.filter(c=>c.status!=='complete'&&c.status!=='no-expenses-confirmed'),scope=new Set(stored.scope.ids),held=new Set(stored.validation.heldCompetences?.map(h=>h.personId+':'+h.month));
      const due=[...baseLots.flatMap(l=>l.report.scope.ids),...open.map(c=>c.personId),...right.filter(c=>c.records.length).map(c=>c.personId)],published=[...new Set([...baseLots.flatMap(l=>l.report.scope.months),...update.months])].sort((a,b)=>a-b);
      if(due.some(id=>!scope.has(id))||canonical(stored.scope.months)!==canonical(published))failures.push('scope');
      if(open.some(c=>!held.has(c.personId+':'+c.month)))failures.push('held-competences');
    }
  }
  return {checkedAt:new Date().toISOString(),status:failures.length?'failed' as const:'passed' as const,failures,lots:lots.length,competences:lots.reduce((n,l)=>n+l.audit.competences,0),selected:version.records.length};
}
