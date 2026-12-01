import {parse} from 'csv-parse/sync';
import {unzipSync} from 'fflate';
import {z} from 'zod';
import {validCpf} from './cpf-scan.ts';
import {canonical,hash} from './model.ts';

export const PATRIMONY_YEARS=[2006,2010,2014,2018,2022,2026] as const;
const electionYear=z.literal(PATRIMONY_YEARS);
export type ElectionYear=z.infer<typeof electionYear>;
export const chamberSource='https://dadosabertos.camara.leg.br/arquivos/deputados/csv/deputados.csv';
export const tseSource=(year:ElectionYear,kind:'consulta_cand'|'bem_candidato')=>`https://cdn.tse.jus.br/estatistica/sead/odsele/${kind}/${kind}_${year}.zip`;
const sourceSchema=z.object({url:z.url(),sha256:z.string().regex(/^[a-f0-9]{64}$/),bytes:z.int().positive()});
const identityMethod=z.enum(['cpf','nome-data']);
const declaration=z.discriminatedUnion('status',[
  z.object({deputyId:z.int().positive(),method:identityMethod,status:z.literal('declarado'),totalCents:z.int().nonnegative(),items:z.int().positive()}).strict(),
  z.object({deputyId:z.int().positive(),method:identityMethod,status:z.enum(['sem-bens-publicados','retido'])}).strict(),
]);
const reportSchema=z.object({
  schema:z.literal('clareia.patrimonio.v1'),
  chamber:sourceSchema.strict(),
  elections:z.array(z.object({year:electionYear,candidates:sourceSchema.strict(),assets:sourceSchema.strict(),declarations:z.array(declaration)}).strict()).min(1),
}).strict();
const auditSchema=z.object({
  schema:z.literal('clareia.patrimonio-audit.v1'),status:z.enum(['passed','failed']),
  collectedAt:z.iso.datetime(),checkedAt:z.iso.datetime(),reportSha256:z.string().regex(/^[a-f0-9]{64}$/),
  secondCaptureSha256:z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const reviewReason=z.enum(['candidatura-repetida','cpf-repetido','nome-data-repetido','nascimento-divergente','cpf-divergente','mais-de-uma-candidatura','bens-fora-do-formato']);
// Strict on purpose: the review list names a deputy, a year and a reason, never a CPF, a name or an asset description.
const reviewSchema=z.object({
  schema:z.literal('clareia.patrimonio-review.v1'),
  counts:z.partialRecord(reviewReason,z.int().positive()),
  items:z.array(z.object({deputyId:z.int().positive().nullable(),year:electionYear,reason:reviewReason}).strict()),
}).strict();
export type PatrimonyReport=z.infer<typeof reportSchema>;
export type PatrimonyReviewItem=z.infer<typeof reviewSchema>['items'][number];
// The deputies on the site ran for federal deputy in the latest finished election, seated or as substitutes, so nearly all must link to a candidacy in it.
// A lower share points to a changed source or a broken link rule, not to real absences; 0.8 leaves room for held and ambiguous links.
export const PATRIMONY_MIN_MATCHED_SHARE=0.8;
type Declaration=z.infer<typeof declaration>;
type PublishedDeclaration={year:ElectionYear}&(
  {status:'declarado';totalCents:number;items:number}|{status:'sem-bens-publicados'|'retido'}
);
type CsvRow=Record<string,string>;
type Identity={cpf:string|null;nameDate:string|null;birthDate:string|null};
type DeputyIdentity=Identity&{id:number};
type Candidate=Identity&{key:string};
const decimal=/^\d+(?:,\d{1,2})?$/;
const deputyUri=/^https?:\/\/dadosabertos\.camara\.leg\.br\/api\/v2\/deputados\/([1-9]\d*)$/;
const birthIso=/^\d{4}-\d{2}-\d{2}$/;
const digits=/^[1-9]\d*$/;

// Project the required columns at the CSV boundary. Parser diagnostics can contain private source rows.
function readCsv<T>(bytes:Uint8Array,encoding:string,columns:string[],project:(row:CsvRow)=>T|null):T[]{
  try{
    return parse(new TextDecoder(encoding,{fatal:true}).decode(bytes),{
      delimiter:';',bom:true,skip_empty_lines:true,
      columns:(headers:string[])=>{
        if(new Set(headers).size!==headers.length||columns.some(column=>!headers.includes(column)))throw Error();
        return headers.map(column=>columns.includes(column)?column:false);
      },
      on_record:project,
    });
  }catch{throw new Error('CSV de patrimônio incompatível com o contrato da fonte');}
}

function identity(name:string,birth:string,cpf:string):Identity{
  const date=birth.trim().replace(/^(\d{2})\/(\d{2})\/(\d{4})$/,'$3-$2-$1');
  const parsed=birthIso.test(date)?new Date(date):null;
  const birthDate=parsed&&Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===date?date:null;
  const civilName=name.trim().normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/g,' ').toUpperCase();
  const number=cpf.trim().replace(/^([0-9]{3})\.([0-9]{3})\.([0-9]{3})-([0-9]{2})$/,'$1$2$3$4');
  return {cpf:validCpf(number)?number:null,nameDate:civilName.includes(' ')&&birthDate?`${civilName}|${birthDate}`:null,birthDate};
}

function indexBy<T extends Identity>(entries:T[],field:'cpf'|'nameDate'):Map<string,T|null>{
  const index=new Map<string,T|null>();
  for(const entry of entries){
    const key=entry[field];
    if(key)index.set(key,index.has(key)?null:entry);
  }
  return index;
}

export function chamberIdentities(bytes:Uint8Array):DeputyIdentity[]{
  const deputies=readCsv(bytes,'utf-8',['uri','nomeCivil','dataNascimento','cpf'],row=>{
    const id=Number(deputyUri.exec(row.uri)?.[1]);
    return Number.isSafeInteger(id)?{id,...identity(row.nomeCivil,row.dataNascimento,row.cpf)}:null;
  });
  if(new Set(deputies.map(deputy=>deputy.id)).size!==deputies.length)throw new Error('Cadastro da Câmara repete um identificador de deputado');
  return deputies;
}

const candidateKey=(row:CsvRow)=>`${row.CD_ELEICAO}:${row.SG_UF}:${row.SQ_CANDIDATO}`;
const sharedColumns=['ANO_ELEICAO','CD_ELEICAO','SG_UF','SQ_CANDIDATO'];
const validKey=(row:CsvRow)=>digits.test(row.CD_ELEICAO)&&/^[A-Z]{2}$/.test(row.SG_UF)&&digits.test(row.SQ_CANDIDATO);
export function deriveDeclarations(year:ElectionYear,deputies:DeputyIdentity[],candidatesCsv:Uint8Array,assetsCsv:Uint8Array,review:PatrimonyReviewItem[]=[]):Declaration[]{
  const candidates=readCsv<Candidate>(candidatesCsv,'windows-1252',[...sharedColumns,'CD_CARGO','NR_TURNO','NM_CANDIDATO','DT_NASCIMENTO','NR_CPF_CANDIDATO'],row=>{
    if(Number(row.ANO_ELEICAO)!==year||row.CD_CARGO!=='6'||row.NR_TURNO!=='1')return null;
    if(!validKey(row))throw Error();
    return {key:candidateKey(row),...identity(row.NM_CANDIDATO,row.DT_NASCIMENTO,row.NR_CPF_CANDIDATO)};
  });
  if(!candidates.length||!deputies.length)throw new Error('Cadastro oficial de patrimônio vazio');
  const cpfDeputies=indexBy(deputies,'cpf'),nameDeputies=indexBy(deputies,'nameDate');
  const cpfCandidates=indexBy(candidates,'cpf'),nameCandidates=indexBy(candidates,'nameDate');
  const keyCounts=new Map<string,number>();
  for(const c of candidates)keyCounts.set(c.key,(keyCounts.get(c.key)??0)+1);
  const matches=new Map<string,{deputyId:number;method:'cpf'|'nome-data'}>();
  const hold=(deputyId:number|null,reason:PatrimonyReviewItem['reason'])=>{review.push({deputyId,year,reason});};
  // A deputy whose candidacy is held shows "Declaração em revisão", never "sem candidatura".
  const held=new Map<number,'cpf'|'nome-data'>();
  for(const c of candidates){
    // undefined: no deputy has this key; null: more than one deputy shares it.
    const byCpf=c.cpf?cpfDeputies.get(c.cpf):undefined,byName=c.nameDate?nameDeputies.get(c.nameDate):undefined;
    if(byCpf===undefined&&byName===undefined)continue;
    const id=(byCpf??byName)?.id??null;
    if(keyCounts.get(c.key)!==1)hold(id,'candidatura-repetida');
    else if(byCpf===null||c.cpf&&cpfCandidates.get(c.cpf)!==c)hold(id,'cpf-repetido');
    // A second candidate with the same name and birth date holds the link even when this row matches a deputy by CPF.
    else if(c.nameDate&&nameCandidates.get(c.nameDate)!==c)hold(id,'nome-data-repetido');
    else if(byCpf){
      if(c.birthDate&&byCpf.birthDate&&c.birthDate!==byCpf.birthDate)hold(id,'nascimento-divergente');
      else matches.set(c.key,{deputyId:byCpf.id,method:'cpf'});
    }
    else if(!byName)hold(null,'nome-data-repetido');
    else if(c.cpf&&byName.cpf)hold(id,'cpf-divergente');
    else matches.set(c.key,{deputyId:byName.id,method:'nome-data'});
    if(id!==null&&!matches.has(c.key))held.set(id,byCpf?'cpf':'nome-data');
  }
  const counts=new Map<number,number>();
  for(const {deputyId} of matches.values())counts.set(deputyId,(counts.get(deputyId)??0)+1);
  const sums=new Map<string,{items:Set<string>;total:bigint;invalid:boolean}>();
  // The 2006 and 2010 exports use the older name for the asset sequence field.
  const orderColumn=year<=2010?'NR_ORDEM_CANDIDATO':'NR_ORDEM_BEM_CANDIDATO';
  let assetRows=0;
  readCsv(assetsCsv,'windows-1252',[...sharedColumns,orderColumn,'VR_BEM_CANDIDATO'],row=>{
    if(Number(row.ANO_ELEICAO)!==year)return null;
    assetRows++;
    const key=candidateKey(row);
    if(!matches.has(key))return null;
    const sum=sums.get(key)??{items:new Set<string>(),total:0n,invalid:false};
    sums.set(key,sum);
    const order=row[orderColumn].trim(),value=row.VR_BEM_CANDIDATO.trim();
    if(!digits.test(order)||sum.items.has(order)||!decimal.test(value)){sum.invalid=true;return null;}
    const [whole,fraction='']=value.split(',');
    sum.total+=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
    sum.items.add(order);
    return null;
  });
  if(!assetRows||!matches.size)throw new Error('Arquivos do TSE sem bens ou vínculos verificáveis para o ano');
  const declarations=[...matches].flatMap<Declaration>(([key,match])=>{
    if(counts.get(match.deputyId)!==1){hold(match.deputyId,'mais-de-uma-candidatura');held.set(match.deputyId,match.method);return [];}
    const sum=sums.get(key);
    if(!sum)return [{...match,status:'sem-bens-publicados'}];
    if(sum.invalid||sum.total>BigInt(Number.MAX_SAFE_INTEGER)){hold(match.deputyId,'bens-fora-do-formato');return [{...match,status:'retido'}];}
    return [{...match,status:'declarado',totalCents:Number(sum.total),items:sum.items.size}];
  });
  const published=new Set(declarations.map(d=>d.deputyId));
  for(const [deputyId,method] of held)if(!published.has(deputyId))declarations.push({deputyId,method,status:'retido'});
  return declarations.sort((a,b)=>a.deputyId-b.deputyId);
}

export function tseNationalCsv(zip:Uint8Array,kind:string,year:ElectionYear):Uint8Array{
  const name=`${kind}_${year}_BRASIL.csv`.toLowerCase();
  const files=Object.values(unzipSync(zip,{filter:file=>file.name.toLowerCase()===name&&file.originalSize<512*1024*1024}));
  if(files.length!==1)throw new Error('Arquivo nacional do TSE ausente ou incompatível');
  return files[0];
}

export function patrimonyReview(items:PatrimonyReviewItem[]){
  const counts:Partial<Record<PatrimonyReviewItem['reason'],number>>={};
  for(const {reason} of items)counts[reason]=(counts[reason]??0)+1;
  return reviewSchema.parse({schema:'clareia.patrimonio-review.v1',counts,items});
}

export const sourceDigest=(url:string,bytes:Uint8Array)=>({url,sha256:hash(bytes),bytes:bytes.length});
export const capturePatrimonyAudit=(first:PatrimonyReport,second:PatrimonyReport,collectedAt:string,checkedAt:string)=>{
  const reportSha256=hash(canonical(first)),secondCaptureSha256=hash(canonical(second));
  return auditSchema.parse({schema:'clareia.patrimonio-audit.v1',status:reportSha256===secondCaptureSha256?'passed':'failed',collectedAt,checkedAt,reportSha256,secondCaptureSha256});
};

export function buildPatrimonyPublication(raw:unknown,rawAudit:unknown,deputyIds:readonly number[]){
  const report=reportSchema.parse(raw),audit=auditSchema.parse(rawAudit);
  if(audit.status!=='passed'||audit.reportSha256!==audit.secondCaptureSha256||audit.reportSha256!==hash(canonical(report))||Date.parse(audit.checkedAt)<Date.parse(audit.collectedAt))throw new Error('Patrimônio sem auditoria aprovada para esta captura');
  if(report.chamber.url!==chamberSource||new Set(report.elections.map(e=>e.year)).size!==report.elections.length)throw new Error('Fontes ou anos de patrimônio incompatíveis');
  const known=new Set(deputyIds),deputies:Record<number,PublishedDeclaration[]>={};
  const elections=[...report.elections].sort((a,b)=>b.year-a.year).map(e=>{
    if(e.candidates.url!==tseSource(e.year,'consulta_cand')||e.assets.url!==tseSource(e.year,'bem_candidato')||new Set(e.declarations.map(x=>x.deputyId)).size!==e.declarations.length)throw new Error('Declarações duplicadas ou fonte incompatível');
    const rows=e.declarations.filter(d=>known.has(d.deputyId));
    for(const {deputyId,method,...row} of rows)(deputies[deputyId]??=[]).push({year:e.year,...row});
    return {year:e.year,source:`https://dadosabertos.tse.jus.br/dataset/candidatos-${e.year}`,matched:rows.length,declared:rows.filter(row=>row.status==='declarado').length,deputies:known.size};
  });
  // The files of an election held in the capture year still change, so the floor reads the latest election before it.
  const latest=report.elections.filter(e=>e.year<new Date(audit.collectedAt).getUTCFullYear()).sort((a,b)=>b.year-a.year)[0];
  if(!latest)throw new Error('Patrimônio sem eleição concluída para medir a cobertura');
  // A held declaration is not a link: a rule that holds every deputy must not pass the floor.
  const linked=latest.declarations.filter(d=>known.has(d.deputyId)&&d.status!=='retido').length;
  if(linked<PATRIMONY_MIN_MATCHED_SHARE*known.size)throw new Error(`Patrimônio abaixo da cobertura mínima: ${linked} de ${known.size} deputados com candidatura vinculada em ${latest.year}; o mínimo é ${PATRIMONY_MIN_MATCHED_SHARE*100}%`);
  return {schema:'clareia.patrimonio-site.v1',version:audit.reportSha256,collectedAt:audit.collectedAt,checkedAt:audit.checkedAt,elections,deputies};
}
