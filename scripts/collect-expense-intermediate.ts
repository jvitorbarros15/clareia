import {parseExpensePeriodArgs} from '../src/expense-period.ts';
import {lock as acquireLock} from '../src/lock.ts';
import fs from 'node:fs/promises';
import path from 'node:path';
import {canonical,hash} from '../src/model.ts';
import {PeopleCapture} from '../src/people-discovery.ts';
import {readAuditedPeopleDiscovery,readLocalPeopleKey} from '../src/people-history.ts';
import {proposeIntermediate} from '../src/people-intermediate.ts';
import {collectExpenseBatch} from '../src/expense-intermediate.ts';
import {LOT_SIZE,lotProposal} from '../src/expense-lots.ts';
import {vaultKey} from '../src/vault.ts';
import {signRuleAllowed} from '../src/expense-sign-restore.ts';

const args=process.argv.slice(2),value=(flag:string)=>{const i=args.indexOf(flag);return i<0?'':args[i+1];};
if(args.includes('--help')){console.log('npm run collect:expenses:intermediate -- --local --selection-run ID --run ID [--lot N [--lot-size 50] [--year YYYY --months 1,2,...]] [--offline] [--portal] [--restore-sign] [--workers 1|2|3]\n--lot coleta um lote do universo anual (default 2025, meses 1-12; apenas meses encerrados) (todos com exercício ou despesa no ano) em vez da amostra intermediária.\nCaptura financeira intermediária cifrada, sem publicação. --portal confere o relatório oficial SIGEPA e permanece ativo nas retomadas. --offline não consulta a rede. --restore-sign (só com --lot, outubro a dezembro de 2026) corrige o sinal invertido pela Câmara, permanece ativo nas retomadas e, numa execução já existente, só pode ser ligado com --offline.');process.exit(0);}
for(let i=0;i<args.length;i++){if(['--local','--offline','--portal','--restore-sign'].includes(args[i]))continue;if(['--selection-run','--run','--workers','--lot','--lot-size','--year','--months'].includes(args[i])&&args[i+1]&&!args[i+1].startsWith('--')){i++;continue;}throw Error('Argumento inválido');}
const period=parseExpensePeriodArgs(args);
if(args.includes('--restore-sign')&&(!args.includes('--lot')||!signRuleAllowed(period.year,period.months)))throw Error('--restore-sign só vale com --lot, para outubro a dezembro de 2026');
if(!args.includes('--lot')&&args.some(a=>['--year','--months'].includes(a)))throw Error('--year e --months exigem --lot');
const runId=value('--run'),selectionId=value('--selection-run'),workers=Number(value('--workers')||'2'),lotMode=args.includes('--lot'),lot=Number(value('--lot')),lotSize=Number(value('--lot-size')||String(LOT_SIZE));
if(lotMode&&(!/^\d+$/.test(value('--lot'))||!Number.isInteger(lotSize)))throw Error('Lote inválido');
if(!lotMode&&args.includes('--lot-size'))throw Error('--lot-size exige --lot');
if([runId,selectionId].some(id=>!/^[a-zA-Z0-9-]{1,80}$/.test(id))||!Number.isInteger(workers)||workers<1||workers>3)throw Error('Execução inválida');
const root=path.resolve('data/private/expense-intermediate',runId),selectionRoot=path.resolve('data/private/people-legacy',selectionId);
// Reject incompatible resumes before obtaining a key or writing a lock. Recheck
// under the lock below so the read-only preflight cannot introduce a race.
const preserved=await fs.readFile(path.join(root,'run.json'),'utf8').then(JSON.parse).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return null;});
if(preserved){
  if(preserved.selectionRun!==selectionId)throw Error('Retomada incompatível com a seleção preservada');
  const input=JSON.parse(await fs.readFile(path.join(root,'input.json'),'utf8'));
  if(preserved.selectionRun!==selectionId||hash(canonical(input))!==preserved.inputSha256||(input.schema==='clareia.expense-lot-input.v1')!==lotMode||lotMode&&(input.proposal.lot!==lot||input.proposal.lotSize!==lotSize||input.proposal.year!==period.year||canonical(input.proposal.months)!==canonical(period.months)))throw Error('Retomada incompatível com a entrada preservada');
  if(args.includes('--restore-sign')&&!preserved.restoreSign&&!args.includes('--offline'))throw Error('--restore-sign numa execução existente exige --offline');
}
const key=args.includes('--local')?await readLocalPeopleKey():vaultKey();
await fs.mkdir(root,{recursive:true});const lock=await acquireLock(path.join(root,'running.lock'));
try{
  const previous=await fs.readFile(path.join(root,'run.json'),'utf8').then(JSON.parse).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return null;});
  if(previous&&previous.selectionRun!==selectionId)throw Error('Outra seleção não pode retomar esta execução');
  let input:any;
  if(previous){input=JSON.parse(await fs.readFile(path.join(root,'input.json'),'utf8'));if(hash(canonical(input))!==previous.inputSha256)throw Error('Entrada preservada diverge');if((input.schema==='clareia.expense-lot-input.v1')!==lotMode||lotMode&&(input.proposal.lot!==lot||input.proposal.lotSize!==lotSize||input.proposal.year!==period.year||canonical(input.proposal.months)!==canonical(period.months)))throw Error('Outro lote não pode retomar esta execução');}
  else{
    const selectionLock=await acquireLock(path.join(selectionRoot,'running.lock'));
    try{
      const load=async(file:string)=>JSON.parse(await fs.readFile(path.join(selectionRoot,file),'utf8'));
      const manifest=await load('run.json'),legacy=await load('legacy.json'),cross=await load('crosscheck.json'),audit=await load('crosscheck-audit.json'),history=await load('input-history.json'),temporal=await load('input-temporal.json');
      if(audit.schema!=='clareia.people-legacy-audit.v1'||audit.status!=='passed'||audit.legacySha256!==hash(canonical(legacy))||audit.crosscheckSha256!==hash(canonical(cross))||audit.historySha256!==hash(canonical(history))||audit.temporalSha256!==hash(canonical(temporal))||audit.discoverySha256!==history.discoverySha256)throw Error('Cruzamento sem auditoria correspondente');
      const discovery=await readAuditedPeopleDiscovery(manifest.discoveryRun,audit.discoverySha256);
      let proposal:any;
      if(lotMode)proposal=lotProposal(temporal,cross,discovery,period.year,lot,lotSize,period.months);
      else{proposal=await load('intermediate-proposal.json');if(canonical(proposeIntermediate(discovery,history,temporal,legacy,cross))!==canonical(proposal)||proposal.people.length<12||proposal.people.length>20||proposal.unmetCriteria.length)throw Error('Seleção intermediária incompleta ou divergente');}
      input={schema:lotMode?'clareia.expense-lot-input.v1':'clareia.expense-intermediate-input.v1',selectionRun:selectionId,proposal,temporal,originAudit:audit};
      const priorInput=await fs.readFile(path.join(root,'input.json'),'utf8').catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;return null;});
      if(priorInput&&canonical(JSON.parse(priorInput))!==canonical(input))throw Error('Entrada órfã diferente; revisar sem sobrescrever');
      if(!priorInput)await fs.writeFile(path.join(root,'input.json'),JSON.stringify(input,null,2),{flag:'wx',mode:0o600});
    }finally{await selectionLock();}
  }
  const {proposal,temporal}=input,scope={year:proposal.year,legislature:temporal.scope.legislature,ids:proposal.people.map((p:any)=>p.id),months:proposal.months};
  if(proposal.temporalSha256!==hash(canonical(temporal))||input.originAudit.temporalSha256!==proposal.temporalSha256||input.originAudit.crosscheckSha256!==proposal.crosscheckSha256)throw Error('Origem temporal diverge');
  if(previous&&(canonical(previous.scope)!==canonical(scope)||previous.proposalSha256!==hash(canonical(proposal))))throw Error('Escopo preservado diverge');
  const firstAttempt=previous?.firstAttempt??(previous?.reportSha256&&previous.metrics?{reportSha256:previous.reportSha256,metrics:previous.metrics}:undefined);
  const portalRequested=args.includes('--portal')||previous?.portalRequested===true;
  const restoreSign=args.includes('--restore-sign')||previous?.restoreSign===true;
  const manifest={runId,selectionRun:selectionId,inputSha256:hash(canonical(input)),proposalSha256:hash(canonical(proposal)),scope,portalRequested,...(restoreSign?{restoreSign}:{}),startedAt:previous?.startedAt??new Date().toISOString(),firstAttempt};
  await fs.writeFile(path.join(root,'run.json'),JSON.stringify({...manifest,status:'collecting'},null,2));
  try{
    const offline=args.includes('--offline'),capture=(pass:number)=>new PeopleCapture(path.join(root,'pass-'+pass),key,offline?async()=>new Response('',{status:404}):undefined);
    const report=await collectExpenseBatch(scope,temporal,hash(canonical(proposal)),capture(1),capture(2),{workers,portal:portalRequested,offline,restoreSign,previous:offline?await fs.readFile(path.join(root,'batch.json'),'utf8').then(JSON.parse).catch(()=>undefined):undefined,wait:offline?async()=>{}:undefined,progress:(pass,done,total)=>{if(done%12===0||done===total)console.log(`Despesas ${scope.year}: passe ${pass}, ${done}/${total} competências`);}});
    const version=hash(canonical(report)),folder=path.join(root,'reports');await fs.mkdir(folder,{recursive:true});
    await fs.writeFile(path.join(folder,version+'.batch.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(root,'batch.json'),JSON.stringify(report,null,2));
    const coverage=report.cells.reduce<Record<string,number>>((out,c)=>{out[c.status]=(out[c.status]||0)+1;return out;},{});
    await fs.writeFile(path.join(root,'run.json'),JSON.stringify({...manifest,status:'review-required',finishedAt:new Date().toISOString(),reportSha256:version,contentSha256:report.contentSha256,coverage,metrics:report.metrics,firstAttempt:firstAttempt??{reportSha256:version,metrics:report.metrics}},null,2));
    console.log(JSON.stringify({runId,people:scope.ids.length,coverage,metrics:report.metrics,publicationEligible:false},null,2));
  }catch(error){await fs.writeFile(path.join(root,'run.json'),JSON.stringify({...manifest,status:'failed'},null,2));console.error('Carga intermediária não concluída; originais cifrados preservados. Retome a mesma execução.',(error as Error).message);process.exitCode=1;}
}catch{console.error('Execução financeira recusada; confira seleção, auditorias, versões e locks.');process.exitCode=1;}
finally{await lock();}
