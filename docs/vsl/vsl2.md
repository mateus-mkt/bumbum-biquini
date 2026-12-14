# Mini VSL 2 · só a oferta (#2) · v4

Rascunho. ~95 s (abertura ~13 s + corpo ~82 s). Topo de `/oferta/`; a página de vendas já está aberta embaixo.

**Pitch** depois de T6 (`videos.vsl2.pitchSeconds = 53`). Os botões do topo e fixo aparecem no pitch; reservas: vídeo com erro ou sem tocar em 5 s, rolou até a oferta, ou 70 s. Antes de a pessoa ver o preço, esses botões rolam até ele (`site/assets/js/oferta.js`). O vídeo cabe inteiro na 1ª dobra, logo abaixo do headline.

**Regra de tom (VTurb, copy Padrão 6):** agressão no vilão (treino comum, creme, clínica que não acordam o bumbum), absolvição, confronto na decisão. Nada de culpar pelo problema.

## Aberturas (1 por A/B)

| Lead | Ângulo | Fala | Pal. | Clipes |
|---|---|---|---|---|
| A | Decisão | "Seu ritual ficou pronto." + "Agora a decisão é sua: acorda esse bumbum ou segue igual. Em dois minutos eu te mostro como." | 4 + 18 | 4 s + 8 s |
| B | Vilão + absolvição | "Academia, creme, clínica, treino de YouTube. Nenhum acordou esse bumbum. Não é culpa sua: faltou o primeiro passo." + "Fica dois minutos e eu te mostro o passo que ninguém te mandou fazer." | 19 + 14 | 8 s + 6 s |
| C | Carnaval (sazonal; trocar depois de fev/2027) | "Carnaval vem aí. Vai de canga de novo? Ou vai fazer o que ninguém te ensinou?" + "Fica dois minutos que eu te mostro." | 15 + 7 | 6 s + 4 s |

## Corpo (único)

| # | Fala | Pal. | Insert / legenda |
|---|---|---|---|
| T1 | "Resumindo: seu bumbum dormiu, e o treino que te passaram só fez a coxa crescer. Acorda ele primeiro, ou fica igual." | 21 | **ACORDA PRIMEIRO** |
| T2 | "O Efeito Biquíni: sete minutos, deitada na cama, antes de levantar. O mesmo ritual todo dia. Sem enrolação." | 18 | `mockup-app.webp` |
| T3 | "Tudo num app. Aperta o play e a voz te guia em cada movimento. Sem academia, sem equipamento, sem complicação." | 19 | gravação de tela do ritual |
| T4 | "O plano: dia três, você sente o bumbum trabalhar na escada. Primeira semana, a calça veste diferente atrás." | 18 | linha do tempo |
| T5 | "Segunda semana, legging e short param de sobrar. Dia vinte e um, a meta: parar de esconder o bumbum." | 19 | linha do tempo |
| T6 | "Cada corpo responde de um jeito. O caminho é o mesmo: acordar primeiro, treinar depois. O treino comum pula essa etapa." | 21 | **sequência de antes e depois reais** (`provas/p2`, `p3`, `p4`), legenda **ELAS ACORDARAM. SUA VEZ.** |
| **pitch** | | | |
| T7 | "E você leva três bônus: Pose de Biquíni, Bumbum na Rua, e Biquíni Certo, pro modelo que valoriza o seu formato." | 21 | capas dos 3 bônus |
| T8 | "Faz a conta: academia, creme, clínica. Quanto já foi, e o bumbum continuou dormindo? Aqui é menos que um mês de academia." | 22 | só se preço < mensalidade citada |
| T9 | "E o risco é todo nosso: sete dias de garantia. Não sentiu o bumbum acordar, ou não gostou? Devolvemos tudo." | 20 | selo "7 dias" |
| T10 | "Sem risco, a única coisa que você perde é a vaga. Tá acabando. Última chance dessa turma. Toca no botão aí embaixo." | 22 | seta para o botão; legenda **ÚLTIMA CHANCE DA TURMA** |
| T11 | "Ou você entra agora, ou fica mais um mês com o bumbum dormindo. Você decide." | 15 | `provas/p5`, `p6` rápido ao fundo |

## Direção para o gerador

Igual à VSL 1. Abertura B: olhar caloroso no "não é culpa sua". Pós-pitch (T7–T11): mais seco, queixo firme, sem sorriso até o último clipe.

## Checagem

- [ ] Bônus e garantia batem com `config.bonus` e a seção de garantia (7 dias).
- [ ] T8: preço atual < `config.ancoragem.academiaMes`.
- [ ] Linha do tempo conferida com o dono.
- [ ] Nenhuma frase culpa pelo problema (só cobra a decisão).
- [ ] Lead C só enquanto o Carnaval fizer sentido.

## Imagens atualizadas (14/12)

O `site/assets/video/vsl2.mp4` no ar foi corrigido **por cima do mp4 já editado** (sem os clipes originais), com `scripts/vsl-edit/patch_vsl2.py`:
- **T2:** o print do app antigo ("Bom dia, Linda. Não levanta ainda.") virou o app atual (`scripts/vsl-edit/assets/mockup-app-v3.png`, gerado por `shot_app.mjs` + `mockup_app.py`).
- **T7:** os 3 cartões chapados com emoji viraram as capas que o app usa (`capa-pose-v2`, `capa-rua-v2`, `capa-certo-v2`). Cada capa agora entra junto com a legenda do nome (antes vinha ~0,4 s adiantada); a do Biquíni Certo fica até o fim da frase (+0,8 s, com o mesmo escurecimento).
- Áudio idêntico (MD5 do áudio decodificado igual), mesma duração e quadros (2.679), quadros fora dos trechos com PSNR médio 45,9 dB. `config.videos.vsl2.src` com `?v=2` para furar cache.

`edit_vsl2.py` já aponta para as imagens novas (`mockup-app-v3.png`, `capa-*-v2.webp`), caso a VSL 2 seja reeditada a partir dos clipes. A sincronia das capas com a fala no `edit_vsl2.py` (frações `t0/t1` de T7) continua a antiga.
