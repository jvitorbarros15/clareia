import test from 'node:test';
import assert from 'node:assert/strict';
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
import {money,votePath} from '../src/prerender.ts';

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
