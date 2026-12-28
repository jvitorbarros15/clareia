// The pages written for questions: /perguntas and llms.txt. Every number comes from the same published summary,
// ceiling and attendance rules that feed the site's rankings, with the same caveats.
import fs from 'node:fs/promises';
import path from 'node:path';
import {attendanceRanking} from './attendance-view.ts';
import type {SiteAttendance} from './attendance-site.ts';
import type {SiteSummary} from './site-summary.ts';
import {cutoffLine} from './year-view.ts';
import {PAGES,UFS,deputyPath,esc,money,statePath,writePlainPage} from './prerender.ts';
import type {Deputy,ResolvedOptions} from './prerender.ts';

export type AnswerYear={year:number;months:number[];collectedAt:string;summary:SiteSummary;deputies:Deputy[];attendance:SiteAttendance|null;attendanceCollectedAt?:string};
export type AnswerData={publicationId:string;defaultYear:number;years:AnswerYear[];names:ReadonlyMap<number,string>};
type Answer={question:string;html:string};

const MONTHS=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const DAY=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'});
const collected=(timestamp:string)=>DAY.format(Date.parse(timestamp));
const span=(y:AnswerYear)=>{
  const first=MONTHS[Math.min(...y.months)-1],last=MONTHS[Math.max(...y.months)-1];
  return first===last?`${first} de ${y.year}`:`${first} a ${last} de ${y.year}`;
};
const count=(n:number,one:string,many:string)=>`${n.toLocaleString('pt-BR')} ${n===1?one:many}`;
const link=(to:string,text:string)=>`<a href="${esc(to)}">${esc(text)}</a>`;

