import fs from 'node:fs/promises';
import path from 'node:path';
import {PATRIMONY_YEARS,capturePatrimonyAudit,chamberIdentities,chamberSource,deriveDeclarations,sourceDigest,tseNationalCsv,tseSource} from '../src/patrimony.ts';
import type {PatrimonyReport} from '../src/patrimony.ts';

const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--help'){
  console.log(`npm run collect:patrimony -- --run NOME [--data-root data]\nConfere duas capturas da Câmara e do TSE (${PATRIMONY_YEARS.join(', ')}) e salva apenas os totais e a auditoria.`);
  process.exit(0);
}
const options=new Map<string,string>();
for(let i=0;i<args.length;i+=2){
  const [key,value]=args.slice(i,i+2);
  if(!['--run','--data-root'].includes(key)||!value||value.startsWith('--')||options.has(key))throw new Error('Argumento inválido');
  options.set(key,value);
}
const run=options.get('--run');
if(!run||!(/^[a-zA-Z0-9-]{1,80}$/).test(run))throw new Error('Informe --run com letras, números ou hífen');
const root=path.resolve(options.get('--data-root')??'data','private','patrimony');
const dir=path.join(root,run);
const download=async(url:string)=>{
  const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(120_000)});
  if(!response.ok)throw new Error(`Fonte oficial indisponível: ${url} (${response.status})`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!bytes.length||bytes.length>192*1024*1024)throw new Error(`Tamanho inesperado da fonte oficial: ${url}`);
  return bytes;
};
async function capture():Promise<PatrimonyReport>{
  const chamberBytes=await download(chamberSource),chamber=sourceDigest(chamberSource,chamberBytes),deputies=chamberIdentities(chamberBytes);
  const elections:PatrimonyReport['elections']=[];
  for(const year of PATRIMONY_YEARS){
    const candidatesUrl=tseSource(year,'consulta_cand'),assetsUrl=tseSource(year,'bem_candidato');
    const [candidatesZip,assetsZip]=await Promise.all([download(candidatesUrl),download(assetsUrl)]);
    const candidates=tseNationalCsv(candidatesZip,'consulta_cand',year),assets=tseNationalCsv(assetsZip,'bem_candidato',year);
    elections.push({year,candidates:sourceDigest(candidatesUrl,candidates),assets:sourceDigest(assetsUrl,assets),declarations:deriveDeclarations(year,deputies,candidates,assets)});
  }
  return {schema:'clareia.patrimonio.v1',chamber,elections};
}

const collectedAt=new Date().toISOString(),report=await capture();
const second=await capture(),audit=capturePatrimonyAudit(report,second,collectedAt,new Date().toISOString());
if(audit.status!=='passed')throw new Error('As duas capturas das fontes oficiais divergiram; a execução não pode ser publicada');
await fs.mkdir(root,{recursive:true});
await fs.mkdir(dir);
await fs.writeFile(path.join(dir,'patrimony.json'),JSON.stringify(report));
await fs.writeFile(path.join(dir,'audit.json'),JSON.stringify(audit));
console.log(JSON.stringify({run,status:audit.status,years:report.elections.map(e=>({year:e.year,matched:e.declarations.length,declared:e.declarations.filter(d=>d.status==='declarado').length,held:e.declarations.filter(d=>d.status==='retido').length}))}));
