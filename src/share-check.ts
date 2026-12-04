import fs from 'node:fs/promises';
import path from 'node:path';

async function checkShareDir(dir:string,label:string):Promise<void>{
  const indexPath=path.join(dir,'index.json');
  let raw:unknown;
  try{raw=JSON.parse(await fs.readFile(indexPath,'utf8'));}
  catch(e){throw new Error(`Índice de imagens de compartilhamento (${label}) ausente ou inválido: ${indexPath}`,{cause:e});}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error(`Índice de imagens de compartilhamento (${label}) inválido: ${indexPath}`);
  const entries=Object.entries(raw as Record<string,unknown>);
  if(!entries.length)throw new Error(`Índice de imagens de compartilhamento (${label}) vazio: ${indexPath}`);
  const [,name]=entries[0];
  if(typeof name!=='string'||!name)throw new Error(`Primeira entrada inválida no índice de imagens de compartilhamento (${label}): ${indexPath}`);
  const jpegPath=path.join(dir,`${name}.jpg`);
  const stat=await fs.stat(jpegPath).catch(()=>null);
  if(!stat||!stat.isFile()||stat.size<=0)throw new Error(`Imagem de compartilhamento (${label}) ausente ou vazia: ${jpegPath}`);
}

export async function checkShareImages(outDir:string):Promise<void>{
  const manifestPath=path.join(outDir,'manifest.json');
  let manifest:unknown;
  try{manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));}
  catch(e){throw new Error(`manifest.json ausente ou inválido: ${manifestPath}`,{cause:e});}
  if(!manifest||typeof manifest!=='object'||Array.isArray(manifest))throw new Error(`manifest.json inválido: ${manifestPath}`);
  const {base,senators}=manifest as {base?:unknown;senators?:unknown};
  if(typeof base!=='string'||!base)throw new Error(`manifest.json sem campo base: ${manifestPath}`);
  await checkShareDir(path.join(outDir,base,'share'),'deputados');
  if(senators===true)await checkShareDir(path.join(outDir,'senadores','share'),'senadores');
}
