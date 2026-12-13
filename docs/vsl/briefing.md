# Briefing das mini VSLs (#1, #2, #41)

Status: **rascunho para revisão do dono. Nada foi gerado nem gasto.** Base: Ouro VTurb + análise da VSL do Murilo Herbst (só estrutura e lógica; nenhum texto dele foi usado).

## O que cada vídeo faz

| # | Vídeo | Onde | Duração | Função | Pitch |
|---|---|---|---|---|---|
| #1 | Mini VSL 1 · o ritual | Quiz, tela `vsl1` (logo depois de `compromisso`) | ~60 s | Instalar o mecanismo, mostrar o 1º movimento, fechar as 3 promessas da tela anterior. **Não vende.** | não tem (botão liberado) |
| #2 | Mini VSL 2 · só a oferta | `/oferta/`, topo | ~95 s | Pitch: produto, linha do tempo, bônus, âncora, garantia, "só testar" | ~62 s |
| #41 | Popup de saída | `/oferta/`, popup (voltar ou 60 s parado) | ~40 s | Recuperação: meio preço + garantia | ~15 s (a partir do 3º trecho) |

Cada vídeo tem **1 corpo único e 3 leads (aberturas)** para teste A/B no VTurb. O corpo é gerado uma vez.

## Avatar e linguagem (da própria base do funil)

- Mulher de 25 a 45+, passa o dia sentada (quiz: `horas`, `idade`), já treinou, já agachou, só a coxa cresce.
- Dores com as palavras que o funil já usa (`site/assets/js/dor.js`, `ANGLES` em `config.js`): canga amarrada, blusa comprida, pedir pra apagar a luz, foto de costas, subir escada por último, "tábua".
- Comentários reais (#44): "Top demais essa explicação prof", "Era exatamente o que eu precisava ouvir hoje", "Já me inscrevi". Mostram audiência, **não** resultado do ritual.
- Registro: conversa, frase curta, vocabulário de 6ª série (VTurb, copy Padrão 16). Tom "warm/confident", não locução de anúncio.

## Tom: agressivo (decisão do dono, 13/12)

Confronto direto, vilão claro (treino que ignora o glúteo dormindo), comando seco, custo de continuar igual, zero enrolação. Pedido do dono: foco em conversão, sem travar o tom.

Decisões do dono (13/12): os vídeos falam em **vagas acabando** e **última chance**, sem número (o contador da página muda pelo relógio, então o vídeo não crava valor), e usam os **antes e depois reais** do repo (`provas/p1–p6`, autorizados pelo dono) como inserts em tela cheia.

Ficam fora: depoimento ou antes/depois gerado por IA, e garantia de resultado.

Observação: estes vídeos são para a página (quiz/oferta). Antes e depois lado a lado em **anúncio** costuma reprovar na Meta; não reutilizar estes cortes como criativo.

## Mecanismo (já no funil; não mexer)

"O seu bumbum **dormiu** de tanto você ficar sentada. É como o funcionário que dorme no expediente: a coxa faz o serviço dele. Primeiro acorda, depois treina." Nome: **Bumbum Adormecido** / **Efeito Biquíni**. É a mesma tese do quiz (`quebra`) e da oferta; os vídeos só a repetem.

Atenção: "só a coxa cresce / não é genética" é a alegação do funil, **sem fonte anexada** (#29 não conferido). Nos vídeos fica em tom de explicação ("é como…"), sem número e sem citar estudo.

## Contrato da VSL 1 (tela `compromisso`)

A tela promete: (a) por que o agachamento nunca acordou o bumbum; (b) o movimento de 7 min feito na cama; (c) o que muda no dia 3, no dia 7 e no dia 21. O roteiro responde as três, na ordem, e fecha todo loop que abrir.

## O que NÃO falar (aprovar linha a linha antes de gerar)

1. Vagas, "turma começa hoje", "sai do ar", contagem: o relógio do site é fictício (#16). Só entra com lote/prazo real.
2. Preço em reais: muda por braço/oferta. Só âncora ("menos que um mês de academia", e **só enquanto o preço for menor que a mensalidade citada**) e "metade do preço".
3. "Por tempo limitado / só agora" no popup: **só se o cupom METADE realmente expirar** na Cakto. Conferir antes.
4. Números sem fonte: "1 em cada 2", "90%", "300% mais rápido", "+2.000 alunas fizeram o ritual" (as 2.000 são de outros produtos, #8).
5. Garantia de resultado. Fala sempre em sensação/objetivo ("a ideia é", "o plano é") e "cada corpo responde de um jeito". Dia 3/7/21 são as metas da página de oferta: **confirmar com o dono se há beta que sustente** antes de publicar.
6. Credencial: a apresentadora não diz ser médica, fisioterapeuta ou professora. Não cita estudo (#29).
7. Antes e depois, depoimento ou "aluna" gerados por IA: proibido. Só as fotos reais autorizadas (`config.provas`) e comentários reais.
8. Gesto de mão na barriga/lombar/peito (clichê de gravidez/dor); close no corpo.

## Apresentadora (ficha para o gerador)

Estilo "Humanizado (celular)", formato `apresentador`, 9:16. Uma pessoa, um enquadramento (peito para cima), mesmo cômodo do começo ao fim. Sugestão de ficha (a aprovar): mulher brasileira de cerca de 35 anos, cabelo castanho na altura dos ombros, camiseta branca lisa, sentada na beira de uma cama arrumada, luz de janela, tom caloroso e seguro. Voz: feminina, 30–40 anos, calorosa, ritmo de conversa (nada de "slowly/conspiratorial").

## Medição

Ordem (VTurb Padrão 18): connect rate → play rate (piso 60–70%) → retenção no 1º minuto (60–70%) → retenção até o pitch → conversão. Decisão por **venda**, com ~1.000 plays por lead. A/B das 3 leads dentro do VTurb (25–33% cada). Mecanismo e corpo validados não se mexem; troca-se lead e gancho.

## Pendências de decisão

- Beta que sustente a linha do tempo (item 5).
- Cupom METADE expira de verdade? (item 3)
- Referência a Carnaval na lead C da VSL 2: sazonal; trocar depois de fevereiro/2027.
- Legendas e inserts: você, editor externo ou montador do sistema?
