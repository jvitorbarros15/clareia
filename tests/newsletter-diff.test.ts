import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {scanCpfs} from '../src/cpf-scan.ts';
import {
  buildSnapshot,
  diffSnapshots,
  newsletterHeadline,
  newsletterSubhead,
  pickFeaturedVote,
  renderBannerHtml,
  renderPostHtml,
  renderPostMarkdown,
} from '../src/newsletter.ts';
import type {Snapshot,VoteSnapshot} from '../src/newsletter.ts';
import {jpegSize,money,votePath} from '../src/prerender.ts';
import {
  captureVoteScreenshot,
  resolveBaseUrl,
  runWeeklyNewsletter,
  validateVoteCaptureBounds,
} from '../scripts/weekly-newsletter.ts';
import type {SavedSnapshot,VoteCaptureBounds} from '../scripts/weekly-newsletter.ts';

const VOTE_OLD:VoteSnapshot={
  id:'2500001-10',
  date:'2025-05-10',
  title:'PL 100/2025',
  description:'Aprovado o requerimento de urgência.',
  declared:{yes:310,no:95,other:4},
  approved:'1',
};

const VOTE_NEW:VoteSnapshot={
  id:'2588459-42',
  date:'2026-04-08',
  title:'PEC 66/2023',
  description:'Altera a Lei 14.133/2021 sobre precatórios.',
  declared:{yes:350,no:100,other:12},
  approved:true,
};

const BASE_SNAPSHOT:Snapshot={
  years:{
    '2025':{months:[1,2,3],totalCents:10_000_000,records:1200,attendanceHash:'att-hash-2025-v1'},
    '2026':{months:[1,2],totalCents:4_500_000,records:500,attendanceHash:null},
  },
  votes:[VOTE_OLD],
};

test('diffSnapshots returns changed false and empty lists when nothing changed',()=>{
  const copy:Snapshot=structuredClone(BASE_SNAPSHOT);
  const diff=diffSnapshots(BASE_SNAPSHOT,copy);
  assert.equal(diff.changed,false);
  assert.deepEqual(diff.newMonths,[]);
  assert.deepEqual(diff.newVotes,[]);
  assert.deepEqual(diff.attendanceUpdated,[]);
  assert.deepEqual(diff.movedTotals,[]);
});

