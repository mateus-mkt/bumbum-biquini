# Efeito Biquíni · funil (quiz → oferta → checkout → upsell → app)

Site estático (HTML/CSS/JS puro, sem build) servido de `site/`. Tudo mockado e pronto para plugar.

| rota | o que é |
|---|---|
| `/` | Quiz "Teste do Bumbum Adormecido" (capa por ângulo: `?a=paradoxo|academia|praia|parceiro|zombaria|olhar|liberdade|mae|roupa|idade`) . Inclui o **Espelho do Dia 21**: câmera + efeito no bumbum, tudo no celular (`CONFIG.quiz.espelho`) |
| `/oferta/` | Resultado + mini VSL 2 + página de vendas (abre no pitch; `?reveal=1` força) |
| `/saida/` | Oferta de saída 50% (cupom METADE, 24 h). Na oferta, 1º sinal de saída = popup 20% (VINTE), 2º = popup 50%; `?exit=1`/`?exit=2` abre direto |
| `/checkout-mock/` | Simulador de plataforma (cartão, Pix, recusa, abandono). Liga com `?ck=mock` |
| `/upsell/`, `/downsell/`, `/obrigado/` | Pós-venda |
| `/app/` | App PWA: ritual guiado por voz (7 min), jornada 21 dias com check-ins, bônus, aba Prato (Acelerador/Lista), aba Barriga (14 dias), ofertas in-app. Acesso por `?t=TOKEN` (#36) |

## Rodar local
```bash
cd site && python3 -m http.server 8765
# abrir http://localhost:8765/?debug=1  (painel de eventos + atalhos para todas as páginas)
```

Parâmetros úteis: `?debug=1` · `?fast=1` (vídeos mock 20x) · `?arm=37|67` · `?ck=none|mock` · `?dia=N` (app) · `?unlock=acelerador,lista,barriga` (app) · `?speed=N` (player do ritual).
Pós-venda (WhatsApp + e-mail por evento): `docs/pos-venda.md`.

## Testar
```bash
npm i playwright   # se ainda não tiver
BASE_URL=http://localhost:8765 node tests/funnel.e2e.mjs   # SHOTS=./shots salva prints
```

## Documentos
- `PENDENCIAS.md`: tudo o que falta mandar/decidir. Cada caixa `PENDENTE #n` nas páginas aponta para cá.
- `docs/tracking-plan.md`: eventos, destinos e mapeamento Meta.
- `docs/n8n-contratos.md`: payloads dos webhooks e fluxos sugeridos.
- `docs/plugar.md`: checklist para ir ao ar + riscos.

## Deploy
Easypanel (projeto `sites`, serviço `bumbum-biquini`) builda o `Dockerfile` direto deste repo (branch `main`): https://sites-bumbum-biquini.lyv8st.easypanel.host
Push → GitHub Actions (`.github/workflows/deploy.yml`): e2e (qualquer branch); só na `main`: imagem GHCR (reserva) → webhook do Easypanel → smoke e2e na URL pública.
Configuração central: `site/assets/js/config.js`.
