import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
export const ROOT=path.resolve(import.meta.dirname,'..');
export const LOCK_FILE=path.join(ROOT,'data','pilot.lock');
const run=promisify(execFile);
async function startOf(pid:number):Promise<number|null>{
  try{
    const {stdout}=process.platform==='win32'
      ?await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',`(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CreationDate.ToUniversalTime().ToString('o')`],{windowsHide:true,timeout:20_000})
      :await run('ps',['-o','lstart=','-p',String(pid)],{env:{...process.env,LC_ALL:'C'},timeout:20_000});
    const time=Date.parse(stdout.trim());return Number.isNaN(time)?null:time;
  }catch{return null;}
}
// Returns the text of a lock whose owner is provably dead, so the caller removes that lock and never one written meanwhile.
async function stale(file:string):Promise<string|null>{
  let text:string,owner:{pid?:unknown;startedAt?:unknown};
  try{text=await fs.readFile(file,'utf8');owner=JSON.parse(text);}catch{return null;}
  const pid=owner?.pid;if(!Number.isInteger(pid)||(pid as number)<=0)return null;
  try{process.kill(pid as number,0);}catch(e){if((e as NodeJS.ErrnoException).code==='ESRCH')return text;}
  // Windows hands the number of a dead process to a new one: a process that began after the lock was written never owned it.
  const locked=Date.parse(String(owner.startedAt));if(Number.isNaN(locked))return null;
  const began=await startOf(pid as number);
  // Without a start time, only a lock written before this boot is surely dead.
  return (began===null?locked<Date.now()-os.uptime()*1000-60_000:began>locked+5000)?text:null;
}
// Two starters may judge the same dead lock: only the one holding the claim removes it, so a lock written meanwhile survives.
async function remove(file:string,dead:string){
  const claim=`${file}.${createHash('sha256').update(dead).digest('hex').slice(0,16)}`;let held:fs.FileHandle;
  try{
    // A starter killed while holding the claim would block this lock for good; the claim normally lasts milliseconds.
    const left=await fs.stat(claim).catch(()=>null);if(left&&Date.now()-left.mtimeMs>60_000)await fs.unlink(claim);
    held=await fs.open(claim,'wx');
  }catch{return false;}
  try{if(await fs.readFile(file,'utf8').catch(()=>null)===dead)await fs.unlink(file).catch(()=>{});return true;}
  finally{await held.close();await fs.unlink(claim).catch(()=>{});}
}
export async function lock(file=LOCK_FILE){
  await fs.mkdir(path.dirname(file),{recursive:true});
  for(const retry of [true,false]){
    let handle:fs.FileHandle;
    try{handle=await fs.open(file,'wx');}
    catch(e){
      if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
      // A hard crash or OOM kill leaves the file behind; only a provably dead owner gives it up.
      const dead=retry?await stale(file):null;
      if(dead!==null&&await remove(file,dead))continue;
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
