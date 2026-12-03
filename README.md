# Máquina do Tempo do Câmbio

Um conversor de moedas que viaja no tempo. Em vez de só dizer quanto vale hoje, mostra **quanto o seu dinheiro valia em qualquer dia desde 2000** e compara com hoje. Você arrasta o cursor pelo gráfico do histórico e o valor convertido, a cotação e a variação se atualizam na hora.

Os dados vêm da [Frankfurter](https://frankfurter.dev), que publica as cotações do Banco Central Europeu. Não precisa de chave de API.

Feito em HTML, CSS e JavaScript puro (módulos ES), sem build e sem dependências.

## O que dá para fazer

- Escolher o valor, as duas moedas e uma data (ou arrastar o cursor no gráfico, ou usar as setas do teclado).
- Ver lado a lado **naquele dia** e **hoje**, com a variação do período.
- Trocar o período do gráfico: 3M, 1A, 5A, 10A ou tudo.
- Ver máxima, mínima e média do período e pular direto para o dia de cada uma.
- Viajar com um clique para marcos datados (Euro nas ruas, crise de 2008, Copa de 2014, Brexit, pandemia, Copa de 2022) ou "há 1, 5, 10, 20 anos".
- Copiar um link que abre o app na mesma data, par e valor (`#USD/BRL/2020-03-11/100`).

## Como funciona

- **Uma requisição por par.** `GET /v1/1999-01-04..?base=USD&symbols=BRL` devolve o histórico diário inteiro (cerca de 6.900 dias, 190 KB). Depois disso, mudar de data, de período ou de valor não usa rede.
- **Inverter é instantâneo.** Ao trocar USD→BRL por BRL→USD, o app usa 1/x da série que já tem.
- **Fim de semana e feriado** caem no último dia útil anterior, e o app avisa quando isso acontece.
- **Gráfico em SVG puro.** Para períodos longos, desenha um ponto por coluna de pixel (mínimo e máximo), então nenhum pico se perde.

## Estados de dado que muda

| Estado | O que o usuário vê |
| --- | --- |
| Carregando | Esqueleto animado no lugar do gráfico |
| Pronto | Gráfico, comparação e estatísticas |
| API caiu, com histórico salvo | Último histórico do `localStorage` (até 4 pares), com aviso e botão "Atualizar" |
| API caiu, sem histórico salvo | Mensagem de erro e botão "Tentar de novo" |
| Mesma moeda dos dois lados | Pedido para escolher moedas diferentes |
| Valor inválido | Mensagem no campo, sem quebrar o resto |

Também há timeout de 15 s e proteção contra respostas atrasadas quando o usuário troca de par rapidamente.

## Como rodar

Como usa módulos ES, precisa de um servidor local (não funciona abrindo o `index.html` direto):

```powershell
python -m http.server 5173
```

Depois acesse http://localhost:5173.

## Estrutura

```
index.html     estrutura da página
style.css      estilos
js/api.js      Frankfurter, cache em memória e localStorage, busca por data
js/chart.js    gráfico SVG com cursor (mouse, toque e teclado)
js/app.js      estado, renderização, eventos e link compartilhável
```

## Limites

- As cotações são **nominais**: não são corrigidas pela inflação.
- Os dados são do BCE: cerca de 30 moedas, dias úteis, histórico a partir de 2000 para o real (1999 para moedas mais antigas).
- Uso informativo, não é recomendação financeira.
