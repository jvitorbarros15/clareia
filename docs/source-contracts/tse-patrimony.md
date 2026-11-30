# Patrimônio declarado ao TSE

Fonte: arquivos nacionais de candidaturas e de bens do Repositório de Dados Eleitorais do TSE, cruzados com o cadastro de deputados da Câmara. Este contrato descreve o que o coletor (`scripts/collect-patrimony.ts`, regras em `src/patrimony.ts`) exige das fontes. Um arquivo fora do contrato recusa a execução inteira; nada é adivinhado.

## Fontes

| Papel | URL | Arquivo lido |
| --- | --- | --- |
| Candidaturas, um zip por eleição | `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_AAAA.zip` | `consulta_cand_AAAA_BRASIL.csv` |
| Bens declarados, um zip por eleição | `https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_AAAA.zip` | `bem_candidato_AAAA_BRASIL.csv` |
| Cadastro de deputados | `https://dadosabertos.camara.leg.br/arquivos/deputados/csv/deputados.csv` | o próprio CSV |

- `AAAA` são as eleições gerais de 2006, 2010, 2014, 2018, 2022 e 2026.
- De cada zip só entra o arquivo nacional (`_BRASIL.csv`). Se ele faltar, vier repetido ou passar de 512 MiB, a execução para. Os arquivos por UF não são lidos.
- O download não segue redirecionamento, recusa resposta vazia ou acima de 192 MiB e espera no máximo 120 segundos.
- Os CSV do TSE são lidos em Windows-1252 e o da Câmara em UTF-8, todos com `;`. Cabeçalho repetido, coluna ausente ou texto fora da codificação recusam o arquivo com uma mensagem genérica, porque o diagnóstico do leitor pode trazer linhas da fonte.
- Os arquivos brutos ficam só em memória. A execução grava em `data/private/patrimony/NOME/` o relatório (`patrimony.json`), a auditoria (`audit.json`) e a lista de revisão (`review.json`).

## Colunas usadas

Só as colunas abaixo saem do CSV. As demais são descartadas na leitura, antes de qualquer regra.

- Candidaturas: `ANO_ELEICAO`, `CD_ELEICAO`, `SG_UF`, `SQ_CANDIDATO`, `CD_CARGO`, `NR_TURNO`, `NM_CANDIDATO`, `DT_NASCIMENTO`, `NR_CPF_CANDIDATO`.
- Bens: `ANO_ELEICAO`, `CD_ELEICAO`, `SG_UF`, `SQ_CANDIDATO`, `VR_BEM_CANDIDATO` e a coluna de ordem do bem.
- A coluna de ordem muda de nome: `NR_ORDEM_CANDIDATO` nos arquivos de 2006 e 2010, `NR_ORDEM_BEM_CANDIDATO` de 2014 em diante. O código escolhe pelo ano; o nome errado para o ano recusa o arquivo.
- Câmara: `uri` (de onde sai o ID do deputado), `nomeCivil`, `dataNascimento`, `cpf`.

A descrição do bem (`DS_BEM_CANDIDATO`), o tipo do bem e qualquer outro texto livre nunca são lidos nem publicados.

## Regras

- **Cargo.** Só entram linhas com `ANO_ELEICAO` igual ao ano do arquivo, `CD_CARGO` = `6` (deputado federal) e `NR_TURNO` = `1`. Candidaturas a outros cargos não aparecem, mesmo de quem hoje é deputado.
- **Chave da candidatura.** `CD_ELEICAO`, `SG_UF` e `SQ_CANDIDATO`. Numa candidatura a deputado federal, código ou sequencial que não seja número positivo, ou UF que não tenha duas letras, recusa o arquivo.
- **Valor.** `VR_BEM_CANDIDATO` precisa ser só dígitos, com vírgula e uma ou duas casas opcionais (`100000,01`, `19,9`, `0`). A soma é feita em centavos inteiros.
- **Formato recusado.** Valor com ponto de milhar, sinal, moeda, três casas ou vazio, ordem que não seja número positivo ou ordem repetida na mesma candidatura retêm a declaração inteira daquele ano (`retido`, motivo `bens-fora-do-formato`). Nenhum total parcial é publicado. O mesmo vale para uma soma acima do inteiro seguro.
- **Sem bens.** Candidatura vinculada sem nenhuma linha de bens fica como `sem-bens-publicados`, sem valor. R$ 0 só aparece quando o TSE publica itens que somam zero.
- **Duas capturas.** A execução baixa e deriva tudo duas vezes. Relatórios diferentes reprovam a auditoria e nada pode ser publicado.

