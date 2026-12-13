# Vídeo do popup de saída 50% (#41)

Rascunho para revisão. ~42 s. Abre quando a pessoa clica em voltar ou fica 60 s parada em `/oferta/`. Cupom `METADE` (50%, só no produto front).

**Antes de gravar:** confirmar se o cupom METADE expira de verdade (hoje `config.coupons.metade.hours = 24`). Se não expira, tirar "agora" do T2 e do T5.

## Ganchos (1 por A/B, clipe de 4 s)

| Gancho | Fala | Palavras |
|---|---|---|
| A | "Espera, não fecha ainda. Tenho uma coisa pra você." | 10 |
| B | "Antes de ir embora, deixa eu te falar uma coisa." | 10 |
| C | "Você tá quase lá. Só espera dez segundos." | 8 |

## Corpo (único)

| # | Fala | Palavras |
|---|---|---|
| T1 | "Eu sei que você não tem certeza se funciona pra você. É normal. Você já tentou muita coisa." | 18 |
| T2 | "Por isso eu liberei metade do preço pra você começar agora, com o app, o ritual e os três bônus." | 20 |
| T3 | "E ainda tem os sete dias de garantia. Você faz o ritual, e se não sentir o bumbum acordar, devolvemos tudo." | 21 |
| T4 | "Então o risco de tentar é pequeno. O risco de não tentar é mais um mês com o bumbum dormindo." | 20 |
| T5 | "Toca no botão aí embaixo, aproveita a metade do preço e acorda o seu bumbum." | 15 |

Corpo ≈ 94 palavras ≈ 38 s. Sem número de preço: o popup já mostra "Antes / Agora só" (`oferta/index.html`, `#exit-pop`).

## Notas

- Thumb de pausa com desconto foi removida a pedido (#3); este vídeo é o único recurso de recuperação em vídeo.
- Mesma apresentadora, mesma cama, mesmo plano das outras duas.
- Sem insert de corpo; legenda curta em T2 ("METADE DO PREÇO") e T5 (seta para o botão).

## Checagem

- [ ] Cupom METADE com validade real (ou sem "agora").
- [ ] Garantia = 7 dias (igual à página).
- [ ] Sem vagas, sem relógio, sem preço falado.
