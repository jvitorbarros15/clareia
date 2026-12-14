<p align="center">
  <img src="real/icon-192.png" width="88" height="88" alt="Ícone do Clareia">
</p>

<h1 align="center">Clareia</h1>

<p align="center"><strong>O poder, em números.</strong><br>Explore despesas, projetos e votações parlamentares. Compare recortes. Confira as fontes.</p>

<p align="center">
  <a href="https://github.com/jvitorbarros15/clareia/actions/workflows/ci.yml"><img src="https://github.com/jvitorbarros15/clareia/actions/workflows/ci.yml/badge.svg?branch=main" alt="Status do CI na main"></a>
  <a href="https://clareia.org"><img src="https://img.shields.io/website?url=https%3A%2F%2Fclareia.org&label=site&up_message=no%20ar&down_message=fora%20do%20ar" alt="Site no ar"></a>
  <a href="https://clareia.org/dados-abertos"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fclareia.org%2Fmanifest.json&query=%24.years%5B*%5D.year&label=anos%20publicados&color=blue" alt="Anos publicados no site"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjvitorbarros15%2Fclareia%2Fmain%2Fpackage.json&query=%24.engines.node&label=node&color=339933&logo=nodedotjs&logoColor=white" alt="Versão do Node exigida"></a>
</p>

<p align="center">
  <a href="#o-projeto">O projeto</a> ·
  <a href="#dados-e-metodologia">Metodologia</a> ·
  <a href="#rodar-localmente">Rodar localmente</a> ·
  <a href="#contribuir">Contribuir</a>
</p>

---

## O projeto

O **Clareia** transforma dados públicos sobre representantes brasileiros em uma experiência de investigação acessível e transparente. A proposta é aproximar a pergunta da evidência: encontrar um número, entender o contexto e chegar aos registros que o compõem.

A interface combina direção editorial, retratos, gráficos interativos e a pergunta **“Como chegamos nisso?”**. Hoje, ela cobre as despesas da Cota para o Exercício da Atividade Parlamentar (CEAP) da Câmara dos Deputados, as despesas da cota dos senadores (CEAPS), a presença no plenário da Câmara e, separadamente, a atividade legislativa: projetos apresentados e votos nominais. Atividade legislativa mostra produção e posicionamento; ela nunca é relacionada a dinheiro.

### O que você pode explorar

| Recurso | Experiência |
| --- | --- |
| **Busca investigativa** | Perguntas como “Quem mais gastou com passagens?” e comparações entre deputados. Perguntas sobre votos e projetos levam à seção certa; a busca não deduz votos. As respostas usam regras locais sobre os registros publicados. |
| **Comparações interativas** | Ordenação por despesas, comparação lado a lado e filtros de categoria para entender como o resultado muda. |
| **Gráficos conectados** | Composição das despesas, evolução mensal e destaques por categoria, com valores e registros acessíveis a partir da interface. |
| **Atlas de representantes** | Mapa de hexágonos por UF de representação. Não indica onde o dinheiro foi gasto. |
| **Fornecedores** | Fornecedores de cada categoria, com busca por nome e lista que cresce aos poucos. |
| **Projetos de lei** | Proposições de cada deputado, separando autoria e coautoria, com situação e norma gerada quando houver. Lista com busca, cinco itens por vez. |
| **Senadores** | Despesas da cota dos senadores (CEAPS), ranking e perfil, com as regras e as fontes próprias do Senado. |
| **Presença** | Faltas sem justificativa no plenário da Câmara, por deputado e em ranking, como a Câmara publica. |
| **Votações nominais** | Como cada deputado votou em cada votação nominal, com busca por assunto, tipo ou voto. |
| **Evidências e exportação** | Painéis “Como chegamos nisso?”, do total ao deputado e do deputado a cada lançamento, com referências oficiais e download em CSV. |
| **Acompanhamento pessoal** | Perfis salvos no navegador, sem conta. Interface responsiva e ícones para adicionar o site à tela inicial no iOS e Android. |

### Cobertura atual

