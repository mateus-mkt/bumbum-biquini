# Mini VSL 2 · só a oferta (#2)

Rascunho para revisão. ~96 s (lead ~13 s + corpo ~84 s). Fica no topo de `/oferta/`; a página de vendas já está aberta embaixo (VTurb Padrão 17), então o vídeo não repete FAQ nem prova longa.

**Pitch:** em ~62 s, depois de T6 (hoje `config.videos.vsl2.pitchSeconds = 85`; proposta: ~62, hipótese a testar). O botão do topo (`#cta-top`) aparece no pitch.

## Leads (1 por A/B)

| Lead | Ângulo | Fala | Palavras | Clipes |
|---|---|---|---|---|
| A | Resultado pronto | "Seu ritual de vinte e um dias ficou pronto." + "Em dois minutos eu te mostro o que tem dentro e como ele acorda o seu bumbum." | 9 + 17 | 4 s + 8 s |
| B | Custo de seguir tentando | "Você já gastou com academia, creme e treino, e o bumbum continuou dormindo." + "Em dois minutos eu te mostro o que é diferente aqui." | 13 + 11 | 6 s + 4 s |
| C | Carnaval (sazonal; trocar depois de fev/2027) | "O Carnaval vem aí. São vinte e um dias pra você tentar do jeito certo, dessa vez." + "Em dois minutos eu te mostro o que tem dentro do seu ritual." | 16 + 12 | 8 s + 6 s |

## Corpo (único)

| # | Fala | Palavras | Insert / legenda |
|---|---|---|---|
| T1 | "Seu bumbum dormiu de tanto você ficar sentada, e o agachamento só trabalhou a coxa. A solução é acordar ele primeiro." | 21 | Legenda: **ACORDA PRIMEIRO** |
| T2 | "O Efeito Biquíni é um ritual de sete minutos, feito deitada na cama, antes de levantar. É sempre o mesmo, todo dia." | 22 | Tela do app (`mockup-app.webp`) |
| T3 | "Fica tudo num app: você abre, aperta o play e a voz te guia em cada movimento. Sem academia e sem equipamento." | 22 | Gravação de tela do ritual (Playwright em `/app/`) |
| T4 | "A ideia é: no dia três, sentir o bumbum trabalhar subindo escada. Na primeira semana, a calça veste diferente atrás." | 20 | Linha do tempo em legenda (dia 3, semana 1) |
| T5 | "Na segunda semana, legging e short param de sobrar. No dia vinte e um, a meta é parar de esconder o bumbum." | 22 | Linha do tempo (semana 2, dia 21) |
| T6 | "Cada corpo responde de um jeito, mas o caminho é o mesmo pra todas: acordar primeiro, treinar depois." | 18 | Foto real autorizada (`provas/p2`), sem rótulo de resultado |
| **pitch** | | | |
| T7 | "Junto vão três bônus: Pose de Biquíni, Bumbum na Rua, e Biquíni Certo, que mostra o modelo que valoriza o seu formato." | 22 | Capas dos 3 bônus (`capa-pose/rua/certo.webp`) |
| T8 | "Pensa no que você já gastou com academia, creme e clínica. Aqui é menos que um mês de academia." | 19 | só se o preço do front < mensalidade citada (hoje R$47 < R$110) |
| T9 | "E o risco é todo nosso: são sete dias de garantia. Se não sentir o bumbum acordar, ou não gostar, devolvemos tudo." | 22 | Selo "7 dias" |
| T10 | "Você não precisa decidir agora se vai funcionar. Só testar por sete dias. O botão tá aí embaixo: toca nele e começa." | 22 | Seta para o botão |

Corpo ≈ 210 palavras ≈ 84 s. O preço fica no botão e na página, nunca na fala.

## Direção para o gerador

Igual à VSL 1: mesma apresentadora, mesma cama, mesmo plano. Em T7–T10 (pós-pitch) mudar só o tom: mais direto, olhar na lente, meio sorriso ao final de cada trecho, sem falar.

## Checagem

- [ ] Bônus e garantia batem com `config.bonus` e a seção de garantia de `oferta/index.html` (7 dias).
- [ ] T8: preço atual realmente menor que 1 mês de academia (`config.ancoragem.academiaMes`).
- [ ] Linha do tempo confirmada pelo dono (briefing, item 5).
- [ ] Sem vaga, relógio, "sai do ar", preço em reais.
- [ ] Lead C só enquanto o Carnaval fizer sentido.
