# Presença em plenário

Fonte: a página "Presença em Plenário" de cada deputado no portal da Câmara, `https://www.camara.leg.br/deputados/{id}/presenca-plenario/{ano}`. É HTML, não um arquivo de dados abertos: os arquivos `eventosPresencaDeputados` só dizem quem registrou presença, cobrem 30 a 40% das sessões de plenário e não trazem ausências, justificativas nem o total de sessões esperadas. Dois passes, originais cifrados, resultado apenas para revisão.

## O que a página traz

- Uma tabela por dia: data, frequência em cada sessão do dia e a frequência do dia com a justificativa (por exemplo "Missão Autorizada").
- Um quadro de totais calculado pela Câmara pelo Ato da Mesa nº 191/2017, só no período de exercício do mandato: sessões deliberativas com Ordem do Dia iniciada, ausências não justificadas nessas sessões, dias com sessões deliberativas, dias com presença, dias com ausências justificadas e dias com ausências não justificadas, cada um com o percentual da própria Câmara.

## Regras

- Publica-se o quadro de totais da Câmara como está, com o nome de cada medida e o ano. O Clareia não recalcula o percentual nem cria um denominador próprio.
- A tabela por dia serve para conferir o quadro: os dias com presença, com ausência justificada e com ausência não justificada contados na tabela têm de bater com os totais do quadro. Diferença retém o deputado naquele ano.
- Justificativa aparece com o texto original da Câmara. O Clareia não julga se a justificativa é boa.
- Só plenário. Comissões ficam fora até haver histórico de quem era membro de cada comissão em cada data.
- Página sem quadro de totais, com quadro vazio ou com formato diferente retém o deputado naquele ano. Nada é estimado.
- Os dois passes têm de dar o mesmo resultado. Se a página mudar entre os passes, nada é aprovado.
- Conferência independente: para uma amostra de deputados e meses, as sessões marcadas como Presença na página têm de aparecer como presença na API (`/deputados/{id}/eventos`) quando a API tiver lista para aquela sessão. Sessões sem lista na API não contam contra a página.
- Presença não é ligada a despesas, votos ou projetos e não vira custo por presença.
- Leitura educada: no máximo uma página por segundo, identificação do Clareia no cabeçalho, nova tentativa só depois de espera.

## Publicação

O coletor e a auditoria (`npm run collect:attendance -- --local --year AAAA --run ID`) geram o relatório para revisão. Um ano só vai ao site quando a execução está em `attendanceRuns` de `config/full-site.json`; o build recusa a execução se a auditoria não passou, se não conferiu nenhum dia contra a API ou se o relatório mudou depois dela. Publica-se só o quadro de totais (`presenca.json` do ano), sem a tabela por dia: no perfil, a tabela da Câmara; no ranking, os dias com ausência não justificada, com as justificadas ao lado. Quem a Câmara diz não ter dado aparece como sem dado, nunca como zero.

A primeira coleta real ainda tem de confirmar o texto que a Câmara usa no dia com ausência não justificada: a página de exemplo não tem nenhum, e qualquer texto de presença ou ausência diferente de "Presença", "Presença (~)" e "Ausência" retém o deputado.
