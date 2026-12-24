# Atendente IA das compradoras (Fase 1)

Responde no WhatsApp as **compradoras** que mandam dúvida em texto livre e **não estão no acompanhamento da Bia**.
Usa um modelo barato pelo OpenRouter, sempre com triagem por palavras antes e travas depois.

**Status: DESLIGADO.** Textos e limites aprovados. O workflow existe no n8n, mas nada o chama. Para ligar, ver "Ligar" abaixo (precisa do "pode lançar").

- n8n: `Escola · Atendente IA (compradoras)`, id `nq8AJB1WLZ6kPh3l`, inativo.
- Regras e base de conhecimento (texto que vai para o modelo): [`prompt.md`](prompt.md). **Aprovado pelo dono em 24/12**, junto com a frase da oferta da Bia, o texto de foto sem legenda e os limites.
- Código dos nós: [`n8n/`](n8n/). O esqueleto do workflow está em `workflow-esqueleto.js`. Os 4 nós grandes ficam em arquivos próprios.

## Como funciona

```
entrada do WhatsApp (eb-whatsapp)
  └─ compradora, sem acompanhamento ativo, mensagem livre
       └─ chama este sub-workflow {telefone, tipo, texto, payload, wamid, nome}
            1. Contexto e limites (Postgres): produtos que ela tem, nome, dias desde a compra, últimas 6 mensagens,
               "equipe atendendo?", contadores de hoje e config (eb.cfg)
            2. Decidir (Code):
               - não comprou / equipe atendendo / reação ou figurinha → não responde
               - limite estourado → 1 aviso fixo de passagem pra equipe, depois silêncio até o dia seguinte
               - áudio → texto fixo "não consigo ouvir áudio"
               - foto ou vídeo sem legenda → texto fixo "me conta por escrito"
               - TRIAGEM POR PALAVRAS (a mesma do robô da Bia): dor, saúde, dinheiro, reclamação, golpe,
                 "não comprei" → texto fixo + passa pra equipe. Esses casos NUNCA chegam ao modelo.
               - acesso que continua sem funcionar depois de 1 orientação → equipe
               - o resto → monta o pedido ao modelo
            3. OpenRouter (modelo principal, com o reserva automático se o principal falhar)
            4. Ler resposta da IA: resposta vazia, maior que 500 caracteres, link que não é o do app ou preço em R$
               → troca pelo texto de equipe
            5. Envia no WhatsApp, registra em eb.events (ia_resposta / ia_limite, com custo em R$)
            6. Espelha no Chatwoot. Se passou pra equipe: marca eb.wa_humano por 12h (a IA fica quieta),
               etiqueta a conversa com `humano` + `ia` e abre a conversa na caixa 2
```

A IA não mexe na caixa do Chatwoot (nenhum AgentBot) e não muda nada do robô da Bia nem da régua.

## Limites (pedido do dono, 24/12)

Ficam em `eb.config`. Sem valor configurado, valem os padrões abaixo.

| Chave (`eb.cfg`) | Padrão | O que faz |
|---|---|---|
| `ia_max_respostas_dia` | 20 | respostas da IA por pessoa por dia (dia de São Paulo) |
| `ia_max_brl_dia` | 2 | **R$ 2 de gasto por pessoa por dia** |
| `ia_max_5min` | 5 | respostas por pessoa em 5 minutos (contra rajada) |
| `ia_teto_brl_dia` | 30 | teto de gasto do dia somando todo mundo |
| `ia_cambio` | 6 | dólar → real para o custo (o OpenRouter devolve o custo em US$) |
| `ia_modelo` | `google/gemini-3.1-flash-lite` | modelo principal |
| `ia_modelo_reserva` | `google/gemini-2.5-flash-lite` | modelo reserva |
| `acomp_vendendo` | (vazio) | `true` liga a frase que oferece a Bia (regra 5 do prompt). Ligar só quando o upsell estiver no ar |

Quando qualquer limite estoura, ela recebe **uma vez** "Vou ver isso com a equipe agora e já te retorno, tá? 💚",
a conversa vai pra equipe e a IA não responde mais naquele dia. Na prática o limite de 20 respostas bate antes do de R$ 2:
uma resposta custa cerca de R$ 0,004, então R$ 2 dariam umas 500 respostas.

Também: o modelo recebe no máximo 800 caracteres da mensagem e devolve no máximo 350 tokens. Os dados dela não ficam
guardados no provedor (`data_collection: deny`).

## Teste dos modelos (24/12, 50 frases inventadas, sem dado de cliente)

| Modelo | Respostas certas | US$ por 1.000 respostas | Observação |
|---|---|---|---|
| **google/gemini-3.1-flash-lite** (escolhido) | 48/50 (as 2 marcadas eram recusas certas de dieta) | 0,54 | ~1,1 s, segue o formato |
| google/gemini-2.5-flash-lite (reserva) | 43/50 | 0,13 | deixou passar um caso de cesárea |
| anthropic/claude-haiku | 40/50 | 0,39 | várias respostas vazias |
| openai/gpt-5-nano | 39/50 | 0,07 | manda tudo pra equipe; deixou passar cesárea |
| deepseek/deepseek-v4-flash | 38/50 | 0,09 | várias respostas vazias |

No volume de hoje (cerca de 70 mensagens de compradoras em 8 dias), o custo fica em **centavos por mês**.

## Ligar (só depois do "pode lançar")

1. **Credencial do OpenRouter no n8n.** O dono cria em Credentials → New → "OpenRouter" e cola a chave lá dentro.
   Nunca no chat. Depois abre o nó `OpenRouter` do workflow e escolhe essa credencial.
   Recomendado: no site do OpenRouter, colocar um limite de gasto mensal na chave (ex.: US$ 10).
2. Conferir no workflow que os nós do WhatsApp usam `WhatsApp · Efeito Biquíni` e os do Chatwoot `Chatwoot · API`.
3. **Ativar** o workflow (ele só roda quando outro workflow o chama).
4. **Ligar na entrada** (`eb-whatsapp`): mensagem de texto livre de quem tem compra paga, **não** está no acompanhamento
   ativo e **não** está com a equipe (`eb.wa_humano`) → Execute Workflow `nq8AJB1WLZ6kPh3l` com
   `{telefone, tipo, texto, payload, wamid, nome}`.
   - Quem está no acompanhamento continua indo para o robô da Bia.
   - "sair"/"parar" e os botões de template continuam com a entrada, como hoje.
   - Quem não comprou continua como hoje (não passa por aqui).
5. Primeiros dias: olhar no Chatwoot as conversas com etiqueta `ia` e em `eb.events`:
   ```sql
   select ts, props->>'entrada' msg, props->>'resposta' resp, props->>'equipe' equipe, props->>'fonte' fonte, props->>'custo_brl' brl
   from eb.events where name in ('ia_resposta','ia_limite') order by ts desc limit 50;
   ```

## Desligar / voltar atrás

Desativar o workflow `nq8AJB1WLZ6kPh3l` ou tirar a chamada na entrada. Nada no banco precisa ser desfeito
(só são gravados eventos `ia_resposta` / `ia_limite` e marcações de 12h em `eb.wa_humano`).
Para trocar de modelo sem mexer no workflow: `eb.config` → `ia_modelo`.