O site publicado cobre deputados e senadores de 2023 a 2026, sendo 2026 um ano parcial, ainda em andamento. Um seletor de ano permite alternar entre os períodos. O ano padrão e a cobertura de cada ano estão em [`/manifest.json`](https://clareia.org/manifest.json) e na página [Dados abertos](https://clareia.org/dados-abertos).

- O destaque da página inicial é uma posição do ranking do recorte (maior ou menor gasto), não uma escolha editorial.
- Os valores medem despesas registradas na CEAP no período, não o custo total nem a qualidade de um mandato.
- Com uma cobertura de pessoas aprovada, partido e UF são os de cada mês de competência; sem ela, o site mostra o cadastro atual, marcado como “(atual)”. Quem não tem exercício confirmado no ano aparece assim, nunca com R$ 0,00.
- Projetos de lei e votações nominais têm coletores e publicações próprios e só aparecem no site depois de aprovados. Emendas e patrimônio declarado aparecem no perfil quando a montagem inclui suas coletas auditadas. Resultados eleitorais ainda não foram integrados.
- A busca atual não usa um modelo de IA ou RAG. O acompanhamento salva favoritos localmente, sem enviar notificações.

## Dados e metodologia

**Todo número precisa de um caminho até a fonte.** O pipeline preserva a origem dos registros, trabalha com valores em centavos e mantém versões das publicações.

1. **Coletar e conferir estabilidade.** A API é consultada em dois passes, com tamanhos de página diferentes; o arquivo anual também é capturado duas vezes.
2. **Conciliar as fontes.** As ocorrências são pareadas por identidade, competência, documento, categoria e valor, com conferência adicional de número, emissão e lote. Registros presentes em apenas uma fonte seguem regras explícitas.
3. **Preservar o significado.** Ajustes negativos mantêm o sinal. Campos ausentes permanecem desconhecidos. Ocorrências ambíguas e divergências retêm a nova publicação para revisão.
4. **Recalcular antes de ativar.** Uma segunda implementação relê os originais preservados e compara os resultados com o banco. Somente versões com auditoria aprovada podem ficar ativas.
5. **Gerar o site.** O build calcula totais por mês, categoria e fornecedor e recusa a publicação se eles não baterem com os registros. A página abre só com esses totais; os lançamentos de um deputado são baixados quando alguém abre a lista dele.

A segunda implementação ajuda a detectar diferenças de processamento. Ela compartilha regras metodológicas com o coletor e **não constitui uma revisão independente dessas regras**, nem comprova completude da fonte ou legitimidade de uma despesa.

Fornecedores pessoa física são apresentados como “Fornecedor pessoa física”. Nomes de fornecedores sem CNPJ válido que não parecem de empresa não são exibidos, para proteger possíveis pessoas físicas. A regra roda na montagem do site (`src/build-site.ts`); os nomes ocultados e os mantidos pela regra de empresa vão para `output/review`, que não é publicado, e a lista de nomes aprovados fica em `config/supplier-names-public.json`.

Os identificadores públicos das despesas são refeitos na montagem a partir de campos sem o fornecedor e só valem dentro de uma publicação: a mesma despesa pode ter outro id na publicação seguinte. Lotes já coletados com identificadores de fornecedor fora do formato (`supplierIdOdd`) não passam em nova auditoria, porque a regra de coleta mudou; os demais campos continuam sendo comparados. Os originais ficam fora do Git e do diretório público. Na automação, originais arquivados e cópias do banco recebem criptografia AES-256-GCM, e o site gerado e o dump do banco passam por uma varredura de CPF antes da persistência da nova cópia.

Fontes utilizadas: [API de Dados Abertos da Câmara](https://dadosabertos.camara.leg.br/api/v2/api-docs) e [arquivo anual CEAP de 2025](https://www.camara.leg.br/cotas/Ano-2025.csv.zip). As [notas técnicas do piloto](real/README.md) registram a conciliação, capturas anteriores e limitações encontradas; os dados servidos em cada build são identificados pelo seu `manifest.json`.

## Rodar localmente

**Requisitos:** Git, Node.js 22 ou superior, npm e acesso à internet para a primeira coleta. O modo local usa PostgreSQL embarcado via PGlite; não exige configurar um servidor de banco ou Cloudflare R2.

```sh
git clone https://github.com/jvitorbarros15/clareia.git
cd clareia
npm ci
```

Colete as despesas, audite as capturas, publique a versão e gere o site, avançando apenas quando cada comando concluir com sucesso. Substitua os `ID` pelos identificadores das execuções (`--selection-run` vem de `collect:people:legacy` e `--history-run` de `collect:people`); `--help` lista as opções de cada comando:

```sh
npm run collect:expenses:intermediate -- --local --selection-run ID --run ID
npm run verify:expenses:intermediate -- --local --run ID
npm run publish:expenses -- --history-run ID --run ID --approve --local
npm run build:site
npm run dev
```

Abra **[http://127.0.0.1:4174](http://127.0.0.1:4174)**.

`collect:expenses:intermediate` grava capturas cifradas, sem publicação, e `verify:expenses:intermediate` as audita. `publish:expenses` reúne os lotes auditados numa versão, que só fica ativa com `--approve`. `build:site` gera `dist/` a partir da versão ativa; `dev` apenas serve essa pasta, sem recompilar automaticamente. Se ainda não houver uma versão aprovada, o build recusa a publicação.

Cobertura de pessoas, projetos, votações e emendas seguem o mesmo princípio, com comandos próprios: `collect:people`, `collect:bills`, `collect:votes` e `collect:amendments` geram e auditam a coleta; `publish:people`, `publish:bills`, `publish:votes` e `publish:amendments` aceitam `--dry-run` para conferir e `--approve` para ativar. Sem `DATABASE_URL`, os comandos de publicação exigem `--local`.

O banco local fica em `data/local/postgres`; as capturas da coleta, em `data/private/`. Ambos são ignorados pelo Git. Após editar a interface, execute `npm run build:site` novamente e recarregue a página. Interrompa o servidor antes de repetir a sequência de coleta, auditoria e build.

### Configuração opcional

| Variável | Uso |
| --- | --- |
| `PORT` | Porta do servidor local. Padrão: `4174`. |
| `DATABASE_URL` | Conexão com PostgreSQL externo. Se ausente, usa PGlite local. |
| `TEST_DATABASE_URL` | Banco PostgreSQL externo para testes de integração; configurado no CI. |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Arquivamento e restauração no Cloudflare R2. O fluxo local básico não depende dessas variáveis. |
| `CLAREIA_VAULT_KEY` | Chave de 32 bytes codificada em base64 para os arquivos cifrados no armazenamento remoto. |

Veja [`.env.example`](.env.example). As variáveis precisam estar no ambiente do processo: arquivos `.env` não são carregados automaticamente. Configure credenciais da automação nos secrets do GitHub.

## Desenvolvimento e verificações

Para verificar o código, sem fazer uma nova coleta:

```sh
npm run typecheck
npm test
```

Para conferir os dados locais coletados:

```sh
npm run verify:expenses:intermediate -- --local --run ID
```

Para testar a interface, o `npm ci` já instalou o Playwright; baixe o navegador e mantenha `npm run dev` ativo em outro terminal:

```sh
npx playwright install chromium
npm run verify:browser
npm run verify:ui
```

Os testes de navegador conferem valores contra os arquivos publicados, navegação até os registros, exportação e comportamento da interface em diferentes larguras. Relatórios e capturas de tela ficam em `output/qa/`, fora do Git.

## Site completo e publicação de teste

As execuções auditadas (histórico, 12 lotes de despesas, projetos, votações e cobertura) ficam listadas em `config/full-site.json`. `npm run build:full` monta o site completo num banco em memória: cada domínio só é aprovado com a auditoria real da própria execução e qualquer auditoria ausente ou reprovada interrompe a montagem. Os caminhos partem de `--data-root` (padrão `data`):

```sh
npm run fetch:portraits -- --out <fotos>
npm run build:full -- --out <saida> --portraits <fotos> [--noindex] [--dry-run]
```

Com `--share-images`, o build gera por deputado um JPEG 1200×630 (usado como `og:image`) e um 1080×1080 (botão "Baixar imagem") em `data/<publicação>/share/`, e faz o mesmo para senadores em `senadores/share/`, com Playwright. Requer `npx playwright install chromium` (uma vez). Nomes com hash do conteúdo; as imagens já geradas ficam em `<saida>.share-cache` e `<saida>.share-cache-senadores` e só mudam as de quem teve o fato alterado. Em `deploy:test`, as imagens de compartilhamento ficam ligadas por padrão (`--no-share-images` desativa).

`npm run deploy:test -- --portraits <fotos>` encadeia build em `build/site`, `scan:cpf`, `verify:browser` (amostra de 30 deputados; `node scripts/verify-real.cjs --all` confere todos), `wrangler versions upload` (sobe uma versão sem colocá-la no ar), uma conferência na URL de prévia dessa versão e, só se ela passar, `wrangler versions deploy` para promover a versão a 100%. Qualquer falha interrompe a cadeia, e sem `--yes` nada é publicado (`--dry-run` simula o upload; os dois não podem ser usados juntos). `verify:ui` (a suíte de interface, que lê os arquivos publicados e escolhe os deputados pelos dados) roda por padrão depois de `verify:browser`; `--skip-verify-ui` pula essa suíte. Fora do `deploy:test`, `node scripts/verify-ui.cjs` aceita `--seed N` (amostra de deputados), `--all` (todos) e `--only TEXTO` (só os testes cujo nome contém o texto). O build do teste usa `--noindex`, que só pode ir para o Worker `clareia`; qualquer outro nome de Worker com `noindex` é recusado. O build também falha se faltar o retrato de quem tem foto oficial (`--allow-missing-portraits` libera isso só em montagens locais) e se o `_headers` não tiver exatamente um bloco `/*` com CSP, HSTS e, no teste, `X-Robots-Tag`.

O Worker em `worker/index.ts` não roda para arquivos que existem: o Cloudflare os serve direto dos assets, com o `Cache-Control` imutável do `_headers`. Só pedidos sem arquivo chegam ao Worker, que marca a resposta de erro como `no-store`, para que um 404 não fique em cache como arquivo imutável.

Passo 5, conferência antes da promoção, na URL de prévia que o `wrangler versions upload` informa (nunca no domínio público; `--url` só define o `--site-url` do build; até 6 tentativas em cerca de 30 s por causa da propagação): `/` com 200, CSP, HSTS e `x-robots-tag: noindex`; `manifest.json` com a mesma `base` do build local; `index.json`, `summary.json` e uma `despesas.json` com o mesmo sha256 dos arquivos locais e `immutable`; um arquivo inexistente com 404 e `no-store`. Se a conferência falhar, a versão não é promovida, nada muda no ar e o script encerra com erro dizendo o id da versão que ficou sem promover.

Se um problema aparecer depois da promoção, para voltar à versão anterior do Worker de teste:

```sh
npx wrangler@4.160.0 deployments list
npx wrangler@4.160.0 versions list
npx wrangler@4.160.0 rollback [version-id]
```

Sem `version-id`, o `rollback` volta à implantação imediatamente anterior. Depois, repita a conferência abrindo o site de teste.

A busca de CPF do deploy roda sem `--known`. Quem tem localmente o arquivo de CPFs conhecidos pode passá-lo com `--known <arquivo>` em `deploy:test`.

A data `publishedAt` do build completo vem das auditorias das próprias execuções de entrada (a mais recente), ou de `publishedAt` em `config/full-site.json`, para que o mesmo conjunto de entradas gere sempre os mesmos bytes em `data/<hash>/`. A auditoria publicada de cada domínio traz em `checkedAt` a data da auditoria de entrada mais recente desse domínio (em despesas, a releitura independente dos lotes anuais) e, no campo separado `builtAt`, a data do build.

## Arquitetura

O processamento acontece antes da publicação. A navegação pelo site gerado não precisa consultar um banco ou a API da Câmara a cada visita.

```mermaid
flowchart LR
    A["Fontes oficiais: API + CSV"] --> B["Coleta e conciliação"]
    B --> C["Versão candidata no PostgreSQL"]
    C --> D["Releitura dos originais"]
    D -->|Aprovada| E["Versão ativa"]
    D -->|Divergência| F["Retida para revisão"]
    E --> G["Build estático em dist/"]
    G --> H["Portal no navegador"]
```

| Camada | Tecnologias |
| --- | --- |
| Interface | HTML, CSS e JavaScript, com gráficos SVG e fontes locais. |
| Coleta e processamento | TypeScript sobre Node.js; Zod, `csv-parse` e `fflate`. |
| Persistência | PostgreSQL; PGlite no ambiente local e `pg` para banco externo. |
| Build | esbuild e geração de HTML, JavaScript, JSON e CSV estáticos. |
| Qualidade | TypeScript, executor de testes do Node.js, Playwright e GitHub Actions. |
| Arquivamento | Cloudflare R2 e criptografia AES-256-GCM. |

### Organização do repositório

```text
clareia/
├── real/                Interface, ícones, fontes e retratos
├── src/                 Coleta, conciliação, banco, publicação e servidor local
├── scripts/             Auditorias, build e verificações de navegador
├── tests/               Testes automatizados
├── config/              Build, publicação e listas de apoio
└── .github/workflows/   CI e sondagem das fontes
```

`dist/`, `data/` nas pastas de execução e `output/qa/` são artefatos locais; não fazem parte da distribuição do código.

### Patrimônio declarado ao TSE

`npm run collect:patrimony -- --run NOME [--data-root data]` confere duas capturas dos cadastros oficiais da Câmara e dos arquivos nacionais de candidaturas e bens do TSE nas eleições gerais de 2006 a 2026. Os arquivos brutos ficam apenas em memória. A execução grava os totais auditados, o registro da conferência e a lista de revisão (`review.json`, com deputado, ano e motivo de cada vínculo retido) em `data/private/patrimony/NOME/`. O contrato da fonte está em [docs/source-contracts/tse-patrimony.md](docs/source-contracts/tse-patrimony.md).

Para incluir o recorte em uma montagem, aponte `patrimonyRun` na configuração do `build:full` para essa execução. A página inicial e o perfil mostram o ano eleitoral, o total nominal em reais, quantos bens foram declarados e a cobertura da versão. Ausência de bens publicados, vínculo incerto e declaração retida ficam sem valor. Um total de R$ 0 exige itens registrados. As fontes são o cadastro de deputados da Câmara e os conjuntos [Candidatos 2022](https://dadosabertos.tse.jus.br/dataset/candidatos-2022) e [Candidatos 2026](https://dadosabertos.tse.jus.br/dataset/candidatos-2026) do TSE.

### Atualização e publicação

O build produz `dist/` para hospedagem estática. A versão de teste é publicada manualmente no Cloudflare Workers, como site estático e fora dos buscadores. O [CI](.github/workflows/ci.yml) executa a checagem de tipos e os testes em pushes e pull requests.

#### Enquetes nas votações-chave

Para ativar a enquete, crie um [banco D1](https://developers.cloudflare.com/d1/get-started/) com `npx wrangler d1 create clareia-polls`, configure o binding `POLLS` em `wrangler.jsonc` com o UUID retornado e aplique as migrações com `npx wrangler d1 migrations apply POLLS --remote`. Na primeira publicação, passe `--secrets-file CAMINHO` ao fluxo de deploy do Clareia, com `POLL_RATE_SECRET` e `TURNSTILE_SECRET` definidos em um arquivo local privado. Use um valor aleatório de pelo menos 32 bytes em `POLL_RATE_SECRET`. Para teste local, use `--local` na migração e defina os segredos em um arquivo `.env.local` lido por `wrangler dev`.

O voto exige o [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/). Crie um widget para `clareia.org` no painel do Cloudflare, use a chave secreta em `TURNSTILE_SECRET` e escreva a chave do site na constante `TURNSTILE_SITE_KEY` de `real/app.js`. Sem a chave do site ninguém vota e a enquete só mostra um voto já registrado. Sem `TURNSTILE_SECRET` a enquete não aparece.

Para encerrar uma enquete, rode `npx wrangler d1 execute POLLS --remote --command "INSERT INTO poll_totals (vote_id, yes, no, closed) VALUES ('ID', 0, 0, 1) ON CONFLICT (vote_id) DO UPDATE SET closed = 1"`. O banco apaga os registros de cada voto dessa votação, mantém os totais e deixa de aceitar votos nela.

Cada navegador guarda uma chave aleatória por votação. Para cada voto, o D1 guarda o identificador da votação, o hash da chave e a escolha. O limite do Worker usa um hash de IP (o prefixo /64 nos endereços IPv6) com janela horária no [contador temporário do Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/). O placar fica disponível após o voto, junto dos partidos cuja maioria dos votos Sim e Não coincidiu com a escolha. O visitante pode trocar de opção pelo placar e continua contando como um único voto. A enquete aparece quando o banco e os bindings estão configurados.

## Evolução da plataforma

A expansão segue a validação das fontes e das regras de cada domínio:

1. Mostrar o custo dos gabinetes (verba de gabinete), com as regras e as fontes próprias.
2. Abrir a API pública, hoje documentada em [/api](https://clareia.org/api).
3. Levar presença, votações e projetos também aos senadores.

A busca com IA e RAG é uma direção futura: respostas numéricas deverão vir de consultas verificáveis, com contexto e fontes explícitas.

## Contribuir

Abra uma [issue](https://github.com/jvitorbarros15/clareia/issues) com o comportamento observado, o recorte e, quando disponível, a versão e a referência oficial. Para mudanças na interface, inclua a largura da tela e uma captura; para mudanças nos dados, descreva a regra e um caso que permita reproduzi-la sem expor identificadores pessoais.

Pull requests devem explicar o problema, o comportamento resultante e a verificação realizada. Mudanças metodológicas precisam preservar a rastreabilidade e manter casos incertos explícitos. Execute `npm run typecheck` e `npm test` quando alterar código, acrescentando verificações de navegador para mudanças de interação.

O protótipo com dados fictícios está preservado na tag [`mvp-final`](https://github.com/jvitorbarros15/clareia/tree/mvp-final). A interface atual consome as publicações reais aprovadas.

## Licença

© 2026 João Vitor Barros. Todos os direitos reservados. O código deste repositório não tem licença de uso: ler é permitido, copiar, modificar ou reutilizar não.

Os dados de despesas, projetos e votações vêm dos dados abertos da Câmara dos Deputados e continuam públicos. Ao reutilizá-los, cite a fonte oficial.
