import fs from 'node:fs/promises';
import path from 'node:path';
import {jpegSize} from './prerender.ts';
import {FORMATS} from './share-facts.ts';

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

async function checkPageShares(outDir:string,section:'estado'|'votacao'):Promise<void>{
  const dir=path.join(outDir,section);
  const files=await fs.readdir(dir).catch((e:NodeJS.ErrnoException)=>{
    if(e.code==='ENOENT')return [];
    throw e;
  });
  for(const file of files.filter(name=>name.endsWith('.html'))){
    const html=await fs.readFile(path.join(dir,file),'utf8');
    const image=/<meta property="og:image" content="([^"]+)">/.exec(html)?.[1];
    if(!image)continue;
    const pathname=new URL(image).pathname,prefix=`/${section}/share/`;
    if(!pathname.startsWith(prefix))continue;
    const name=pathname.slice(prefix.length);
    if(!/^[A-Za-z0-9._-]+\.jpg$/.test(name))throw new Error(`Imagem de compartilhamento inválida em ${file}: ${pathname}`);
    for(const {suffix,width,height} of Object.values(FORMATS)){
      const jpegPath=path.join(dir,'share',`${name.slice(0,-4)}${suffix}.jpg`);
      const bytes=await fs.readFile(jpegPath).catch(()=>null),size=bytes&&jpegSize(bytes);
      if(!size||size.width!==width||size.height!==height)throw new Error(`Imagem de compartilhamento ausente ou fora do tamanho ${width}x${height}: ${jpegPath}`);
    }
  }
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
  await checkPageShares(outDir,'estado');
  await checkPageShares(outDir,'votacao');
}
