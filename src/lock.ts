import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
export const ROOT=path.resolve(import.meta.dirname,'..');
export const LOCK_FILE=path.join(ROOT,'data','pilot.lock');
const run=promisify(execFile);
async function startOf(pid:number):Promise<number|null>{
  try{
    const {stdout}=process.platform==='win32'
      ?await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',`(Get-Process -Id ${pid}).StartTime.ToUniversalTime().ToString('o')`],{windowsHide:true,timeout:20_000})
      :await run('ps',['-o','lstart=','-p',String(pid)],{env:{...process.env,LC_ALL:'C'},timeout:20_000});
    const time=Date.parse(stdout.trim());return Number.isNaN(time)?null:time;
  }catch{return null;}
}
async function stale(file:string){
  let owner:{pid?:unknown;startedAt?:unknown};
  try{owner=JSON.parse(await fs.readFile(file,'utf8'));}catch{return false;}
  const pid=owner?.pid;if(!Number.isInteger(pid)||(pid as number)<=0)return false;
  try{process.kill(pid as number,0);}catch(e){if((e as NodeJS.ErrnoException).code==='ESRCH')return true;}
  // Windows hands the number of a dead process to a new one: a process that began after the lock was written never owned it.
  const locked=Date.parse(String(owner.startedAt)),began=Number.isNaN(locked)?null:await startOf(pid as number);
  return began!==null&&began>locked+5000;
}
export async function lock(file=LOCK_FILE){
  await fs.mkdir(path.dirname(file),{recursive:true});
  for(const retry of [true,false]){
    let handle:fs.FileHandle;
    try{handle=await fs.open(file,'wx');}
    catch(e){
      if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
      // A hard crash or OOM kill leaves the file behind; only a provably dead owner gives it up.
      if(retry&&await stale(file)){await fs.unlink(file).catch(()=>{});continue;}
      throw new Error(`Outra tarefa possui ${file}. Encerre o servidor/coletor antes de continuar.`);
    }
    await handle.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));
    return async()=>{try{await handle.close();}finally{await fs.unlink(file);}};
  }
  throw new Error(`Não foi possível obter ${file}.`);
}
export async function withLock<T>(task:()=>Promise<T>,file=LOCK_FILE):Promise<T>{
  const release=await lock(file);
  try{return await task();}finally{await release();}
}
