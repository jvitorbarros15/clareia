import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ENCODER_VERSION,LARGE_WIDTH,MAX_PIXELS,SMALL_WIDTH,writePortraitVariants} from '../src/portrait-variants.ts';
import {createHash} from 'node:crypto';

test('WebP variants preserve proportions, avoid upscaling and come from the cache on a second run',async t=>{
  const {default:encodeJpeg,init:initJpeg}=await import('@jsquash/jpeg/encode.js');
  const {default:decodeWebp,init:initWebp}=await import('@jsquash/webp/decode.js');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-webp-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  await initJpeg(await WebAssembly.compile(await fs.readFile(new URL(import.meta.resolve('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm')))));
  await initWebp(await WebAssembly.compile(await fs.readFile(new URL(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')))));
  const cache=path.join(dir,'cache');
  for(const [width,height] of [[600,800],[300,400]]){
    const source=new Uint8Array(await encodeJpeg({data:new Uint8ClampedArray(width*height*4).fill(255),width,height,colorSpace:'srgb'}));
    const jpeg=path.join(dir,`${width}.jpg`);
    await fs.writeFile(jpeg,source);
    await writePortraitVariants([jpeg],cache);

    const key=createHash('sha256').update(source).update(ENCODER_VERSION).digest('hex');
    const files=new Map<string,Buffer>();
    for(const [size,target] of [['sm',SMALL_WIDTH],['lg',LARGE_WIDTH]] as const){
      const output=path.join(dir,`${width}-${size}.webp`);
      const bytes=await fs.readFile(output);
      const image=await decodeWebp(new Uint8Array(bytes).buffer);
      assert.equal(image.width,Math.min(target,width));
      assert.ok(Math.abs(image.height-height*image.width/width)<=1);
      assert.deepEqual(await fs.readFile(path.join(cache,`${key}-${size}.webp`)),bytes);
      files.set(output,bytes);
      await fs.unlink(output);
    }

    const decode=t.mock.fn(()=>{throw new Error('unexpected decode');});
    const encode=t.mock.fn(()=>{throw new Error('unexpected encode');});
    await writePortraitVariants([jpeg],cache,{decode,encode});
    assert.equal(decode.mock.callCount(),0);
    assert.equal(encode.mock.callCount(),0);
    for(const [output,bytes] of files)assert.deepEqual(await fs.readFile(output),bytes);

    await writePortraitVariants([jpeg],path.join(dir,'fresh-cache'));
    for(const [output,bytes] of files)assert.deepEqual(await fs.readFile(output),bytes);
  }
});

test('missing, oversized and undecodable JPEG frames give no variants',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-webp-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const invalid=Buffer.from([0xff,0xd8,0xff,0xc0,0,11,8,0,1,0,1,1,1,0x11,0,0xff,0xd9]);
  const oversized=Buffer.from(invalid),side=Math.floor(Math.sqrt(MAX_PIXELS))+1;
  oversized.writeUInt16BE(side,7);
  oversized.writeUInt16BE(side,9);
  const cache=path.join(dir,'cache');
  const missingPath=path.join(dir,'missing-sof.jpg'),oversizedPath=path.join(dir,'oversized.jpg'),invalidPath=path.join(dir,'invalid.jpg');
  await fs.writeFile(missingPath,'jpg');
  await fs.writeFile(oversizedPath,oversized);
  await fs.writeFile(invalidPath,invalid);
  const warn=t.mock.method(console,'warn',()=>{});
  const decode=t.mock.fn(()=>{throw new Error('unexpected decode');});
  const encode=t.mock.fn(()=>{throw new Error('unexpected encode');});
  await writePortraitVariants([missingPath,oversizedPath],cache,{decode,encode});
  assert.equal(decode.mock.callCount(),0);
  await writePortraitVariants([invalidPath],cache);
  assert.equal(warn.mock.callCount(),3);
  assert.match(String(warn.mock.calls[2].arguments[0]),/falha ao decodificar JPEG/);
  assert.deepEqual((await fs.readdir(dir)).sort(),['invalid.jpg','missing-sof.jpg','oversized.jpg']);

  const {default:encodeJpeg,init:initJpeg}=await import('@jsquash/jpeg/encode.js');
  await initJpeg(await WebAssembly.compile(await fs.readFile(new URL(import.meta.resolve('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm')))));
  const validPath=path.join(dir,'valid.jpg');
  await fs.writeFile(validPath,new Uint8Array(await encodeJpeg({data:new Uint8ClampedArray(24*32*4).fill(255),width:24,height:32,colorSpace:'srgb'})));
  await writePortraitVariants([validPath],cache);
  assert.deepEqual((await fs.readdir(dir)).sort(),['cache','invalid.jpg','missing-sof.jpg','oversized.jpg','valid-lg.webp','valid-sm.webp','valid.jpg']);
});
