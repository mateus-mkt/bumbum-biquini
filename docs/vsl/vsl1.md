# Mini VSL 1 · o ritual (#1) · v4

Rascunho. ~62 s (abertura ~10 s + corpo ~52 s). Trechos ≤ 22 palavras (gerador: ≤ 8 s por clipe, corte seco). Contagem à mão.

**Regra de tom (VTurb, copy Padrão 6):** agressão contra o **vilão** (treino que ignora o bumbum dormindo, ficar sentada o dia todo), **absolvição** da espectadora ("não é culpa sua"), e confronto direto só na **decisão** (pitch/CTA). Nunca culpar por ter o problema.

Entrega as 3 promessas da tela `compromisso`: (a) T1–T3, (b) T4–T5, (c) T6–T8.

## Aberturas (1 por A/B no VTurb)

| Lead | Ângulo | Fala | Pal. | Clipes |
|---|---|---|---|---|
| A | Vilão: quem te mandou agachar | "Quem te mandou agachar nunca falou que o seu bumbum tá dormindo. Por isso só a coxa cresce. Fica um minuto." | 21 | 1 × 8 s |
| B | Absolvição + mistério | "Anos de academia e o bumbum continua reto. A culpa não é sua. Em um minuto eu te mostro de quem é." | 22 | 1 × 8 s |
| C | Basta + absolvição | "Canga amarrada, luz apagada, risada fingida. Chega. Não é culpa sua. Em um minuto eu te mostro por quê." | 19 | 1 × 8 s |

## Corpo (único)

| # | Fala | Pal. | Insert / legenda |
|---|---|---|---|
| T1 | "Escuta: não é genética e não é preguiça. Seu bumbum dormiu de tanto ficar sentada, e ninguém te avisou." | 19 | **NÃO É GENÉTICA. ELE DORMIU.** |
| T2 | "Ele virou funcionário que dorme no expediente. A coxa faz o trabalho dele, em dobro. Por isso ela cresce e ele some." | 22 | ilustração funcionário × coxa |
| T3 | "E o treino que te passaram ignora isso. Manda agachar pesado num bumbum dormindo. Primeiro acorda, depois treina. Nessa ordem." | 20 | **PRIMEIRO ACORDA. DEPOIS TREINA.** |
| T4 | "São sete minutos, deitada na cama, antes de levantar. Sem academia, sem peso, sem equipamento. Cabe na sua manhã." | 19 | tela do app (`/app/`) |
| T5 | "Olha o primeiro movimento: deitada, joelhos dobrados, aperta o bumbum por três segundos e solta. Só ele. Coxa e barriga soltas." | 21 | ilustração do passo "Acorda o bumbum" (`ritual-svg.js`) |
| T6 | "Dia três: você sente o bumbum trabalhar na escada. Primeira semana: a calça veste diferente atrás. Esse é o plano." | 20 | **antes e depois real em tela cheia** (`provas/p1`, depois `p2`), legenda **MESMA MULHER. BUMBUM ACORDADO.** |
| T7 | "Dia vinte e um: a meta é você parar de se esconder. Cada corpo responde de um jeito. Ninguém muda sem começar." | 22 | linha do tempo |
| T8 | "As vagas dessa turma estão acabando. Agora a decisão é sua: toca em continuar meu teste e acorda esse bumbum hoje." | 21 | seta para o botão; legenda **VAGAS ACABANDO** |

## Direção para o gerador

Mesma apresentadora, mesma cama, mesmo plano. Olhar na lente, queixo firme, tom direto ("confident, matter-of-fact", nunca "slowly"). Nas aberturas B e C, suavizar o rosto no "não é culpa sua" (olhar caloroso), e firmar de novo no T8. Depois da última palavra, segura o olhar com meio sorriso, boca fechada. Mão aberta na frente do peito; nunca na barriga/lombar.

## Checagem

- [ ] (a) T1–T3, (b) T4–T5, (c) T6–T8 cobrem a tela `compromisso`.
- [ ] Nenhuma frase culpa a espectadora pelo problema (a decisão pode ser cobrada).
- [ ] Dia 3/semana 1/dia 21 conferidos com o dono.
- [ ] Lido em voz alta sem tropeçar.

## Imagem atualizada (14/12)

O `site/assets/video/vsl1.mp4` no ar foi corrigido por cima do mp4 já editado, com `scripts/vsl-edit/patch_vsl1.py`: no insert "7 MINUTOS NA CAMA" (30,1–33,6 s) o print do app antigo ("Bom dia, Linda. Não levanta ainda.") virou o app atual (`scripts/vsl-edit/assets/mockup-app-v3.png`). Áudio idêntico (MD5 do áudio decodificado igual), mesmos 2.053 quadros, PSNR médio 45,4 dB fora do trecho. `config.videos.vsl1.src` com `?v=2` para furar cache. `edit_vsl1.py` já aponta para o mockup novo.
