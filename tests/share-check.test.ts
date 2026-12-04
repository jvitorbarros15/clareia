import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {checkShareImages} from '../src/share-check.ts';

const JPEG=Buffer.from([0xff,0xd8,0xff,0xd9]);

async function withSite(files:Record<string,string|Buffer>,run:(dir:string)=>Promise<void>):Promise<void>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'share-check-'));
  try{
    for(const [rel,content] of Object.entries(files)){
      const full=path.join(dir,rel);
      await fs.mkdir(path.dirname(full),{recursive:true});
      await fs.writeFile(full,content);
    }
    await run(dir);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
}

test('passes when deputy (and optional senator) share index and first JPEG exist and are non-empty',async()=>{
  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123'}),
    'data/pub123/share/index.json':JSON.stringify({100:'100-abcdef123456'}),
    'data/pub123/share/100-abcdef123456.jpg':JPEG,
  },async dir=>{await checkShareImages(dir);});

  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123',senators:true}),
    'data/pub123/share/index.json':JSON.stringify({100:'100-abcdef123456'}),
    'data/pub123/share/100-abcdef123456.jpg':JPEG,
    'senadores/share/index.json':JSON.stringify({5899:'5899-123456abcdef'}),
    'senadores/share/5899-123456abcdef.jpg':JPEG,
  },async dir=>{await checkShareImages(dir);});
});

test('fails when the deputy share index is missing or empty',async()=>{
  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123'}),
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/deputados/);
  });

  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123'}),
    'data/pub123/share/index.json':'{}',
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/vazio/);
  });
});

test('fails when the first deputy JPEG is missing or empty',async()=>{
  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123'}),
    'data/pub123/share/index.json':JSON.stringify({100:'100-abcdef123456'}),
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/ausente ou vazia/);
  });

  await withSite({
    'manifest.json':JSON.stringify({base:'data/pub123'}),
    'data/pub123/share/index.json':JSON.stringify({100:'100-abcdef123456'}),
    'data/pub123/share/100-abcdef123456.jpg':Buffer.alloc(0),
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/ausente ou vazia/);
  });
});

test('fails when manifest has senators:true and the senator share index or first JPEG is missing or empty',async()=>{
  const baseFiles={
    'manifest.json':JSON.stringify({base:'data/pub123',senators:true}),
    'data/pub123/share/index.json':JSON.stringify({100:'100-abcdef123456'}),
    'data/pub123/share/100-abcdef123456.jpg':JPEG,
  };

  await withSite(baseFiles,async dir=>{
    await assert.rejects(checkShareImages(dir),/senadores/);
  });

  await withSite({
    ...baseFiles,
    'senadores/share/index.json':'{}',
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/vazio/);
  });

  await withSite({
    ...baseFiles,
    'senadores/share/index.json':JSON.stringify({5899:'5899-123456abcdef'}),
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/ausente ou vazia/);
  });

  await withSite({
    ...baseFiles,
    'senadores/share/index.json':JSON.stringify({5899:'5899-123456abcdef'}),
    'senadores/share/5899-123456abcdef.jpg':Buffer.alloc(0),
  },async dir=>{
    await assert.rejects(checkShareImages(dir),/ausente ou vazia/);
  });
});
