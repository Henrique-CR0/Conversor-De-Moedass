# Conversor de Moedas

Converte entre moedas (padrão: dólar → real) usando cotações reais da [Frankfurter](https://frankfurter.dev), que publica os dados do Banco Central Europeu. Não precisa de chave de API.

Feito em HTML, CSS e JavaScript puro, sem build nem dependências.

## O que o projeto ensina: tratar dado que muda

Os dados vêm de uma API externa, então a tela precisa lidar com todos os estados:

| Estado | O que o usuário vê |
| --- | --- |
| **Carregando** | Esqueleto animado no lugar do resultado |
| **Sucesso** | Valor convertido, cotação usada e a data dela |
| **API caiu, com cotação salva** | Última cotação do `localStorage`, com aviso amarelo e botão "Atualizar" |
| **API caiu, sem cotação salva** | Mensagem de erro e botão "Tentar de novo" |
| **Valor inválido** | Mensagem no campo, sem chamar a API |

Outros cuidados:

- Timeout de 8 s nas requisições.
- Ao trocar de moeda rápido, a requisição anterior é cancelada e a resposta atrasada é ignorada.
- Digitar o valor não faz requisição: o app guarda a cotação de 1 unidade e multiplica localmente.
- Aceita `1250.50` e `1.250,50`.

## Como rodar

Abra o `index.html` no navegador, ou sirva a pasta:

```powershell
python -m http.server 5173
```

Depois acesse http://localhost:5173.

## Estrutura

```
index.html   estrutura da página
style.css    estilos e animação de loading
app.js       busca na API, estados e renderização
```

## API

- Cotação: `GET https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL`
- Moedas: `GET https://api.frankfurter.dev/v1/currencies`
