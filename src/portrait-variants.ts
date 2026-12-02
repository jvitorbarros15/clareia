import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const SMALL_WIDTH=240;
export const LARGE_WIDTH=640;
export const MAX_PIXELS=16_000_000;
const QUALITY=80;
export const ENCODER_VERSION=`webp-v1-${SMALL_WIDTH}-${LARGE_WIDTH}-q${QUALITY}`;

function jpegPixels(bytes:Buffer):number {
  if(bytes[0]!==0xff||bytes[1]!==0xd8)return 0;
  let offset=2;
  while(bytes[offset++]===0xff){
    while(bytes[offset]===0xff)offset++;
    const marker=bytes[offset++];
    if(marker===0xda||marker===0xd9||offset+2>bytes.length)return 0;
    if(marker===0x01)continue;
    const length=bytes.readUInt16BE(offset);
    if(length<2||offset+length>bytes.length)return 0;
    if(marker>=0xc0&&marker<=0xcf&&marker!==0xc4&&marker!==0xc8&&marker!==0xcc){
      return length>=8?bytes.readUInt16BE(offset+3)*bytes.readUInt16BE(offset+5):0;
    }
    offset+=length;
  }
  return 0;
}

const wasm=async(file:string)=>WebAssembly.compile(await fs.readFile(new URL(import.meta.resolve(file))));
let jpegWasm:Promise<WebAssembly.Module>;
let jpegReady:Promise<void>|undefined;
let resizeReady:Promise<unknown>;
let webpReady:ReturnType<typeof import('@jsquash/webp/codec/enc/webp_enc.js').default>;

async function decode(bytes:ArrayBuffer,jpeg:string):Promise<ImageData|null>{
  const {default:decodeJpeg,init}=await import('@jsquash/jpeg/decode.js');
  jpegWasm??=wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm');
  const ready=jpegReady??=jpegWasm.then(module=>init(module));
  await ready;
  try{return await decodeJpeg(bytes);}
  catch(err){
    // A fatal JPEG error can exit the WASM decoder before it releases its allocations.
    if(jpegReady===ready)jpegReady=undefined;
    console.warn(`Retrato WebP ignorado (falha ao decodificar JPEG): ${jpeg}`,err);
    return null;
  }
}

async function encode(image:ImageData,target:number):Promise<Uint8Array>{
  const width=Math.min(target,image.width);
  if(width<image.width){
    const {default:resize,initResize}=await import('@jsquash/resize');
    const height=Math.max(1,Math.round(image.height*width/image.width));
    await (resizeReady??=wasm('@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm').then(module=>initResize(module)));
    image=await resize(image,{width,height});
  }
  // Use the same scalar encoder on every host so SIMD support can't change the output.
  const {defaultOptions}=await import('@jsquash/webp/meta.js');
  const encoder=await (webpReady??=Promise.all([
    import('@jsquash/webp/codec/enc/webp_enc.js'),
    import('@jsquash/webp/utils.js'),
    wasm('@jsquash/webp/codec/enc/webp_enc.wasm'),
  ]).then(([{default:factory},{initEmscriptenModule},module])=>initEmscriptenModule(factory,module)));
  const bytes=encoder.encode(image.data,image.width,image.height,{...defaultOptions,quality:QUALITY});
  if(!bytes)throw new Error('Falha ao codificar retrato WebP');
  return bytes;
}

export async function writePortraitVariants(jpegs:string[],cacheDir:string,codecs={decode,encode}):Promise<void>{
  for(let i=0;i<jpegs.length;i+=4){
    await Promise.all(jpegs.slice(i,i+4).map(async jpeg=>{
      const source=await fs.readFile(jpeg);
      const pixels=jpegPixels(source);
      if(!pixels||pixels>MAX_PIXELS){
        console.warn(`Retrato WebP ignorado (dimensões JPEG inválidas ou excessivas): ${jpeg}`);
        return;
      }
      const key=createHash('sha256').update(source).update(ENCODER_VERSION).digest('hex');
      const variants=[{suffix:'sm',width:SMALL_WIDTH},{suffix:'lg',width:LARGE_WIDTH}];
      const cached=await Promise.all(variants.map(({suffix})=>fs.readFile(path.join(cacheDir,`${key}-${suffix}.webp`))
        .catch((err:NodeJS.ErrnoException)=>{if(err.code==='ENOENT')return null;throw err;})));
      let image:ImageData|null=null;
      if(cached.some(bytes=>!bytes)){
        image=await codecs.decode(new Uint8Array(source).buffer,jpeg);
        if(!image)return;
        await fs.mkdir(cacheDir,{recursive:true});
      }
      for(const [index,{suffix,width}] of variants.entries()){
        let bytes:Uint8Array|null=cached[index];
        if(!bytes){
          bytes=await codecs.encode(image!,width);
          const file=path.join(cacheDir,`${key}-${suffix}.webp`),temporary=`${file}.${randomUUID()}`;
          try{await fs.writeFile(temporary,bytes);await fs.rename(temporary,file);}
          finally{await fs.rm(temporary,{force:true});}
        }
        await fs.writeFile(jpeg.replace(/\.jpg$/,`-${suffix}.webp`),bytes);
      }
    }));
  }
}
