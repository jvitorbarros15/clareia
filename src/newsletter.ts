import {scanCpfs} from './cpf-scan.ts';
import {hash} from './model.ts';
import {DEFAULT_SITE_URL,esc,money,votePath} from './prerender.ts';

export type YearSnapshot={
  months:number[];
  totalCents:number;
  records:number;
  attendanceHash:string|null;
};

export type VoteSnapshot={
  id:string;
  date:string;
  title?:string|null;
  description:string;
  declared:{yes:number;no:number;other:number};
  approved:string|boolean|null;
};

export type Snapshot={
  years:Record<string,YearSnapshot>;
  votes:VoteSnapshot[];
};

export type SnapshotDiff={
  changed:boolean;
  newMonths:{year:number;month:number}[];
  newVotes:VoteSnapshot[];
  attendanceUpdated:number[];
  movedTotals:{year:number;oldCents:number;newCents:number}[];
};

export type PublishedSummary={
  scope:{year:number;months:number[]};
  totalCents:number;
  records:number;
};

export type PublishedVotesIndex={
  votes?:{
    id:string;
    date:string;
    description:string;
    objects?:{billId?:number|null;title?:string|null;summary?:string|null}[];
    declared:{yes:number;no:number;other:number};
    approved:string|boolean|null;
  }[];
};

export type RenderOptions={
  date:string;
  siteUrl?:string;
};

const MONTHS=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const BANNER_CSP="default-src 'none'; img-src data:; style-src 'unsafe-inline'";

const plain=(value:string)=>value.replace(/\s+/g,' ').trim();
const sortVotes=(votes:readonly VoteSnapshot[])=>[...votes].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));

function formatDate(value:string):string{
  const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(value||'');
  return m?`${m[3]}/${m[2]}/${m[1]}`:value;
}

function formatMonthList(months:readonly number[]):string{
  const names=[...new Set(months)].sort((a,b)=>a-b).map(m=>MONTHS[m-1]??`mês ${m}`);
  if(names.length<=1)return names[0]??'';
  return `${names.slice(0,-1).join(', ')} e ${names.at(-1)!}`;
}

function capitalize(value:string):string{
  return value?value.charAt(0).toUpperCase()+value.slice(1):value;
}

function formatSignedMoney(cents:number):string{
  return cents>0?`+${money(cents)}`:money(cents);
}

function formatVoteResult(vote:VoteSnapshot):string{
  const verdict=vote.approved==='1'||vote.approved===true
    ?'Aprovado'
    :vote.approved==='0'||vote.approved===false
      ?'Rejeitado'
      :'Resultado não declarado';
  const parts=[
    `${vote.declared.yes.toLocaleString('pt-BR')} Sim`,
    `${vote.declared.no.toLocaleString('pt-BR')} Não`,
  ];
  if(vote.declared.other>0){
    parts.push(`${vote.declared.other.toLocaleString('pt-BR')} ${vote.declared.other===1?'outro':'outros'}`);
  }
  return `${verdict} (${parts.join(', ')})`;
}

function voteHeadingAndDetail(vote:VoteSnapshot):{heading:string;detail:string|null}{
  const title=vote.title?plain(vote.title):'';
  const desc=plain(vote.description);
  if(title&&desc&&title!==desc)return {heading:title,detail:desc};
  return {heading:title||desc||vote.id,detail:null};
}

function voteLinkLabel(vote:VoteSnapshot):string{
  const {heading,detail}=voteHeadingAndDetail(vote);
  const summary=`${heading} — ${formatDate(vote.date)} · ${formatVoteResult(vote)}`;
  return detail?`${summary} — ${detail}`:summary;
}

function mdLinkLabel(value:string):string{
  return esc(plain(value)).replace(/[\\[\]]/g,c=>'\\'+c);
}

function siteOrigin(siteUrl?:string):string{
  return (siteUrl??DEFAULT_SITE_URL).replace(/\/+$/,'');
}

function assertNoCpf(text:string):void{
  if(scanCpfs(text,new Set())>0){
    throw new Error('Identificador privado (CPF) encontrado no texto da newsletter');
  }
}