## CPF

- O CPF é usado só em memória, para ligar a candidatura ao deputado. Não é gravado no relatório, na auditoria, na lista de revisão nem no site.
- Só conta um CPF de 11 dígitos com dígitos verificadores válidos. Campo vazio, mascarado ou com marcador de nulo (por exemplo `#NULO#`) é tratado como ausente, e o vínculo cai para nome e data de nascimento.
- `patrimonio.json` passa pela varredura de CPF antes de ser gravado. O campo `totalCents` fica fora dessa varredura, e só ele: é um inteiro validado, e um total de 11 dígitos pode coincidir com dígitos verificadores válidos. A varredura do site montado (`scan:cpf`, passo do `deploy:test`) não tem essa exceção; se um total assim aparecer, ela acusa e a entrada vai revisada para `config/cpf-allowlist.json`.

## Vínculo com o deputado

1. **CPF.** A candidatura é do deputado quando o CPF é o mesmo nas duas fontes, é único entre os deputados e único entre as candidaturas do ano, e as datas de nascimento não se contradizem.
2. **Nome e data.** Sem CPF de deputado correspondente, vale o nome civil (sem acentos, em maiúsculas, com ao menos duas palavras) mais a data de nascimento, desde que a combinação seja única entre os deputados e entre as candidaturas do ano, e que as duas fontes não tragam CPFs diferentes.

Fica retido (`retido`, sem total publicado) e entra na lista de revisão:

| Motivo | Caso |
| --- | --- |
| `candidatura-repetida` | a mesma chave de candidatura aparece em mais de uma linha |
| `cpf-repetido` | o CPF aparece em mais de um deputado ou em mais de uma candidatura do ano |
| `nome-data-repetido` | o mesmo nome e data de nascimento aparece em mais de uma candidatura do ano (mesmo que uma delas tenha CPF) ou em mais de um deputado |
| `nascimento-divergente` | CPF igual, datas de nascimento diferentes |
| `cpf-divergente` | nome e data iguais, CPFs diferentes nas duas fontes |
| `mais-de-uma-candidatura` | o mesmo deputado ligado a duas candidaturas a deputado federal no ano |
| `bens-fora-do-formato` | vínculo seguro, bens fora do formato (ver Regras) |

Candidatura que não toca nenhum deputado do cadastro não é listada.

## Lista de revisão

`review.json` traz `counts` (quantidade por motivo) e `items`, um por candidatura retida: `{deputyId, year, reason}`. `deputyId` é `null` quando não dá para dizer de qual deputado se trata (dois deputados com a mesma chave). O esquema é fechado: não cabe CPF, nome nem descrição de bem.

No site, todo deputado com item na lista e sem total publicado naquele ano aparece como `retido`, uma linha só, com o texto "Declaração em revisão" e sem valor. Isso vale para o vínculo ambíguo e para os bens fora do formato. Item com `deputyId` nulo não publica linha, e quem não tem candidatura nem item na lista aparece como "Sem candidatura vinculada com segurança".

## O que é publicado

`patrimonio.json`, por deputado presente no site e por eleição vinculada: o ano, a situação (`declarado`, `sem-bens-publicados` ou `retido`) e, só quando `declarado`, o total em centavos e a quantidade de bens. Por eleição: o link do conjunto de dados do TSE e a cobertura (deputados vinculados, com total disponível e no site). O método do vínculo não é publicado. Os valores são em reais da época e não são corrigidos.

A montagem recusa a publicação quando menos de 80% dos deputados do site têm candidatura vinculada na última eleição anterior ao ano da captura (`PATRIMONY_MIN_MATCHED_SHARE`). Declaração retida não conta como vínculo. Os arquivos da eleição do próprio ano da captura ainda mudam e não entram nessa conta.

## Falta

- Conferência independente antes de publicar: o supervisor compara uma amostra de totais com o DivulgaCandContas do TSE, candidatura por candidatura, pelo `SQ_CANDIDATO`. Enquanto isso não for feito e registrado, `patrimonyRun` não entra na configuração do `build:full`.
- O relatório não guarda o `SQ_CANDIDATO`. Hoje a conferência precisa localizar a candidatura no DivulgaCandContas pelo deputado e pelo ano, e os itens da lista de revisão com `deputyId` nulo não apontam para uma candidatura.
- As URLs, as colunas e os marcadores de CPF nulo acima são o que o código exige; a leitura dos arquivos reais de cada ano ainda não foi registrada aqui com data.
