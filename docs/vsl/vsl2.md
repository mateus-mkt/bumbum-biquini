# Mini VSL 2 · só a oferta (#2) · v5 (mecanismo da solução)

Rascunho para gerar. ~105 s (abertura 8 s + corpo 12 × ~8 s). Topo de `/oferta/`. Substitui a v4: o `site/assets/video/vsl2.mp4` no ar ainda é a v4.

**Pitch** depois de T7 (~64 s, ~2/3 do vídeo; Estrutura 11). Ao trocar o mp4, ajustar `videos.vsl2.pitchSeconds` (hoje 53) para o segundo real em que T8 começa no vídeo montado.

**O que mudou da v4:** o corpo antes do pitch deixa de ser lista de comodidades ("sem academia, sem equipamento") e passa a ser o mecanismo da solução em 3 frases: deitada a coxa fica de fora (T2) → o Efeito Biquíni manda o comando direto pro bumbum (T3) → ligado cedo, ele trabalha o dia inteiro; quem treina é o seu dia (T4). A linha do tempo vira **sinal** do mecanismo ("é o sinal de que acordou").

## Aberturas (1 por A/B)

| Lead | Ângulo | Fala | Pal. |
|---|---|---|---|
| A | Decisão | "Seu ritual ficou pronto. Agora a decisão é sua: acorda esse bumbum ou segue igual. Em dois minutos eu te mostro como." | 22 |
| B | Pergunta paradoxal | "Tem mulher que nunca pisou na academia e tem mais bumbum que quem agacha. Em dois minutos eu te mostro por quê." | 22 |
| C | Vilão + absolvição | "Academia, creme, clínica, YouTube. Nada acordou o bumbum. Não é culpa sua. Em dois minutos eu te mostro o que faltou." | 21 |

## Corpo (único)

| # | Fala | Pal. | Insert / legenda |
|---|---|---|---|
| T1 | "Resumindo: sentada o dia todo, seu bumbum desligou, e a coxa rouba o trabalho dele. Por isso o agachamento só cresceu coxa." | 22 | **A COXA ROUBA O TRABALHO DELE** |
| T2 | "E treinar mais pesado não resolve. Em pé a coxa sempre ganha. Deitada, de joelho dobrado, ela fica de fora." | 20 | **DEITADA, A COXA FICA DE FORA** |
| T3 | "Esse é o Efeito Biquíni: sete minutos deitada na cama, antes de levantar, com o comando indo direto pro bumbum." | 20 | `mockup-app-v3.png` |
| T4 | "Por que de manhã? Ligado cedo, ele trabalha em cada degrau, cada vez que você levanta. Quem treina é o seu dia." | 22 | **QUEM TREINA É O SEU DIA** |
| T5 | "Tudo num app: aperta o play e a voz te guia em cada movimento. Sem academia, sem equipamento, sem sair da cama." | 22 | gravação de tela do ritual |
| T6 | "Dia três, você sente o bumbum na escada: é o sinal de que acordou. Primeira semana, a calça veste diferente atrás." | 21 | linha do tempo |
| T7 | "Dia vinte e um, a meta: parar de esconder o bumbum. Cada corpo responde de um jeito, mas o caminho é esse." | 22 | **sequência de antes e depois reais** (`provas/p2`, `p3`, `p4`), legenda **ELAS ACORDARAM. SUA VEZ.** |
| **pitch** | | | |
| T8 | "E você leva três bônus: Pose de Biquíni, Bumbum na Rua, e Biquíni Certo, pro modelo que valoriza o seu formato." | 21 | capas dos 3 bônus |
| T9 | "Faz a conta: academia, creme, clínica. Quanto já foi, e o bumbum continuou dormindo? Aqui é menos que um mês de academia." | 22 | só se preço < mensalidade citada |
| T10 | "E o risco é todo nosso: sete dias de garantia. Não sentiu o bumbum acordar, ou não gostou? Devolvemos tudo." | 20 | selo "7 dias" |
| T11 | "Sem risco, a única coisa que você perde é a vaga. Tá acabando. Última chance dessa turma. Toca no botão aí embaixo." | 22 | seta para o botão; legenda **ÚLTIMA CHANCE DA TURMA** |
| T12 | "Ou você acorda esse bumbum agora, ou passa mais um mês com a coxa fazendo o trabalho dele. Você decide." | 20 | `provas/p5`, `p6` rápido ao fundo |

## Direção para o gerador

Igual à VSL 1. Lead C: olhar caloroso no "não é culpa sua". T2–T4: tom de quem explica uma descoberta simples. Pós-pitch (T8–T12): mais seco, queixo firme, sem sorriso até o último clipe.

## Depois de gerar

- Trocar `site/assets/video/vsl2.mp4` (`config.videos.vsl2.src` com `?v=3`) e `pitchSeconds`.
- Projeto no gerador: "Efeito Biquíni · VSL 2 v5 (mecanismo)".