export function buildSnapshot(input:{
  years:{year:number;summary:PublishedSummary;attendanceText:string|null}[];
  votesIndex:PublishedVotesIndex|null;
}):Snapshot{
  const years:Record<string,YearSnapshot>={};
  for(const entry of [...input.years].sort((a,b)=>a.year-b.year)){
    const months=[...new Set(entry.summary.scope.months)]
      .filter(m=>Number.isInteger(m)&&m>=1&&m<=12)
      .sort((a,b)=>a-b);
    years[String(entry.year)]={
      months,
      totalCents:entry.summary.totalCents,
      records:entry.summary.records,
      attendanceHash:entry.attendanceText===null?null:hash(entry.attendanceText),
    };
  }
  const votes=sortVotes((input.votesIndex?.votes??[]).map(v=>({
    id:v.id,
    date:v.date,
    title:v.objects?.map(o=>o.title?.trim()).find((t):t is string=>Boolean(t))??null,
    description:v.description,
    declared:{
      yes:Number(v.declared?.yes??0),
      no:Number(v.declared?.no??0),
      other:Number(v.declared?.other??0),
    },
    approved:v.approved??null,
  })));
  return {years,votes};
}

export function diffSnapshots(prev:Snapshot|null,next:Snapshot):SnapshotDiff{
  const newMonths:{year:number;month:number}[]=[];
  const attendanceUpdated:number[]=[];
  const movedTotals:{year:number;oldCents:number;newCents:number}[]=[];

  const sortedYears=Object.keys(next.years).map(Number).sort((a,b)=>a-b);
  for(const year of sortedYears){
    const key=String(year);
    const cur=next.years[key];
    const old=prev?.years[key];
    const prevMonths=new Set(old?.months??[]);
    for(const month of [...new Set(cur.months)].sort((a,b)=>a-b)){
      if(!prevMonths.has(month))newMonths.push({year,month});
    }
    if(old&&old.totalCents!==cur.totalCents){
      movedTotals.push({year,oldCents:old.totalCents,newCents:cur.totalCents});
    }
    if(cur.attendanceHash!==(old?.attendanceHash??null)){
      attendanceUpdated.push(year);
    }
  }

  const prevVoteIds=new Set((prev?.votes??[]).map(v=>v.id));
  const newVotes=sortVotes(next.votes.filter(v=>!prevVoteIds.has(v.id)));
  const changed=newMonths.length>0||newVotes.length>0||attendanceUpdated.length>0||movedTotals.length>0;

  return {changed,newMonths,newVotes,attendanceUpdated,movedTotals};
}

export function pickFeaturedVote(diff:SnapshotDiff,next:Snapshot):VoteSnapshot|null{
  if(diff.newVotes.length>0)return sortVotes(diff.newVotes)[0];
  if(next.votes.length>0)return sortVotes(next.votes)[0];
  return null;
}

function headlinePrefix(diff:SnapshotDiff):string{
  return diff.changed
    ?'Atualização semanal do Clareia — '
    :'Atualização semanal do Clareia — sem novidades em ';
}

export function newsletterHeadline(diff:SnapshotDiff,date:string):string{
  return `${headlinePrefix(diff)}${formatDate(date)}`;
}

export function newsletterSubhead(diff:SnapshotDiff):string{
  const items:string[]=[];
  if(diff.newMonths.length)items.push('novos meses de despesas');
  if(diff.movedTotals.length)items.push('totais anuais alterados');
  if(diff.newVotes.length)items.push('novas votações por partido');
  if(diff.attendanceUpdated.length)items.push('presença no plenário atualizada');
  if(!items.length)return 'Nenhuma atualização publicada desde a semana anterior';
  if(items.length===1)return capitalize(items[0]);
  return capitalize(`${items.slice(0,-1).join(', ')} e ${items.at(-1)!}`);
}

function groupMonthsByYear(entries:readonly {year:number;month:number}[]):[number,number[]][]{
  const byYear=new Map<number,number[]>();
  for(const {year,month} of entries){
    const list=byYear.get(year);
    if(list)list.push(month);
    else byYear.set(year,[month]);
  }
  return [...byYear.entries()].sort(([a],[b])=>a-b).map(([year,months])=>[year,months.sort((a,b)=>a-b)]);
}

