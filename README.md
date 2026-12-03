# Máquina do Tempo do Câmbio

Um conversor de moedas que viaja no tempo. Em vez de só dizer quanto vale hoje, mostra **quanto o seu dinheiro valia em qualquer dia desde 2000**, compara com hoje e conta o que aconteceu com todas as outras moedas no meio do caminho.

**Experimente online:** https://henrique-cr0.github.io/Conversor-De-Moedass/

Os dados vêm da [Frankfurter](https://frankfurter.dev), que publica as cotações do Banco Central Europeu. Não precisa de chave de API.

Feito em HTML, CSS e JavaScript puro (módulos ES), sem build e sem dependências.

## O que dá para fazer

- **Voltar no tempo:** arraste o cursor no gráfico, escolha uma data ou use as setas do teclado. O valor convertido, a cotação e a variação se atualizam na hora.
- **▶ Reproduzir:** o cursor anda sozinho até hoje e você assiste ao valor mudar. Qualquer interação pausa.
- **Naquele dia × hoje:** duas cartas lado a lado, com a variação do período.
- **Placar das moedas:** quanto a sua moeda valorizou ou desvalorizou contra *todas* as outras desde o dia escolhido, em barras divergentes. Clique numa moeda para comparar com ela.
- **Curiosidades:** em que percentil da história estava a cotação do dia (mais cara que X% dos dias) e a última vez que ela esteve mais alta e mais baixa que hoje, com atalho para ir até lá.
- **Imagem para compartilhar:** gera um cartão 1080×1350 (formato de post) com a comparação e o gráfico. Usa a folha de compartilhar do celular quando existe; senão, baixa o PNG.
- **Instalável e offline (PWA):** dá para instalar no celular. O app abre sem internet e mostra o último histórico salvo.
- Período do gráfico (3M, 1A, 5A, 10A, tudo), máxima, mínima e média, marcos datados (crise de 2008, Copa de 2014, Brexit, pandemia...) e link que abre o app na mesma data, par e valor (`#USD/BRL/2020-03-11/100`).

## Como funciona

- **Uma requisição por par.** `GET /v1/1999-01-04..?base=USD&symbols=BRL` devolve o histórico diário inteiro (cerca de 6.900 dias, 190 KB). Mudar de data, de período ou de valor depois disso não usa rede.
- **Inverter é instantâneo.** USD→BRL vira BRL→USD usando 1/x da série que já está carregada.
- **Placar com duas requisições.** `GET /v1/{data}?base=USD` e `GET /v1/latest?base=USD` trazem todas as moedas de uma vez. Só entram moedas que existem nas duas datas, então moedas extintas (marco alemão, tolar...) ficam de fora. Ao arrastar o gráfico, só a última data parada é buscada.
- **Barras em escala de raiz do log-razão:** +100% e −50% pesam igual, e uma moeda extrema como a lira turca não esmaga as outras.
- **Fim de semana e feriado** caem no último dia útil anterior, e o app avisa.
- **Gráfico em SVG puro**, com um ponto por coluna de pixel (mínimo e máximo), então nenhum pico se perde.

## Estados de dado que muda

| Estado | O que o usuário vê |
| --- | --- |
| Carregando | Esqueleto animado no lugar do gráfico e do placar |
| Pronto | Gráfico, comparação, curiosidades, placar e estatísticas |
| API caiu, com histórico salvo | Último histórico do `localStorage` (até 4 pares), com aviso e botão "Atualizar" |
| API caiu, sem histórico salvo | Mensagem de erro e botão "Tentar de novo" |
| API caiu só no placar | O resto do app segue funcionando; o placar mostra o erro com "Tentar de novo" |
| Mesma moeda dos dois lados | Pedido para escolher moedas diferentes |
| Valor inválido | Mensagem no campo, sem quebrar o resto |

Também há timeout de 15 s e proteção contra respostas atrasadas quando o usuário troca de par ou de data rapidamente.

## Como rodar

Como usa módulos ES e service worker, precisa de um servidor local (não funciona abrindo o `index.html` direto):

```powershell
python -m http.server 5173
```

Depois acesse http://localhost:5173.

Testes das funções de cálculo (Node 20 ou mais novo):

```powershell
npm test
```

## Estrutura

```
index.html           estrutura da página
style.css            estilos
sw.js                service worker (abre offline)
manifest.webmanifest instalação como app
icons/               ícones do app
js/api.js            Frankfurter, cache em memória e localStorage, busca por data
js/chart.js          gráfico SVG com cursor (mouse, toque e teclado)
js/scoreboard.js     placar de todas as moedas
js/player.js         reprodução da viagem no tempo
js/card.js           imagem para compartilhar (canvas)
js/stats.js          cálculos puros: percentil, "última vez", ranking, etc.
js/app.js            estado, renderização, eventos e link compartilhável
tests/               testes de js/stats.js
```

## Limites

- As cotações são **nominais**: não são corrigidas pela inflação.
- Os dados são do BCE: cerca de 30 moedas, dias úteis, histórico a partir de 2000 para o real (1999 para moedas mais antigas).
- O percentil e as "últimas vezes" descrevem o passado e não indicam o que vai acontecer. Uso informativo, não é recomendação financeira.
