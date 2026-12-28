# Notícias políticas (feeds RSS/Atom)

O coletor prepara notícias para o carrossel Em pauta.

```sh
node node_modules/tsx/dist/cli.mjs scripts/collect-news.ts [--out-root data/private/news] [--dry-run]
```

Saída privada em `data/private/news/news-AAAAMMDD-HHmm/`: `items.json` (todos os itens mantidos com tema e confiança), `carousel.json` (no máximo 6 itens e 2 por tema; os que aguardam aprovação são contados à parte, também 2 por tema) e `review.md` (lista de revisão do dono). `--dry-run` só lê os feeds e imprime contagens.

## Fontes

Só os feeds RSS/Atom listados em `config/news-sources.json`, a lista aprovada pelo dono em 2026-12-04: Agência Câmara, Agência Senado, Agência Brasil, Folha, Estadão, G1, O Globo, UOL, Poder360, piauí, CNN Brasil e Metrópoles. Acrescentar uma fonte exige aprovação do dono. Cada fonte tem `id`, `name`, `feeds` e, quando útil, `note`.

- Sem raspagem de HTML. Fonte sem feed público funcional fica com `"feeds": []` e uma `note` (hoje: O Globo, cujos feeds devolvem canal vazio ou um item de 2023). Aparece em `review.md`.
- UOL, CNN Brasil e o feed principal do Poder360 não têm feed só de política; o classificador manda o que não for do escopo para `fora-do-escopo`.
- Os feeds têm de 10 a 100 itens, então a janela efetiva de alguns veículos é bem menor que 72 h.
- Requisição com `User-Agent: Clareia/1.0 (+https://clareia.org)`, tempo limite de 20 s, 3 feeds em paralelo, resposta de até 8 MB.
- Links do redirecionador da Folha (`redir.folha.com.br/redir/.../*https://...`) viram o endereço do artigo.

## O que é lido e guardado

Por item: título como o veículo escreveu, veículo, URL (apenas `https`, sem `#` e sem `utm_*`), data de publicação e o resumo do próprio feed sem HTML, com no máximo 400 caracteres. Mais o tema, a confiança da regra e o grupo (`clusterId`).

- Janela: só itens publicados nas últimas 72 h. Duplicatas por URL são descartadas.
- Entradas sem título, sem data válida ou sem URL `https` são ignoradas e contadas no aviso do feed.

## O que nunca é guardado

- Texto do artigo: o coletor nunca abre a URL do item, só lê o feed.
- Imagens, autor, comentários, qualquer dado do leitor.

## Tema

Regras de palavras-chave classificam o título e o resumo em minúsculas e sem acentos. Vale o primeiro tema que corresponder nesta ordem: `gastos-emendas`, `votacao`, `projeto`, `agenda`, `parlamentares`, `politica` (depois das regras de exclusão e de `justica` abaixo). Sem correspondência, o tema é `fora-do-escopo`.

- Notícias internacionais e de assembleias estaduais ou câmaras municipais ficam em `fora-do-escopo`, salvo se citarem o Congresso Nacional.
- Crime, investigação, operação policial e decisões de tribunal vão para `justica` quando citam um tribunal superior ou um agente político, salvo se a notícia for sobre votação ou projeto; sem tribunal nem agente político, ficam em `fora-do-escopo`. Cerimônias (diplomação, posse) não contam como decisão. O título é sempre o do veículo, e o Clareia não acrescenta juízo sobre culpa. Itens de `justica`, e itens de qualquer tema retidos pela regra de retenção (abaixo), só são publicados se a URL estiver em `approved.json` (lista de URLs) na raiz das coletas (`data/private/news/approved.json`); a aprovação vale para as coletas seguintes. O `review.md` lista os retidos; um `approved.json` ilegível não aprova nada e gera aviso no build.
- Retenção: como ninguém lê cada publicação antes, fica retido o título com palavra de crime, acusação, polícia ou justiça, irregularidade, violência, insulto ou termo carregado (por exemplo "golpe", "farra", "escândalo"), processo disciplinar, desmentido ("nega"), artigo de opinião (pelo título ou por opinião, coluna, blog, editorial, análise ou charge na URL, como `/colunas/` e `/blog-do-fulano/`) e pesquisa de voto ou de aprovação do governo. As palavras são procuradas pelo radical, então "agride", "agrediu" e "agredido" contam igual. A regra erra para o lado de reter e não muda o tema do item. Ela não é completa: só olha o título e a URL e deixa passar ironia, eufemismo, gasto ou falta ligados a um nome, assunto de saúde, morte ou família, violência com verbo fora da lista, e frase de um político contra outro sem palavra da lista.
- `politica` cobre política brasileira em geral: governo, ministérios, eleições, partidos.
- A confiança e a probabilidade são 0,6 para uma palavra-chave e 0,9 para duas ou mais, ou para `fora-do-escopo`. `politica` com uma só palavra fica em 0,4 e não entra no carrossel.
- No empate entre temas de um grupo, o tema em escopo vence `fora-do-escopo`.
- O `review.md` lista itens em escopo com confiança baixa e itens `fora-do-escopo` com palavras políticas para o dono conferir.