export function renderPostMarkdown(diff:SnapshotDiff,next:Snapshot,options:RenderOptions):string{
  const origin=siteOrigin(options.siteUrl);
  const dateText=formatDate(options.date);
  const heading=`# ${headlinePrefix(diff)}[${mdLinkLabel(dateText)}](${origin}/)`;
  const yearUrl=(year:number)=>`${origin}/?ano=${year}`;

  if(!diff.changed){
    const out=[
      heading,
      '',
      `Não houve atualização nos dados publicados pelo [Clareia](${origin}/) desde a semana anterior.`,
      '',
      `Os dados oficiais publicados seguem disponíveis em [clareia.org](${origin}/).`,
      '',
      'Projeto Clareia',
      '',
    ].join('\n');
    assertNoCpf(out);
    return out;
  }

  const sections:string[]=[
    heading,
    '',
    `Resumo das atualizações publicadas no [Clareia](${origin}/) com base nos dados oficiais da Câmara dos Deputados.`,
  ];

  if(diff.newMonths.length){
    const lines=groupMonthsByYear(diff.newMonths).map(([year,months])=>{
      const y=next.years[String(year)];
      const url=yearUrl(year);
      const monthsText=capitalize(formatMonthList(months));
      if(!y)return `- [${monthsText} de ${year}](${url}).`;
      const recordsLabel=y.records===1?'registro':'registros';
      return `- [${monthsText} de ${year}](${url}): [total acumulado de ${money(y.totalCents)} em ${y.records.toLocaleString('pt-BR')} ${recordsLabel}](${url}).`;
    });
    sections.push('','## Novos meses de despesas','',lines.join('\n'));
  }

  if(diff.movedTotals.length){
    const lines=diff.movedTotals.map(({year,oldCents,newCents})=>{
      const url=yearUrl(year);
      const delta=newCents-oldCents;
      return `- [${year}: de ${money(oldCents)} para ${money(newCents)} (${formatSignedMoney(delta)})](${url}).`;
    });
    sections.push('','## Totais anuais alterados','',lines.join('\n'));
  }

  if(diff.newVotes.length){
    const lines=diff.newVotes.map(vote=>{
      const url=`${origin}${votePath(vote.id)}`;
      return `- [${mdLinkLabel(voteLinkLabel(vote))}](${url})`;
    });
    sections.push('','## Novas votações por partido','',lines.join('\n'),'',`Todas as votações publicadas: [clareia.org/votacoes](${origin}/votacoes).`);
  }

  if(diff.attendanceUpdated.length){
    const lines=diff.attendanceUpdated.map(year=>`- [Quadro de presença no plenário de ${year} atualizado](${yearUrl(year)}).`);
    sections.push('','## Presença no plenário atualizada','',lines.join('\n'));
  }

  sections.push(
    '',
    '---',
    '',
    `Dados oficiais da Câmara dos Deputados. Gasto maior não indica irregularidade. Consulte a [metodologia](${origin}/metodologia) e o registro de [correções](${origin}/correcoes).`,
    '',
    'Projeto Clareia',
    '',
  );

  const out=sections.join('\n');
  assertNoCpf(out);
  return out;
}

