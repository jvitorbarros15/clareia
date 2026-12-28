# Notícias políticas (feeds RSS/Atom)

O coletor prepara notícias para o carrossel Em pauta.

```sh
node node_modules/tsx/dist/cli.mjs scripts/collect-news.ts [--out-root data/private/news] [--dry-run]
```

Saída privada em `data/private/news/news-AAAAMMDD-HHmm/`: `items.json` (todos os itens mantidos com tema e confiança), `carousel.json` (no máximo 6 itens, até 2 por tema; itens aguardando aprovação não contam nesse limite) e `review.md` (lista de revisão do dono). `--dry-run` só lê os feeds e imprime contagens.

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
- Retenção: como ninguém lê cada publicação antes, fica retido o título com palavra de crime, acusação, polícia ou justiça, irregularidade, violência, insulto ou termo carregado (por exemplo "golpe", "farra", "escândalo"), artigo de opinião (pelo título ou por `/opiniao/`, `/colunas/`, `/blogs/`, `/editorial/` ou `/charge/` na URL) e pesquisa de intenção de voto. A regra erra para o lado de reter e não muda o tema do item. Ela não é completa: só olha o título e a URL e deixa passar ironia, eufemismo, gasto ou falta ligados a um nome, assunto de saúde, morte ou família, e frase de um político contra outro sem palavra da lista.
- `politica` cobre política brasileira em geral: governo, ministérios, eleições, partidos.
- A confiança e a probabilidade são 0,6 para uma palavra-chave e 0,9 para duas ou mais, ou para `fora-do-escopo`. `politica` com uma só palavra fica em 0,4 e não entra no carrossel.
- No empate entre temas de um grupo, o tema em escopo vence `fora-do-escopo`.
- O `review.md` lista itens em escopo com confiança baixa e itens `fora-do-escopo` com palavras políticas para o dono conferir.

## Importante e carrossel

- Importante: o mesmo fato noticiado por **pelo menos 2 veículos diferentes** dentro das 72 h. Dois itens do mesmo veículo não contam.
- "Mesmo fato" = títulos parecidos: palavras do título sem acento, minúsculas e sem palavras de ligação; similaridade de Jaccard **>= 0,40** com **pelo menos 3 palavras em comum**, comparando cada item com o item mais recente do grupo. Títulos com redação muito diferente não agrupam (falso negativo aceito; a regra erra para o lado de não destacar).
- Tema do grupo: o mais frequente entre os itens; no empate, o tema em escopo vence `fora-do-escopo`.
- Carrossel: até **4** grupos importantes, dos mais recentes aos mais antigos, com até **2** por tema. O item representativo é o mais recente com o tema do grupo, que precisa estar em escopo e ter probabilidade de pelo menos 0,5.

## Regra de pessoas

**Nenhuma notícia é ligada a uma pessoa.** O carrossel é o mesmo para todos. A notícia pode citar deputados e senadores no título, como o veículo escreveu, mas nenhum item é anexado a um perfil, a um acompanhamento ou à linha do tempo de alguém. A linha do tempo de cada pessoa vem só de dado oficial (#300). Nenhum campo de pessoa existe nos arquivos de saída.

## Execução e revisão

Roda sem supervisão (fábrica ou Agendador de Tarefas do Windows). `data/private/` não vai para o Git. O dono lê `review.md` de cada execução, que registra os feeds com falha.