## Importante e carrossel

- Importante: o mesmo fato noticiado por **pelo menos 2 veículos diferentes** dentro das 72 h. Dois itens do mesmo veículo não contam.
- "Mesmo fato" = títulos parecidos: palavras do título sem acento, minúsculas e sem palavras de ligação; similaridade de Jaccard **>= 0,40** com **pelo menos 3 palavras em comum**, comparando cada item com o item mais recente do grupo. Títulos com redação muito diferente não agrupam (falso negativo aceito; a regra erra para o lado de não destacar).
- Tema do grupo: o mais frequente entre os itens; no empate, o tema em escopo vence `fora-do-escopo`.
- Carrossel: até **6** grupos importantes, dos mais recentes aos mais antigos, com até **2** por tema. Um grupo retido não ocupa a vaga de um que pode ser publicado. O item representativo é o mais recente com o tema do grupo, que precisa estar em escopo e ter probabilidade de pelo menos 0,5. Uma coluna conta como veículo que noticiou, mas o título mostrado vem de uma notícia sempre que houver uma no grupo; é o caso da Grande Angular, do Metrópoles.

## Regra de pessoas

**Nenhuma notícia é ligada a uma pessoa.** O carrossel é o mesmo para todos. A notícia pode citar deputados e senadores no título, como o veículo escreveu, mas nenhum item é anexado a um perfil, a um acompanhamento ou à linha do tempo de alguém. A linha do tempo de cada pessoa vem só de dado oficial (#300). Nenhum campo de pessoa existe nos arquivos de saída.

## Execução e revisão

Roda sem supervisão (fábrica ou Agendador de Tarefas do Windows). `data/private/` não vai para o Git. O dono lê `review.md` de cada execução, que registra os feeds com falha.

## Publicação

```sh
node node_modules/tsx/dist/cli.mjs scripts/publish-news.ts [--root data/private/news] [--dry-run | --clear | --block URL]
```

- O build do site grava a coleta mais recente em `news.json`. Entre um deploy e outro, `publish-news.ts` grava a mesma publicação na chave `news.json` do KV `NEWS`, logo depois de cada coleta, sem deploy.
- As regras são as do build: coleta de até 72 h, dois veículos por item, retenção até a aprovação em `approved.json`. O script também passa o conteúdo pela busca de CPF, grava, lê de volta e compara. Conteúdo igual ao publicado não é gravado, e uma coleta mais antiga nunca substitui uma mais nova.
- Sem nada a publicar, o que está no KV é mantido e o script sai com 0. Qualquer falha sai com 1.
- O Worker responde `/news.json` com o KV quando a publicação é válida, tem até 72 h e até 64 KB e não é mais antiga que o arquivo do deploy. Sem o binding `NEWS`, sem a chave ou em caso de erro, serve o arquivo do deploy, como antes. O navegador guarda a resposta do KV por 5 minutos.
- Tirar uma notícia do ar: `--block URL`, com o link do item. O endereço dela e o dos outros veículos que cobriram o mesmo fato entram em `blocked.json`, na raiz das coletas (`data/private/news/blocked.json`), a faixa é publicada de novo sem ela, e nem as próximas coletas nem os próximos deploys a mostram, mesmo que esteja em `approved.json`. Se sobrarem menos de 2 itens, a faixa some até a próxima coleta. Um endereço desconhecido é recusado com erro. Com `blocked.json` ilegível, nada é publicado e o script sai com 1. Se o KV falhar, o Worker volta ao arquivo do último deploy, que ainda pode ter o item até completar 72 h.
- Tirar a faixa inteira do ar: `--clear` publica uma lista vazia, que vale também sobre o arquivo do deploy. A próxima coleta publica de novo; para manter fora do ar, é preciso parar o passo de publicação na tarefa agendada.
- A mudança leva até 6 minutos para chegar a quem já abriu o site: 5 do navegador e cerca de 1 do KV.
- Só sai sem leitura a manchete que começa por uma instituição ou pelo trabalho dela (Câmara, Senado, Congresso, comissão, governo, projeto, orçamento). As outras ficam retidas, inclusive as que começam pelo nome de um político, e também as que citam deputado, senadora, ministro, Lula ou Bolsonaro no meio. Nas 24 coletas de 17 a 28/12/2026, a faixa sairia em 10. Também fica retida a manchete com palavra em maiúscula depois da primeira, quando não é instituição, programa ou lugar conhecido: é o jeito de reconhecer um nome sem cargo. `MP` só conta como medida provisória quando vem com número. Tom de opinião sobre uma instituição, sem citar ninguém, ainda pode passar. O bloqueio compara o endereço sem os parâmetros depois de `?`.