export function renderPostHtml(diff:SnapshotDiff,next:Snapshot,options:RenderOptions):string{
  const origin=siteOrigin(options.siteUrl);
  const title=newsletterHeadline(diff,options.date);
  const dateText=formatDate(options.date);
  const heading=`<h1>${esc(headlinePrefix(diff))}<a href="${esc(origin+'/')}">${esc(dateText)}</a></h1>`;
  const yearUrl=(year:number)=>`${origin}/?ano=${year}`;

  const bodyParts:string[]=[];
  if(!diff.changed){
    bodyParts.push(
      heading,
      `<p>Não houve atualização nos dados publicados pelo <a href="${esc(origin+'/')}">Clareia</a> desde a semana anterior.</p>`,
      `<p>Os dados oficiais publicados seguem disponíveis em <a href="${esc(origin+'/')}">clareia.org</a>.</p>`,
      '<p>Projeto Clareia</p>',
    );
  }else{
    bodyParts.push(
      heading,
      `<p>Resumo das atualizações publicadas no <a href="${esc(origin+'/')}">Clareia</a> com base nos dados oficiais da Câmara dos Deputados.</p>`,
    );

    if(diff.newMonths.length){
      const items=groupMonthsByYear(diff.newMonths).map(([year,months])=>{
        const y=next.years[String(year)];
        const url=yearUrl(year);
        const monthsText=capitalize(formatMonthList(months));
        if(!y)return `<li><a href="${esc(url)}">${esc(monthsText)} de ${year}</a>.</li>`;
        const recordsLabel=y.records===1?'registro':'registros';
        return `<li><a href="${esc(url)}">${esc(monthsText)} de ${year}</a>: <a href="${esc(url)}">total acumulado de ${esc(money(y.totalCents))} em ${esc(y.records.toLocaleString('pt-BR'))} ${recordsLabel}</a>.</li>`;
      });
      bodyParts.push('<h2>Novos meses de despesas</h2>',`<ul>${items.join('')}</ul>`);
    }

    if(diff.movedTotals.length){
      const items=diff.movedTotals.map(({year,oldCents,newCents})=>{
        const url=yearUrl(year);
        const delta=newCents-oldCents;
        return `<li><a href="${esc(url)}">${year}: de ${esc(money(oldCents))} para ${esc(money(newCents))} (${esc(formatSignedMoney(delta))})</a>.</li>`;
      });
      bodyParts.push('<h2>Totais anuais alterados</h2>',`<ul>${items.join('')}</ul>`);
    }

    if(diff.newVotes.length){
      const items=diff.newVotes.map(vote=>{
        const url=`${origin}${votePath(vote.id)}`;
        return `<li><a href="${esc(url)}">${esc(voteLinkLabel(vote))}</a></li>`;
      });
      bodyParts.push(
        '<h2>Novas votações por partido</h2>',
        `<ul>${items.join('')}</ul>`,
        `<p>Todas as votações publicadas: <a href="${esc(origin+'/votacoes')}">clareia.org/votacoes</a>.</p>`,
      );
    }

    if(diff.attendanceUpdated.length){
      const items=diff.attendanceUpdated.map(year=>`<li><a href="${esc(yearUrl(year))}">Quadro de presença no plenário de ${year} atualizado</a>.</li>`);
      bodyParts.push('<h2>Presença no plenário atualizada</h2>',`<ul>${items.join('')}</ul>`);
    }

    bodyParts.push(
      '<hr>',
      `<p>Dados oficiais da Câmara dos Deputados. Gasto maior não indica irregularidade. Consulte a <a href="${esc(origin+'/metodologia')}">metodologia</a> e o registro de <a href="${esc(origin+'/correcoes')}">correções</a>.</p>`,
      '<p>Projeto Clareia</p>',
    );
  }

  const html=`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>${esc(title)}</title>
</head>
<body>
  <article>
    ${bodyParts.join('\n    ')}
  </article>
</body>
</html>
`;
  assertNoCpf(html);
  return html;
}

export function renderBannerHtml(input:{iconSvg:string;headline:string;subhead:string}):string{
  const logo=`data:image/svg+xml;base64,${Buffer.from(input.iconSvg,'utf8').toString('base64')}`;
  const html=`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${BANNER_CSP}">
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:1200px;height:630px;background:#faf9f6;color:#0b0e18;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
    .banner{display:flex;flex-direction:column;justify-content:space-between;width:1200px;height:630px;padding:48px 64px 44px;border-top:12px solid #1551ff;background:#faf9f6}
    .brand{display:flex;align-items:center;gap:18px}
    .logo{width:64px;height:64px;border-radius:14px;display:block}
    .brand-name{font-family:Georgia,"Times New Roman",serif;font-size:40px;font-weight:600;letter-spacing:-0.02em}
    .content{max-width:1040px}
    h1{font-family:Georgia,"Times New Roman",serif;font-size:60px;font-weight:600;line-height:1.1;letter-spacing:-0.02em;color:#0b0e18}
    .subhead{margin-top:24px;font-size:28px;line-height:1.35;color:#3a3f4e}
    .foot{display:flex;justify-content:space-between;align-items:center;padding-top:20px;border-top:1px solid #dbdcd9;font-size:21px;color:#656977}
    .foot strong{color:#0b0e18;font-weight:600}
  </style>
</head>
<body>
  <div class="banner">
    <div class="brand">
      <img class="logo" src="${logo}" alt="">
      <span class="brand-name">Clareia</span>
    </div>
    <div class="content">
      <h1>${esc(input.headline)}</h1>
      <p class="subhead">${esc(input.subhead)}</p>
    </div>
    <div class="foot">
      <span>Dados oficiais da Câmara dos Deputados</span>
      <strong>Projeto Clareia</strong>
    </div>
  </div>
</body>
</html>`;
  assertNoCpf(html);
  return html;
}