test('diffSnapshots detects a new month',()=>{
  const next:Snapshot={
    ...structuredClone(BASE_SNAPSHOT),
    years:{
      ...structuredClone(BASE_SNAPSHOT.years),
      '2026':{months:[1,2,3],totalCents:4_500_000,records:650,attendanceHash:null},
    },
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  assert.equal(diff.changed,true);
  assert.deepEqual(diff.newMonths,[{year:2026,month:3}]);
  assert.deepEqual(diff.newVotes,[]);
  assert.deepEqual(diff.attendanceUpdated,[]);
  assert.deepEqual(diff.movedTotals,[]);
});

test('diffSnapshots detects a new vote',()=>{
  const next:Snapshot={
    ...structuredClone(BASE_SNAPSHOT),
    votes:[VOTE_NEW,VOTE_OLD],
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  assert.equal(diff.changed,true);
  assert.deepEqual(diff.newMonths,[]);
  assert.deepEqual(diff.newVotes,[VOTE_NEW]);
  assert.deepEqual(diff.attendanceUpdated,[]);
  assert.deepEqual(diff.movedTotals,[]);
});

test('diffSnapshots detects a moved total',()=>{
  const next:Snapshot={
    ...structuredClone(BASE_SNAPSHOT),
    years:{
      ...structuredClone(BASE_SNAPSHOT.years),
      '2025':{months:[1,2,3],totalCents:12_500_000,records:1210,attendanceHash:'att-hash-2025-v1'},
    },
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  assert.equal(diff.changed,true);
  assert.deepEqual(diff.newMonths,[]);
  assert.deepEqual(diff.newVotes,[]);
  assert.deepEqual(diff.attendanceUpdated,[]);
  assert.deepEqual(diff.movedTotals,[{year:2025,oldCents:10_000_000,newCents:12_500_000}]);
});

test('diffSnapshots detects attendance fingerprint changes',()=>{
  const next:Snapshot={
    ...structuredClone(BASE_SNAPSHOT),
    years:{
      '2025':{months:[1,2,3],totalCents:10_000_000,records:1200,attendanceHash:'att-hash-2025-v2'},
      '2026':{months:[1,2],totalCents:4_500_000,records:500,attendanceHash:'att-hash-2026-v1'},
    },
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  assert.equal(diff.changed,true);
  assert.deepEqual(diff.newMonths,[]);
  assert.deepEqual(diff.newVotes,[]);
  assert.deepEqual(diff.attendanceUpdated,[2025,2026]);
  assert.deepEqual(diff.movedTotals,[]);
});

test('diffSnapshots handles first run when prev is null',()=>{
  const diff=diffSnapshots(null,BASE_SNAPSHOT);
  assert.equal(diff.changed,true);
  assert.deepEqual(diff.newMonths,[
    {year:2025,month:1},
    {year:2025,month:2},
    {year:2025,month:3},
    {year:2026,month:1},
    {year:2026,month:2},
  ]);
  assert.deepEqual(diff.newVotes,[VOTE_OLD]);
  assert.deepEqual(diff.attendanceUpdated,[2025]);
  assert.deepEqual(diff.movedTotals,[]);

  const empty=diffSnapshots(null,{years:{},votes:[]});
  assert.equal(empty.changed,false);
  assert.deepEqual(empty.newMonths,[]);
  assert.deepEqual(empty.newVotes,[]);
  assert.deepEqual(empty.attendanceUpdated,[]);
  assert.deepEqual(empty.movedTotals,[]);
});

test('buildSnapshot hashes attendance text and extracts vote titles sorted newest first',()=>{
  const snap=buildSnapshot({
    years:[
      {
        year:2026,
        summary:{scope:{year:2026,months:[2,1]},totalCents:500_000,records:40},
        attendanceText:null,
      },
      {
        year:2025,
        summary:{scope:{year:2025,months:[3,1,2]},totalCents:900_000,records:90},
        attendanceText:'{"schema":"clareia.site-attendance.v1","year":2025}',
      },
    ],
    votesIndex:{
      votes:[
        {
          id:'v-old',
          date:'2025-02-01',
          description:'Descrição antiga',
          objects:[{billId:1,title:'  PL 1/2025  '}],
          declared:{yes:200,no:150,other:0},
          approved:'0',
        },
        {
          id:'v-new',
          date:'2026-03-15',
          description:'Descrição recente',
          objects:[{billId:null,title:null}],
          declared:{yes:300,no:80,other:5},
          approved:'1',
        },
      ],
    },
  });

  assert.deepEqual(snap.years['2025'].months,[1,2,3]);
  assert.equal(snap.years['2025'].totalCents,900_000);
  assert.equal(snap.years['2025'].records,90);
  assert.match(snap.years['2025'].attendanceHash!,/^[0-9a-f]{64}$/);
  assert.deepEqual(snap.years['2026'].months,[1,2]);
  assert.equal(snap.years['2026'].attendanceHash,null);
  assert.deepEqual(snap.votes.map(v=>v.id),['v-new','v-old']);
  assert.equal(snap.votes[0].title,null);
  assert.equal(snap.votes[1].title,'PL 1/2025');
});

test('pickFeaturedVote prefers newest new vote and falls back to latest vote',()=>{
  const next:Snapshot={...structuredClone(BASE_SNAPSHOT),votes:[VOTE_OLD,VOTE_NEW]};
  const withNew=diffSnapshots(BASE_SNAPSHOT,next);
  assert.equal(pickFeaturedVote(withNew,next)?.id,VOTE_NEW.id);

  const withoutNew=diffSnapshots(next,next);
  assert.equal(pickFeaturedVote(withoutNew,next)?.id,VOTE_NEW.id);

  const empty:Snapshot={years:{},votes:[]};
  assert.equal(pickFeaturedVote(diffSnapshots(null,empty),empty),null);
});

test('renderPostMarkdown and renderPostHtml render factual Portuguese with linked numbers and signature',()=>{
  const next:Snapshot={
    years:{
      '2025':{months:[1,2,3],totalCents:12_500_000,records:1210,attendanceHash:'att-hash-2025-v2'},
      '2026':{months:[1,2,3],totalCents:6_000_000,records:700,attendanceHash:null},
    },
    votes:[VOTE_NEW,VOTE_OLD],
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  const md=renderPostMarkdown(diff,next,{date:'2026-04-12'});
  const html=renderPostHtml(diff,next,{date:'2026-04-12'});

  for(const text of [md,html]){
    assert.ok(text.includes('Projeto Clareia'));
    assert.ok(text.includes('https://clareia.org/?ano=2025'));
    assert.ok(text.includes('https://clareia.org/?ano=2026'));
    assert.ok(text.includes(`https://clareia.org${votePath(VOTE_NEW.id)}`));
    assert.ok(text.includes(money(6_000_000)));
    assert.ok(text.includes(money(10_000_000)));
    assert.ok(text.includes(money(12_500_000)));
    assert.ok(text.includes('350 Sim, 100 Não, 12 outros'));
    assert.ok(text.includes('Altera a Lei 14.133/2021 sobre precatórios.'));
    assert.equal(scanCpfs(text,new Set()),0);
    assert.doesNotMatch(text,/absurdo|escândalo|gastou demais|melhor|pior|vergonha|fornecedor/i);
  }

  assert.ok(md.includes('[12/04/2026](https://clareia.org/)'));
  assert.ok(html.includes('<a href="https://clareia.org/">12/04/2026</a>'));

  // Every visible number (including headline date and vote descriptions) sits inside a https://clareia.org/... link.
  const mdWithoutLinks=md.replace(/\[(?:\\.|[^\]])+\]\(https:\/\/clareia\.org\/[^)]*\)/g,'');
  assert.doesNotMatch(mdWithoutLinks,/R\$|\d/);

  const article=html.match(/<article>([\s\S]*?)<\/article>/)?.[1]??'';
  assert.ok(article.length>0);
  const htmlOutsideLinks=article
    .replace(/<a href="https:\/\/clareia\.org\/[^"]*">[\s\S]*?<\/a>/g,'')
    .replace(/<[^>]+>/g,'');
  assert.doesNotMatch(htmlOutsideLinks,/R\$|\d/);
});

test('renderPostHtml and renderPostMarkdown escape HTML in vote titles and descriptions',()=>{
  const evilVote:VoteSnapshot={
    id:'2588459-99',
    date:'2026-04-10',
    title:'PL <script>alert("x")</script> & \'1\'',
    description:'Ementa com <img src=x onerror=alert(1)> & "aspas".',
    declared:{yes:250,no:120,other:0},
    approved:false,
  };
  const next:Snapshot={
    years:structuredClone(BASE_SNAPSHOT.years),
    votes:[evilVote,VOTE_OLD],
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  const html=renderPostHtml(diff,next,{date:'2026-04-12'});
  const md=renderPostMarkdown(diff,next,{date:'2026-04-12'});

  for(const text of [html,md]){
    assert.ok(!text.includes('<script>'));
    assert.ok(!text.includes('<img '));
    assert.ok(text.includes('PL &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;1&#39;'));
    assert.ok(text.includes('Ementa com &lt;img src=x onerror=alert(1)&gt; &amp; &quot;aspas&quot;.'));
    assert.ok(text.includes('Rejeitado (250 Sim, 120 Não)'));
  }
});

test('renderers refuse output containing a CPF',()=>{
  const cpfVote:VoteSnapshot={
    ...VOTE_NEW,
    id:'2588459-77',
    description:'Votação citando 529.982.247-25 no texto oficial.',
  };
  const next:Snapshot={
    years:structuredClone(BASE_SNAPSHOT.years),
    votes:[cpfVote,VOTE_OLD],
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);

  assert.throws(()=>renderPostMarkdown(diff,next,{date:'2026-04-12'}),/CPF/);
  assert.throws(()=>renderPostHtml(diff,next,{date:'2026-04-12'}),/CPF/);
  assert.throws(()=>renderBannerHtml({
    iconSvg:'<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    headline:'CPF 529.982.247-25',
    subhead:'Teste',
  }),/CPF/);
});

test('renderers state there was no update when nothing changed',()=>{
  const diff=diffSnapshots(BASE_SNAPSHOT,structuredClone(BASE_SNAPSHOT));
  const md=renderPostMarkdown(diff,BASE_SNAPSHOT,{date:'2026-04-12'});
  const html=renderPostHtml(diff,BASE_SNAPSHOT,{date:'2026-04-12'});

  for(const text of [md,html]){
    assert.ok(text.includes('Não houve atualização'));
    assert.ok(text.includes('Projeto Clareia'));
    assert.ok(text.includes('https://clareia.org/'));
    assert.ok(!text.includes('Novos meses de despesas'));
    assert.ok(!text.includes('Novas votações por partido'));
  }

  assert.ok(md.includes('[12/04/2026](https://clareia.org/)'));
  assert.ok(html.includes('<a href="https://clareia.org/">12/04/2026</a>'));
  assert.doesNotMatch(md.replace(/\[(?:\\.|[^\]])+\]\(https:\/\/clareia\.org\/[^)]*\)/g,''),/R\$|\d/);
  const article=html.match(/<article>([\s\S]*?)<\/article>/)?.[1]??'';
  assert.doesNotMatch(
    article.replace(/<a href="https:\/\/clareia\.org\/[^"]*">[\s\S]*?<\/a>/g,'').replace(/<[^>]+>/g,''),
    /R\$|\d/,
  );
});

test('renderBannerHtml embeds icon.svg as data URL, escapes headline and has no deputy portrait',()=>{
  const next:Snapshot={
    ...structuredClone(BASE_SNAPSHOT),
    votes:[VOTE_NEW,VOTE_OLD],
  };
  const diff=diffSnapshots(BASE_SNAPSHOT,next);
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#1854ff"/></svg>';
  const banner=renderBannerHtml({
    iconSvg:svg,
    headline:`${newsletterHeadline(diff,'2026-04-12')} <tag>`,
    subhead:newsletterSubhead(diff),
  });

  assert.ok(banner.includes('data:image/svg+xml;base64,'));
  assert.ok(banner.includes("default-src 'none'"));
  assert.ok(banner.includes('&lt;tag&gt;'));
  assert.ok(!banner.includes('<tag>'));
  assert.ok(banner.includes('Projeto Clareia'));
  assert.ok(!banner.includes('/portraits/'));
  assert.equal((banner.match(/<img /g)??[]).length,1);
});

async function startFixtureServer(handler:(url:string,res:http.ServerResponse)=>void):Promise<{base:string;close:()=>Promise<void>}>{
  const server=http.createServer((req,res)=>{
    handler(req.url??'/',res);
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const addr=server.address();
  if(!addr||typeof addr==='string')throw new Error('Endereço de teste inválido');
  return {
    base:`http://127.0.0.1:${addr.port}`,
    close:()=>{
      server.closeAllConnections();
      return new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
    },
  };
}

function sendJson(res:http.ServerResponse,body:unknown,status=200):void{
  res.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(body));
}

test('runWeeklyNewsletter detects an already completed date before touching draft files or images',async t=>{
  let months2026=[1,2];
  const srv=await startFixtureServer((url,res)=>{
    if(url==='/manifest.json'){
      sendJson(res,{base:'data/pub-1',defaultYear:2026,years:[{year:2025,months:[1,2,3]},{year:2026,months:months2026}]});
    }else if(url==='/data/pub-1/2025/summary.json'){
      sendJson(res,{scope:{year:2025,months:[1,2,3]},totalCents:10_000_000,records:1200});
    }else if(url==='/data/pub-1/2025/presenca.json'){
      sendJson(res,{schema:'clareia.site-attendance.v1',year:2025});
    }else if(url==='/data/pub-1/summary.json'){
      sendJson(res,{scope:{year:2026,months:months2026},totalCents:4_500_000,records:500});
    }else if(url==='/data/pub-1/votacoes/index.json'){
      sendJson(res,{
        schema:'clareia.party-votes-index.v1',
        votes:[{
          id:VOTE_NEW.id,
          date:VOTE_NEW.date,
          description:VOTE_NEW.description,
          objects:[{billId:1,title:VOTE_NEW.title}],
          declared:VOTE_NEW.declared,
          approved:VOTE_NEW.approved,
        }],
      });
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-newsletter-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  const stubImages=async({outDir}:{outDir:string})=>{
    await fs.writeFile(path.join(outDir,'banner.jpg'),'banner-v1','utf8');
    await fs.writeFile(path.join(outDir,'votacao.jpg'),'vote-v1','utf8');
  };

  const first=await runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-12',
    newsletterDir:tmpDir,
    renderImagesFn:stubImages,
  });
  assert.equal(first.changed,true);

  const dir1=path.join(tmpDir,'2026-04-12');
  const snapFile=path.join(tmpDir,'snapshot.json');
  const mdBefore=await fs.readFile(path.join(dir1,'post.md'),'utf8');
  const htmlBefore=await fs.readFile(path.join(dir1,'post.html'),'utf8');
  const bannerBefore=await fs.readFile(path.join(dir1,'banner.jpg'),'utf8');
  const voteBefore=await fs.readFile(path.join(dir1,'votacao.jpg'),'utf8');
  const snapBefore=await fs.readFile(snapFile,'utf8');
  assert.ok(!mdBefore.includes('Não houve atualização'));
  assert.deepEqual((JSON.parse(snapBefore) as SavedSnapshot).completedDates,['2026-04-12']);

  await assert.rejects(
    runWeeklyNewsletter({
      base:srv.base,
      date:'2026-04-12',
      newsletterDir:tmpDir,
      renderImagesFn:async()=>{throw new Error('não deveria renderizar');},
    }),
    /já concluída/,
  );

  assert.equal(await fs.readFile(path.join(dir1,'post.md'),'utf8'),mdBefore);
  assert.equal(await fs.readFile(path.join(dir1,'post.html'),'utf8'),htmlBefore);
  assert.equal(await fs.readFile(path.join(dir1,'banner.jpg'),'utf8'),bannerBefore);
  assert.equal(await fs.readFile(path.join(dir1,'votacao.jpg'),'utf8'),voteBefore);
  assert.equal(await fs.readFile(snapFile,'utf8'),snapBefore);

  // A failed run on a new date does not mark it completed, so retrying succeeds.
  months2026=[1,2,3];
  await assert.rejects(
    runWeeklyNewsletter({
      base:srv.base,
      date:'2026-04-19',
      newsletterDir:tmpDir,
      renderImagesFn:async()=>{throw new Error('erro temporário na imagem');},
    }),
    /erro temporário na imagem/,
  );
  assert.equal(await fs.readFile(snapFile,'utf8'),snapBefore);

  const retried=await runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-19',
    newsletterDir:tmpDir,
    renderImagesFn:stubImages,
  });
  assert.equal(retried.changed,true);
  const snapAfter=JSON.parse(await fs.readFile(snapFile,'utf8')) as SavedSnapshot;
  assert.deepEqual(snapAfter.completedDates,['2026-04-12','2026-04-19']);

  // Earlier completed dates remain protected too.
  await assert.rejects(
    runWeeklyNewsletter({
      base:srv.base,
      date:'2026-04-12',
      newsletterDir:tmpDir,
      renderImagesFn:stubImages,
    }),
    /já concluída/,
  );
  assert.equal(await fs.readFile(path.join(dir1,'post.md'),'utf8'),mdBefore);
  assert.equal(await fs.readFile(path.join(dir1,'banner.jpg'),'utf8'),bannerBefore);
});

test('runWeeklyNewsletter requires the votes index on the first run and does not save an empty baseline',async t=>{
  let votesResponse:'404'|'invalid'='404';
  const srv=await startFixtureServer((url,res)=>{
    if(url==='/manifest.json'){
      sendJson(res,{base:'data/pub-1',defaultYear:2026,years:[{year:2026,months:[1,2]}]});
    }else if(url==='/data/pub-1/summary.json'){
      sendJson(res,{scope:{year:2026,months:[1,2]},totalCents:4_500_000,records:500});
    }else if(url==='/data/pub-1/votacoes/index.json'){
      if(votesResponse==='404'){
        res.writeHead(404);
        res.end();
      }else{
        sendJson(res,{schema:'clareia.party-votes-index.v1'});
      }
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-newsletter-404-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  await assert.rejects(
    runWeeklyNewsletter({
      base:srv.base,
      date:'2026-04-12',
      newsletterDir:tmpDir,
      renderImagesFn:async()=>{throw new Error('não deveria renderizar');},
    }),
    /HTTP 404/,
  );
  await assert.rejects(fs.access(path.join(tmpDir,'snapshot.json')),{code:'ENOENT'});
  await assert.rejects(fs.access(path.join(tmpDir,'2026-04-12')),{code:'ENOENT'});

  votesResponse='invalid';
  await assert.rejects(
    runWeeklyNewsletter({
      base:srv.base,
      date:'2026-04-12',
      newsletterDir:tmpDir,
      renderImagesFn:async()=>{throw new Error('não deveria renderizar');},
    }),
    /Índice de votações inválido/,
  );
  await assert.rejects(fs.access(path.join(tmpDir,'snapshot.json')),{code:'ENOENT'});
});

test('runWeeklyNewsletter writes both posts and skips images when data is unchanged on a fresh date',async t=>{
  const srv=await startFixtureServer((url,res)=>{
    if(url==='/manifest.json'){
      sendJson(res,{base:'data/pub-1',defaultYear:2026,years:[{year:2026,months:[1,2]}]});
    }else if(url==='/data/pub-1/summary.json'){
      sendJson(res,{scope:{year:2026,months:[1,2]},totalCents:4_500_000,records:500});
    }else if(url==='/data/pub-1/votacoes/index.json'){
      sendJson(res,{
        schema:'clareia.party-votes-index.v1',
        votes:[{
          id:VOTE_NEW.id,
          date:VOTE_NEW.date,
          description:VOTE_NEW.description,
          objects:[{billId:1,title:VOTE_NEW.title}],
          declared:VOTE_NEW.declared,
          approved:VOTE_NEW.approved,
        }],
      });
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-newsletter-unchanged-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  const first=await runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-12',
    newsletterDir:tmpDir,
    renderImagesFn:async({outDir})=>{
      await fs.writeFile(path.join(outDir,'banner.jpg'),'banner-v1','utf8');
      await fs.writeFile(path.join(outDir,'votacao.jpg'),'vote-v1','utf8');
    },
  });
  assert.equal(first.changed,true);

  const second=await runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-19',
    newsletterDir:tmpDir,
    renderImagesFn:async()=>{throw new Error('não deveria chamar Playwright sem alterações');},
  });
  assert.equal(second.changed,false);

  const dir2=path.join(tmpDir,'2026-04-19');
  const md=await fs.readFile(path.join(dir2,'post.md'),'utf8');
  const html=await fs.readFile(path.join(dir2,'post.html'),'utf8');
  assert.ok(md.includes('Não houve atualização'));
  assert.ok(html.includes('Não houve atualização'));
  await assert.rejects(fs.access(path.join(dir2,'banner.jpg')),{code:'ENOENT'});
  await assert.rejects(fs.access(path.join(dir2,'votacao.jpg')),{code:'ENOENT'});

  const saved=JSON.parse(await fs.readFile(path.join(tmpDir,'snapshot.json'),'utf8')) as SavedSnapshot;
  assert.equal(saved.date,'2026-04-19');
  assert.deepEqual(saved.completedDates,['2026-04-12','2026-04-19']);
});

test('resolveBaseUrl and runWeeklyNewsletter preserve query parameters on base URLs',async t=>{
  assert.equal(
    resolveBaseUrl('https://preview.example/?token=abc','/manifest.json'),
    'https://preview.example/manifest.json?token=abc',
  );
  assert.equal(
    resolveBaseUrl('https://preview.example/?token=abc','/icon.svg'),
    'https://preview.example/icon.svg?token=abc',
  );
  assert.equal(
    resolveBaseUrl('https://preview.example/staging/?token=abc#frag',votePath(VOTE_NEW.id)),
    `https://preview.example/staging${votePath(VOTE_NEW.id)}?token=abc`,
  );
  assert.equal(
    resolveBaseUrl('https://clareia.org','/manifest.json'),
    'https://clareia.org/manifest.json',
  );

  const seen:string[]=[];
  const srv=await startFixtureServer((url,res)=>{
    seen.push(url);
    const parsed=new URL(url,'http://127.0.0.1');
    if(parsed.search!=='?token=abc'){
      res.writeHead(403);
      res.end();
      return;
    }
    if(parsed.pathname==='/manifest.json'){
      sendJson(res,{base:'data/pub-1',defaultYear:2026,years:[{year:2026,months:[1,2]}]});
    }else if(parsed.pathname==='/data/pub-1/summary.json'){
      sendJson(res,{scope:{year:2026,months:[1,2]},totalCents:4_500_000,records:500});
    }else if(parsed.pathname==='/data/pub-1/votacoes/index.json'){
      sendJson(res,{
        schema:'clareia.party-votes-index.v1',
        votes:[{
          id:VOTE_NEW.id,
          date:VOTE_NEW.date,
          description:VOTE_NEW.description,
          objects:[{billId:1,title:VOTE_NEW.title}],
          declared:VOTE_NEW.declared,
          approved:VOTE_NEW.approved,
        }],
      });
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-newsletter-query-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  let passedBase='';
  const result=await runWeeklyNewsletter({
    base:`${srv.base}/?token=abc`,
    date:'2026-04-12',
    newsletterDir:tmpDir,
    renderImagesFn:async({base})=>{passedBase=base;},
  });
  assert.equal(result.changed,true);
  assert.deepEqual(seen,[
    '/manifest.json?token=abc',
    '/data/pub-1/summary.json?token=abc',
    '/data/pub-1/presenca.json?token=abc',
    '/data/pub-1/votacoes/index.json?token=abc',
  ]);
  assert.equal(resolveBaseUrl(passedBase,'/icon.svg'),`${srv.base}/icon.svg?token=abc`);
  assert.equal(resolveBaseUrl(passedBase,votePath(VOTE_NEW.id)),`${srv.base}${votePath(VOTE_NEW.id)}?token=abc`);
});

test('runWeeklyNewsletter holds an exclusive lock across the run and refuses concurrent runs',async t=>{
  const srv=await startFixtureServer((url,res)=>{
    if(url==='/manifest.json'){
      sendJson(res,{base:'data/pub-1',defaultYear:2026,years:[{year:2026,months:[1,2]}]});
    }else if(url==='/data/pub-1/summary.json'){
      sendJson(res,{scope:{year:2026,months:[1,2]},totalCents:4_500_000,records:500});
    }else if(url==='/data/pub-1/votacoes/index.json'){
      sendJson(res,{
        schema:'clareia.party-votes-index.v1',
        votes:[{
          id:VOTE_NEW.id,
          date:VOTE_NEW.date,
          description:VOTE_NEW.description,
          objects:[{billId:1,title:VOTE_NEW.title}],
          declared:VOTE_NEW.declared,
          approved:VOTE_NEW.approved,
        }],
      });
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-newsletter-lock-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  let enteredImages!:()=>void;
  const imagesEntered=new Promise<void>(resolve=>{enteredImages=resolve;});
  let releaseImages!:()=>void;
  const imagesGate=new Promise<void>(resolve=>{releaseImages=resolve;});

  const firstRun=runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-12',
    newsletterDir:tmpDir,
    renderImagesFn:async({outDir})=>{
      enteredImages();
      await imagesGate;
      await fs.writeFile(path.join(outDir,'banner.jpg'),'banner-1','utf8');
      await fs.writeFile(path.join(outDir,'votacao.jpg'),'vote-1','utf8');
    },
  });

  try{
    await imagesEntered;
    await fs.access(path.join(tmpDir,'snapshot.lock'));

    await assert.rejects(
      runWeeklyNewsletter({
        base:srv.base,
        date:'2026-04-19',
        newsletterDir:tmpDir,
        renderImagesFn:async()=>{throw new Error('não deveria renderizar');},
      }),
      /Outra tarefa possui/,
    );
    await assert.rejects(fs.access(path.join(tmpDir,'2026-04-19')),{code:'ENOENT'});
    await assert.rejects(fs.access(path.join(tmpDir,'snapshot.json')),{code:'ENOENT'});
  }finally{
    releaseImages();
  }

  const first=await firstRun;
  assert.equal(first.changed,true);
  await assert.rejects(fs.access(path.join(tmpDir,'snapshot.lock')),{code:'ENOENT'});
  const entries=await fs.readdir(tmpDir);
  assert.ok(!entries.some(name=>name.endsWith('.tmp')));
  const saved=JSON.parse(await fs.readFile(path.join(tmpDir,'snapshot.json'),'utf8')) as SavedSnapshot;
  assert.equal(saved.date,'2026-04-12');

  const after=await runWeeklyNewsletter({
    base:srv.base,
    date:'2026-04-19',
    newsletterDir:tmpDir,
    renderImagesFn:async()=>{throw new Error('não deveria renderizar');},
  });
  assert.equal(after.changed,false);
});

test('validateVoteCaptureBounds verifies result and first three party rows fit inside the visible clip',()=>{
  const box=(top:number,bottom:number,left=366,right=1074)=>({top,bottom,left,right,width:right-left,height:bottom-top});
  const ok:VoteCaptureBounds={
    viewport:{width:1100,height:900},
    clip:{top:0,bottom:900,left:340,right:1100},
    result:box(120,280),
    partyRows:[box(600,670),box(670,740),box(740,810)],
    totalPartyRows:18,
  };
  assert.deepEqual(validateVoteCaptureBounds(ok),[]);

  const croppedThird:VoteCaptureBounds={
    ...ok,
    partyRows:[box(700,770),box(770,840),box(840,925)],
  };
  const thirdIssues=validateVoteCaptureBounds(croppedThird);
  assert.equal(thirdIssues.length,1);
  assert.match(thirdIssues[0],/linha de partido 3/);

  const clippedResult:VoteCaptureBounds={
    ...ok,
    clip:{top:80,bottom:900,left:340,right:1100},
    result:box(40,200),
  };
  const resultIssues=validateVoteCaptureBounds(clippedResult);
  assert.equal(resultIssues.length,1);
  assert.match(resultIssues[0],/resultado da votação/);

  const emptyRows:VoteCaptureBounds={
    ...ok,
    partyRows:[],
    totalPartyRows:0,
  };
  assert.match(validateVoteCaptureBounds(emptyRows).join('; '),/nenhuma linha de partido/);
});

test('captureVoteScreenshot positions result and first three party rows into 1100x900 and refuses uncapturable layouts',async t=>{
  const launched=await import('playwright').then(({chromium})=>chromium.launch()).catch((err:unknown)=>{
    t.skip(String((err as Error).message));
    return null;
  });
  if(!launched)return;
  const browser=launched;
  t.after(()=>browser.close());

  const votePage=(titleHeight:number,spacerHeight:number)=>`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  dialog#detail{position:fixed;top:0;right:0;left:auto;bottom:0;width:760px;height:900px;max-height:900px;margin:0;padding:0;border:0;overflow-y:auto;background:#fff}
  .dialog-header{position:sticky;top:0;height:80px;background:#fff;border-bottom:1px solid #ccc}
  .vote-detail-title{height:${titleHeight}px}
  .vote-result{height:180px}
  .visitor-poll{height:300px}
  .spacer{height:${spacerHeight}px}
  .party-vote-row{height:90px;border-bottom:1px solid #eee}
</style>
</head>
<body>
  <dialog id="detail" open>
    <div class="dialog-header"><h2>Votação por partido</h2></div>
    <div class="dialog-body">
      <h3 class="vote-detail-title">PEC 66/2023</h3>
      <section class="vote-result"><p>Aprovado</p></section>
      <section class="visitor-poll"><p>Enquete</p></section>
      <div class="spacer"></div>
      <ul class="party-vote-rows">
        <li class="party-vote-row"><button class="party-vote-toggle">Partido 1</button></li>
        <li class="party-vote-row"><button class="party-vote-toggle">Partido 2</button></li>
        <li class="party-vote-row"><button class="party-vote-toggle">Partido 3</button></li>
        <li class="party-vote-row"><button class="party-vote-toggle">Partido 4</button></li>
        <li class="party-vote-row"><button class="party-vote-toggle">Partido 5</button></li>
      </ul>
    </div>
  </dialog>
</body>
</html>`;

  const srv=await startFixtureServer((url,res)=>{
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    if(url==='/votacao/fits'){
      res.end(votePage(360,0));
    }else{
      res.end(votePage(100,700));
    }
  });
  t.after(()=>srv.close());

  const tmpDir=await fs.mkdtemp(path.join(os.tmpdir(),'clareia-vote-shot-'));
  t.after(()=>fs.rm(tmpDir,{recursive:true,force:true}));

  const context=await browser.newContext({viewport:{width:1100,height:900},reducedMotion:'reduce',deviceScaleFactor:1});
  t.after(()=>context.close());
  const page=await context.newPage();

  const okFile=path.join(tmpDir,'votacao.jpg');
  await captureVoteScreenshot(page,`${srv.base}/votacao/fits`,okFile);
  const scrolled=await page.evaluate('document.querySelector("#detail").scrollTop') as number;
  assert.ok(scrolled>0);
  const bytes=await fs.readFile(okFile);
  assert.deepEqual(jpegSize(bytes),{width:1100,height:900});

  const badFile=path.join(tmpDir,'votacao-bad.jpg');
  await assert.rejects(
    captureVoteScreenshot(page,`${srv.base}/votacao/too-tall`,badFile),
    /fora do viewport 1100x900/,
  );
  await assert.rejects(fs.access(badFile),{code:'ENOENT'});
});