function answers(data:AnswerData):Answer[]{
  const years=[...data.years].sort((a,b)=>a.year-b.year),latest=years.at(-1)!,year=latest.year;
  const query=(y:number)=>y===data.defaultYear?'':`?ano=${y}`;
  const person=(p:Deputy,y:number)=>link(deputyPath(p.id,data.names.get(p.id)??p.name)+query(y),p.name);
  const who=(p:Deputy)=>[p.partyInReview?null:p.party,p.uf].filter(Boolean).join('-');
  const out:Answer[]=[];

  const states=Object.keys(UFS).sort().map(uf=>`<li>${link(statePath(uf)+query(year),UFS[uf])}</li>`).join('');
  out.push({question:'Quem é o meu deputado federal?',html:`<p>Deputados federais são eleitos por estado: os seus representantes são os da sua UF, e não de uma cidade ou bairro. Escolha o estado abaixo ou no ${link('/#atlas','mapa')} para ver nomes e gastos de ${span(latest)}, segundo os dados oficiais da Câmara dos Deputados.</p><ul>${states}</ul>`});

  out.push({question:'O que é a cota parlamentar?',html:`<p>É a verba para despesas do mandato, como passagens, combustível e divulgação. Salário, gabinete e emendas não entram. O Clareia soma o valor líquido publicado pela Câmara dos Deputados, mês a mês, de ${span(latest)}. Gasto maior não significa irregularidade. Veja a conta na ${link('/metodologia','metodologia')}.</p>`});

  const capped=[...years].reverse().find(y=>y.summary.ceiling);
  if(capped){
    const ceiling=capped.summary.ceiling!,month=[...capped.months].sort((a,b)=>b-a).find(m=>Object.values(ceiling.byUf).every(values=>values[m-1]>0));
    if(month){
      const rows=Object.entries(ceiling.byUf).map(([uf,values])=>({uf,cents:values[month-1]})).sort((a,b)=>UFS[a.uf].localeCompare(UFS[b.uf],'pt-BR'));
      const low=rows.reduce((a,b)=>b.cents<a.cents?b:a),high=rows.reduce((a,b)=>b.cents>a.cents?b:a);
      // 2026 comes from two places: the act's own annex and, after the act that published no table, the Câmara's page.
      const own=ceiling.sources?.find(s=>s.months.includes(month)),portal=own?.official===false;
      const source=link(own?.actUrl??ceiling.actUrl,portal?'a página de gastos parlamentares da Câmara':`o ${(own?.act??ceiling.act).replace(/,? Anexo.*$/,'')}`);
      out.push({question:'Quanto um deputado pode gastar por mês?',html:`<p>Depende do estado. Em ${MONTHS[month-1]} de ${capped.year}, o limite mensal da cota parlamentar ia de ${money(low.cents)} (${low.uf}) a ${money(high.cents)} (${high.uf}), segundo ${source}. É um limite de despesas, não um salário. A tabela traz cada estado; a ${link('/metodologia','metodologia')} explica o uso desse limite.</p>${portal?'<p>O Ato da Mesa 244 mudou os limites, mas não publicou a tabela por estado.</p>':''}<table class="doc-table"><caption>Limite mensal da cota em ${MONTHS[month-1]} de ${capped.year}</caption><thead><tr><th scope="col">Estado</th><th scope="col" class="doc-num">Limite por mês</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${link(statePath(r.uf)+query(capped.year),UFS[r.uf])}</th><td class="doc-num">${money(r.cents)}</td></tr>`).join('')}</tbody></table>`});
    }
  }

  const held=latest.summary.people.filter(p=>p.heldMonths.length),heldMonths=held.reduce((n,p)=>n+p.heldMonths.length,0);
  const top=PAGES.sortedBy(latest.deputies.filter(p=>p.comparable),p=>p.cents).slice(0,5);
  if(top.length)out.push({question:`Quais deputados mais gastaram em ${year}?`,html:`<p>De ${span(latest)}, o maior total da cota parlamentar foi de ${esc(top[0].name)}${who(top[0])?` (${esc(who(top[0]))})`:''}: ${money(top[0].cents)}. Ficam fora deputados com mês em revisão ou com menos de ${latest.summary.minMonths} meses de exercício. Gasto maior não significa irregularidade. Fonte: Câmara dos Deputados. Veja os ${link('/rankings'+query(year),'rankings')}.</p><ol>${top.map(p=>`<li>${person(p,year)}${who(p)?` (${esc(who(p))})`:''}: ${money(p.cents)}</li>`).join('')}</ol>`});

  const present=[...years].reverse().find(y=>y.attendance);
  if(present){
    const ranked=attendanceRanking(present.deputies.map(p=>({officialId:p.id,name:p.name,deputy:p})),present.attendance!.people),rows=ranked.rows.slice(0,5);
    const faltas=(n:number)=>count(n,'dia','dias');
    const top=rows.length?ranked.rows.filter(r=>r.unjustified===rows[0].unjustified).length:0,left=[ranked.noData&&`${count(ranked.noData,'deputado','deputados')} sem dado`,ranked.held&&`${count(ranked.held,'deputado','deputados')} em revisão`].filter(Boolean).join(' e ');
    const place=(n:number)=>ranked.rows.filter(r=>r.unjustified>n).length+1;
    if(rows.length)out.push({question:`Quais deputados mais faltaram em ${present.year}?`,html:`<p>Em ${present.year}, ${top>1?`${top} deputados empatados tiveram`:`${esc(rows[0].person.name)} teve`} o maior número de dias com falta sem justificativa no plenário: ${faltas(rows[0].unjustified)}. São números da Câmara dos Deputados${present.attendanceCollectedAt?`, coletados em ${collected(present.attendanceCollectedAt)}`:''}, no período de exercício de cada um; o Clareia não julga justificativas. ${left?`Fora da lista: ${left}. `:''}Veja a ${link('/presenca'+query(present.year),'presença')}.</p><ol>${rows.map(r=>`<li value="${place(r.unjustified)}">${person(r.person.deputy,present.year)}${who(r.person.deputy)?` (${esc(who(r.person.deputy))})`:''}: ${faltas(r.unjustified)} sem justificativa, de ${faltas(r.days)} com sessão</li>`).join('')}</ol>`});
  }

  const partial=latest.months.length<12;
  out.push({question:`Quanto a Câmara gastou com a cota em ${year}?`,html:`<p>De ${span(latest)}, as despesas publicadas da cota parlamentar dos deputados federais somam ${money(latest.summary.totalCents)}.${partial?' O total é parcial: cobre só os meses já publicados.':''}${heldMonths?` Ficam fora ${count(heldMonths,'mês','meses')} de ${count(held.length,'deputado','deputados')} em revisão.`:''} Senadores não entram. Fonte: Câmara dos Deputados, coleta de ${collected(latest.collectedAt)}. Confira os arquivos em ${link('/dados-abertos'+query(year),'dados abertos')}.</p>`});

  const all=new Intl.ListFormat('pt-BR').format(years.map(span));
  out.push({question:'De onde vêm os dados do Clareia?',html:`<p>Dos dados oficiais da Câmara dos Deputados e do Senado Federal: a cota parlamentar de deputados (CEAP) e de senadores (CEAPS), além de presença, projetos e votações. Para deputados, as despesas publicadas cobrem ${all}. Todo número leva à conta, aos registros e à fonte. Veja a ${link('/metodologia','metodologia')}.</p>`});

  out.push({question:'O Clareia é do governo ou de algum partido?',html:`<p>Não. O Projeto Clareia é independente, não tem vínculo com políticos ou partidos e não exibe anúncios. Não aceita dinheiro de partidos, candidatos ou mandatos, e doar não muda nenhum número. Os dados de deputados de ${span(latest)} vêm da Câmara dos Deputados. Veja ${link('/sobre','quem faz o Clareia')}.</p>`});

  out.push({question:'Com que frequência os dados são atualizados?',html:`<p>Cada atualização vira uma nova versão dos dados, com a data de coleta registrada. Nesta versão, as despesas de deputados vão de ${span(latest)} e foram coletadas na Câmara dos Deputados em ${collected(latest.collectedAt)}.${partial?' O mês que ainda não fechou fica de fora.':''} As mudanças por erro aparecem em ${link('/correcoes','correções')}.</p>`});
  return out;
}

const ENTITIES:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"};
// The structured answer is the text the page shows: derived from the same HTML, never written twice.
export const visibleText=(html:string)=>html.replace(/<\/(p|li|tr|caption)>/g,' ').replace(/<\/(td|th)>(?=<t[dh])/g,' ').replace(/<[^>]+>/g,'').replace(/&(amp|lt|gt|quot|#39);/g,(_,name)=>ENTITIES[name]).replace(/[^\S\u00a0]+/g,' ').trim();

export async function writePerguntasPage(outDir:string,data:AnswerData,options:ResolvedOptions):Promise<void>{
  const list=answers(data);
  const inner=list.map(a=>`<h2>${esc(a.question)}</h2>${a.html}`).join('');
  const ld={'@type':'FAQPage',inLanguage:'pt-BR',url:`${options.siteUrl}/perguntas`,mainEntity:list.map(a=>({'@type':'Question',name:a.question,acceptedAnswer:{'@type':'Answer',text:visibleText(a.html)}}))};
  await writePlainPage(outDir,options,'perguntas',{title:'Perguntas frequentes sobre a cota parlamentar | Clareia',description:'Respostas curtas sobre deputados federais, cota parlamentar, gastos e faltas, com período, fonte oficial e link para conferir.',eyebrow:'Perguntas',heading:'Perguntas frequentes',lede:'Respostas curtas, com o período, a fonte e a página que mostra a conta.',inner},ld);
}

export type LlmsData=AnswerData&{senators:{year:number;months:number[];collectedAt?:string|null}[];votesCollectedAt?:string;billsCollectedAt?:string};

export function llmsTxt(data:LlmsData,siteUrl:string):string{
  const page=(to:string,name:string,holds:string)=>`- [${name}](${siteUrl}${to}): ${holds}`;
  const years=[...data.years].sort((a,b)=>a.year-b.year);
  return [
    '# Clareia','',
    '> O Clareia (Projeto Clareia) mostra as despesas da cota parlamentar de deputados federais (CEAP) e de senadores (CEAPS), além de presença, projetos e votações, com dados oficiais da Câmara dos Deputados e do Senado Federal. É independente, sem vínculo com políticos ou partidos. Não é uma auditoria: gasto maior não significa irregularidade.','',
    '## Páginas','',
    page('/','Início','busca, rankings e visão geral dos deputados federais'),
    page('/rankings','Rankings','quem mais e quem menos gastou da cota parlamentar'),
    ...years.some(y=>y.attendance)?[page('/presenca','Presença','faltas sem justificativa no plenário')]:[],
    ...data.votesCollectedAt?[page('/votacoes','Votações','como cada partido votou em votações nominais-chave; cada uma tem sua página em /votacao/{id}')]:[],
    page('/perguntas','Perguntas frequentes','respostas curtas com período, fonte e link'),
    ...Object.keys(UFS).sort().map(uf=>page(statePath(uf),UFS[uf],'deputados federais do estado e gastos da cota')),
    `- Deputados: ${siteUrl}/deputado/{id}-{nome}: despesas, fornecedores e atividade de um deputado`,
    ...data.senators.length?[`- Senadores: ${siteUrl}/senador/{id}-{nome}: despesas da CEAPS de um senador`]:[],
    `- Partidos: ${siteUrl}/partido/{sigla}: deputados do partido e gastos somados`,
    `- Endereços de todas as páginas: ${siteUrl}/sitemap.xml`,
    page('/metodologia','Metodologia','como as somas são feitas, o que é conferido e o que não se conclui'),
    page('/dados-abertos','Dados abertos','arquivos CSV e JSON com tamanho e SHA-256, e dicionário de dados'),
    page('/sobre','Sobre','quem faz e quem financia'),
    page('/correcoes','Correções','como pedir uma correção e o registro das feitas'),
    page('/imprensa','Para a imprensa','fatos por estado e regras de uso'),'',
    '## Período e coleta','',
    ...years.map(y=>`- Despesas de deputados: ${span(y)}, coletadas em ${collected(y.collectedAt)}`),
    ...years.filter(y=>y.attendance&&y.attendanceCollectedAt).map(y=>`- Presença no plenário: ${y.year}, coletada em ${collected(y.attendanceCollectedAt!)}`),
    ...[...data.senators].sort((a,b)=>a.year-b.year).map(s=>`- Despesas de senadores: ${cutoffLine(s.months,s.year,s.collectedAt)}`),
    ...data.votesCollectedAt?[`- Votações: coletadas em ${collected(data.votesCollectedAt)}`]:[],
    ...data.billsCollectedAt?[`- Projetos: coletados em ${collected(data.billsCollectedAt)}`]:[],'',
    '## Como citar','',
    `Clareia, publicação ${data.publicationId}, e o endereço da página consultada. Dados: Câmara dos Deputados, dados abertos (senadores: Senado Federal). Informe o período e a data de acesso, cite a fonte, mantenha os avisos junto aos valores e não apresente os dados como auditoria nem como constatação de irregularidade.`,''
  ].join('\n');
}

export const writeLlmsTxt=(outDir:string,data:LlmsData,siteUrl:string)=>fs.writeFile(path.join(outDir,'llms.txt'),llmsTxt(data,siteUrl));
