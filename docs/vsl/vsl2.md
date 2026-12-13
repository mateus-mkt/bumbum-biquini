# Mini VSL 2 · só a oferta (#2) · v2 agressiva

Rascunho. ~95 s (lead ~13 s + corpo ~82 s). Topo de `/oferta/`; a página de vendas já está aberta embaixo, então o vídeo não repete FAQ nem prova longa.

**Pitch** em ~62 s, depois de T6 (hoje `videos.vsl2.pitchSeconds = 85`; proposta ~62, hipótese a testar). O botão do topo aparece no pitch.

Tom: "faz a conta", "ou acorda ou continua igual", sem desculpa, perda de seguir como está. Tudo verdadeiro: o risco é zero por causa da garantia de 7 dias real.

## Leads (1 por A/B)

| Lead | Ângulo | Fala | Pal. | Clipes |
|---|---|---|---|---|
| A | Ultimato | "Seu ritual ficou pronto." + "Eu vou ser direta: ou você acorda esse bumbum agora, ou continua pagando academia pra treinar só a coxa." | 4 + 19 | 4 s + 8 s |
| B | Dinheiro jogado fora | "Quanto você já jogou fora em academia, creme e clínica, com o bumbum igual?" + "Fica dois minutos. Vou te mostrar o passo que ninguém te mandou fazer." | 14 + 14 | 6 s + 6 s |
| C | Carnaval (sazonal; trocar depois de fev/2027) | "O Carnaval vem aí. Você vai de canga de novo, ou vai tentar o jeito certo?" + "Fica dois minutos e eu te mostro o jeito." | 15 + 9 | 6 s + 4 s |

## Corpo (único)

| # | Fala | Pal. | Insert / legenda |
|---|---|---|---|
| T1 | "Resumindo: seu bumbum dormiu, e o agachamento só trabalhou a coxa. Ou você acorda ele primeiro, ou continua no mesmo lugar." | 21 | **ACORDA PRIMEIRO** |
| T2 | "O Efeito Biquíni: sete minutos, deitada na cama, antes de levantar. O mesmo ritual todo dia. Sem enrolação." | 18 | `mockup-app.webp` |
| T3 | "Tudo num app. Aperta o play e a voz te guia em cada movimento. Sem academia, sem equipamento, sem desculpa." | 20 | gravação de tela do ritual |
| T4 | "O plano: dia três, você sente o bumbum trabalhar na escada. Primeira semana, a calça veste diferente atrás." | 18 | linha do tempo |
| T5 | "Segunda semana, legging e short param de sobrar. Dia vinte e um, a meta: parar de esconder o bumbum." | 19 | linha do tempo |
| T6 | "Cada corpo responde de um jeito, mas o caminho é o mesmo pra todas: acordar primeiro, treinar depois." | 18 | foto real (`provas/p2`) sem rótulo de resultado |
| **pitch** | | | |
| T7 | "E você leva três bônus: Pose de Biquíni, Bumbum na Rua, e Biquíni Certo, pro modelo que valoriza o seu formato." | 21 | capas dos 3 bônus |
| T8 | "Faz a conta: academia, creme, clínica. Quanto você já gastou sem o bumbum acordar? Aqui é menos que um mês de academia." | 22 | só se preço < mensalidade citada |
| T9 | "E o risco é todo nosso: sete dias de garantia. Não sentiu o bumbum acordar, ou não gostou? Devolvemos tudo." | 20 | selo "7 dias" |
| T10 | "Então não tem desculpa. Você testa sete dias sem risco, ou continua como tá. O botão tá aí embaixo. Toca." | 20 | seta para o botão |

## Direção para o gerador

Igual à VSL 1. Pós-pitch (T7–T10): mais seco e direto, queixo firme, sem sorriso até o último clipe.

## Checagem

- [ ] Bônus e garantia batem com `config.bonus` e a seção de garantia (7 dias).
- [ ] T8: preço atual < `config.ancoragem.academiaMes`.
- [ ] Linha do tempo confirmada pelo dono.
- [ ] Sem vaga, relógio, "sai do ar", preço em reais.
- [ ] Lead C só enquanto o Carnaval fizer sentido.
