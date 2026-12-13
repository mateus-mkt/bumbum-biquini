# Mini VSL 2 · só a oferta (#2) · v3 agressiva

Rascunho. ~95 s (lead ~13 s + corpo ~82 s). Topo de `/oferta/`; a página de vendas já está aberta embaixo.

**Pitch** em ~62 s, depois de T6 (hoje `videos.vsl2.pitchSeconds = 85`; proposta ~62, a testar). O botão do topo aparece no pitch.

Tom: ultimato, "faz a conta", sem desculpa, custo de continuar igual, risco zero pela garantia de 7 dias.

## Leads (1 por A/B)

| Lead | Ângulo | Fala | Pal. | Clipes |
|---|---|---|---|---|
| A | Ultimato | "Seu ritual ficou pronto." + "Vou ser direta: ou você acorda esse bumbum agora, ou vai continuar pagando academia pra treinar só a coxa." | 4 + 19 | 4 s + 8 s |
| B | Dinheiro jogado fora | "Quanto dinheiro você já jogou fora em academia, creme e clínica, com o bumbum igual?" + "Fica dois minutos e eu te mostro o passo que ninguém te mandou fazer." | 15 + 14 | 6 s + 6 s |
| C | Carnaval (sazonal; trocar depois de fev/2027) | "Carnaval vem aí. Vai de canga de novo? Ou vai fazer o que ninguém te ensinou?" + "Fica dois minutos que eu te mostro." | 15 + 7 | 6 s + 4 s |

## Corpo (único)

| # | Fala | Pal. | Insert / legenda |
|---|---|---|---|
| T1 | "Resumindo: seu bumbum dormiu e o agachamento só fez a coxa crescer. Acorda ele primeiro, ou continua no mesmo lugar." | 20 | **ACORDA PRIMEIRO** |
| T2 | "O Efeito Biquíni: sete minutos, deitada na cama, antes de levantar. O mesmo ritual todo dia. Sem enrolação." | 18 | `mockup-app.webp` |
| T3 | "Tudo num app. Aperta o play e a voz te guia em cada movimento. Sem academia, sem equipamento, sem desculpa." | 20 | gravação de tela do ritual |
| T4 | "O plano: dia três, você sente o bumbum trabalhar na escada. Primeira semana, a calça veste diferente atrás." | 18 | linha do tempo |
| T5 | "Segunda semana, legging e short param de sobrar. Dia vinte e um, a meta: parar de esconder o bumbum." | 19 | linha do tempo |
| T6 | "Cada corpo responde de um jeito. O caminho é o mesmo: acordar primeiro, treinar depois. Quem pula essa etapa repete o erro." | 22 | **sequência de antes e depois reais** (`provas/p2`, `p3`, `p4`), legenda **ELAS ACORDARAM. SUA VEZ.** |
| **pitch** | | | |
| T7 | "E você leva três bônus: Pose de Biquíni, Bumbum na Rua, e Biquíni Certo, pro modelo que valoriza o seu formato." | 21 | capas dos 3 bônus |
| T8 | "Faz a conta: academia, creme, clínica. Você já gastou quanto sem o bumbum acordar? Aqui é menos que um mês de academia." | 22 | só se preço < mensalidade citada |
| T9 | "E o risco é todo nosso: sete dias de garantia. Não sentiu o bumbum acordar, ou não gostou? Devolvemos tudo." | 20 | selo "7 dias" |
| T10 | "Sem risco, a única coisa que você perde é a vaga. Tá acabando. Última chance dessa turma. Toca no botão aí embaixo." | 22 | seta para o botão; legenda **ÚLTIMA CHANCE DA TURMA** |
| T11 | "Ou você entra agora, ou fica mais um mês com o bumbum dormindo. Você decide." | 15 | `provas/p5`, `p6` rápido ao fundo |

## Direção para o gerador

Igual à VSL 1. Pós-pitch (T7–T10): mais seco, queixo firme, sem sorriso até o último clipe.

## Checagem

- [ ] Bônus e garantia batem com `config.bonus` e a seção de garantia (7 dias).
- [ ] T8: preço atual < `config.ancoragem.academiaMes`.
- [ ] Linha do tempo conferida com o dono.
- [ ] Lead C só enquanto o Carnaval fizer sentido.
