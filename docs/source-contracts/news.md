# Notícias políticas (feeds RSS/Atom)

Fonte para o carrossel de notícias importantes (etapa 2, issue #247). Estado: **coletor local existe; nada é publicado e nenhuma página do site lê estes dados**.

```sh
node node_modules/tsx/dist/cli.mjs scripts/collect-news.ts [--out-root data/private/news] [--dry-run]
```

Saída privada em `data/private/news/news-AAAAMMDD-HHmm/`: `items.json` (todos os itens mantidos com tema e confiança), `carousel.json` (no máximo 4 itens) e `review.md` (lista de revisão do dono). `--dry-run` só lê os feeds e imprime contagens, sem Ollama e sem gravar.

## Fontes

Só os feeds RSS/Atom listados em `config/news-sources.json`, a lista aprovada pelo dono em 2026-12-04: Agência Câmara, Agência Senado, Agência Brasil, Folha, Estadão, G1, O Globo, UOL, Poder360, piauí, CNN Brasil e Metrópoles. Acrescentar uma fonte exige aprovação do dono. Cada fonte tem `id`, `name`, `feeds` e, quando útil, `note`.

- Sem raspagem de HTML. Fonte sem feed público funcional fica com `"feeds": []` e uma `note` (hoje: O Globo, cujos feeds devolvem canal vazio ou um item de 2023). Aparece em `review.md`.
- UOL, CNN Brasil e o feed principal do Poder360 não têm feed só de política; o classificador manda o que não for do escopo para `fora-do-escopo`.
- Os feeds têm de 10 a 100 itens, então a janela efetiva de alguns veículos é bem menor que 72 h.
- Requisição com `User-Agent: Clareia/1.0 (+https://clareia.org)`, tempo limite de 20 s, 3 feeds em paralelo, resposta de até 8 MB.
- Links do redirecionador da Folha (`redir.folha.com.br/redir/.../*https://...`) viram o endereço do artigo.

## O que é lido e guardado

Por item: título como o veículo escreveu, veículo, URL (apenas `https`, sem `#` e sem `utm_*`), data de publicação e o resumo do próprio feed sem HTML, com no máximo 400 caracteres. Mais o tema e a confiança do modelo, e o grupo (`clusterId`).

- Janela: só itens publicados nas últimas 72 h. Duplicatas por URL são descartadas.
- Entradas sem título, sem data válida ou sem URL `https` são ignoradas e contadas no aviso do feed.

## O que nunca é guardado

- Texto do artigo: o coletor nunca abre a URL do item, só lê o feed.
- Imagens, autor, comentários, qualquer dado do leitor.
- Texto escrito por modelo: o modelo só escolhe um tema, nada que ele produza é publicado.

## Tema

Decisão do kev (`kev:4b-q4_K_M` via Ollama `/v1/systemone`), com um de: `votacao`, `projeto`, `gastos-emendas`, `agenda`, `parlamentares`, `fora-do-escopo`. `parlamentares` cobre notícia geral importante sobre deputados e senadores (decisão do dono de 2026-12-03).

- Crimes, investigações ou acusações contra pessoas são sempre `fora-do-escopo` e nunca aparecem. Isso está nos critérios enviados ao modelo, não depende de filtro posterior.
- Se o Ollama não responder, a execução falha com erro claro e não grava nada. Nunca se marca tudo como um tema por padrão.
- O resultado do modelo não é revisto antes de gravar. Por isso `review.md` lista itens em escopo com confiança baixa e itens `fora-do-escopo` com palavras políticas (deputado, senador, Congresso, emenda, votação etc.), para o dono conferir.

## Importante e carrossel

- Importante: o mesmo fato noticiado por **pelo menos 2 veículos diferentes** dentro das 72 h. Dois itens do mesmo veículo não contam.
- "Mesmo fato" = títulos parecidos: palavras do título sem acento, minúsculas e sem palavras de ligação; similaridade de Jaccard **>= 0,40** com **pelo menos 3 palavras em comum**, comparando cada item com o item mais recente do grupo. Títulos com redação muito diferente não agrupam (falso negativo aceito; a regra erra para o lado de não destacar).
- Tema do grupo: o mais frequente entre os itens; empate vai para `fora-do-escopo`.
- Carrossel: os **4** grupos importantes mais recentes com tema em escopo, um item representativo por grupo (o mais recente com o tema do grupo), com a lista dos veículos. Menos de 4 é válido.

## Regra de pessoas

**Nenhuma notícia é ligada a uma pessoa.** O carrossel é o mesmo para todos. A notícia pode citar deputados e senadores no título, como o veículo escreveu, mas nenhum item é anexado a um perfil, a um acompanhamento ou à linha do tempo de alguém. A linha do tempo de cada pessoa vem só de dado oficial (#300). Nenhum campo de pessoa existe nos arquivos de saída.

## Execução e revisão

Roda sem supervisão (fábrica ou Agendador de Tarefas do Windows). `data/private/` não vai para o Git. O dono lê `review.md` de cada execução; feed que falha aparece lá e não derruba a execução, só a falha do classificador derruba.
