# Escola · funil (quiz → oferta → checkout → upsell → app)

Site estático (HTML/CSS/JS puro, sem build) servido de `site/`. Tudo mockado e pronto para plugar.

| rota | o que é |
|---|---|
| `/` | Quiz "Teste do Bumbum Adormecido" (capa por ângulo: `?a=paradoxo|academia|praia|parceiro|zombaria|olhar|liberdade|mae|roupa|idade`) . |
| `/oferta/` | Resultado + mini VSL 2 na 1ª dobra (autoplay, com ou sem som) + página de vendas aberta embaixo. Botões do topo e fixo no pitch do vídeo; antes de ver o preço, rolam até ele |
| `/saida/` | Oferta de saída 50% (cupom METADE, 24 h). Na oferta, popup 50% com vídeo ao clicar em voltar ou ficar 60 s parado (o relógio não corre com a VSL tocando); `?exit=1` abre direto |
| `/checkout-mock/` | Simulador de plataforma (cartão, Pix, recusa, abandono). Liga com `?ck=mock` |
| `/upsell/`, `/obrigado/` | Pós-venda. `/upsell/` é um chat estilo WhatsApp (Bumbum Sob Medida R$ 67 → R$ 33,50 → app logado). `/downsell/` redireciona pro chat |
| `/app/` | App PWA no modelo do app irmão: abas Home · Treinos · Protocolos · Perfil (+ Ofertas se houver itens), ritual guiado por voz (7 min), jornada de 21 dias, conquistas/sequência/escudos, ficha de garantia, catálogo com combo R$ 97 e bump dos Chás. Login só com e-mail da compra (#36, #45) |

## Rodar local
```bash
cd site && python3 -m http.server 8765
# abrir http://localhost:8765/?debug=1  (painel de eventos + atalhos para todas as páginas)
```

Parâmetros úteis: `?debug=1` · `?fast=1` (vídeos mock 20x) · `?arm=37|47|67` (padrão 37) · `?ck=none|mock` · `?dia=N` (app) · `?unlock=acelerador,barriga,cha` (app) · `?speed=N` (player do ritual).
Recuperação e pós-venda (WhatsApp + e-mail espelho): `docs/recuperacao-whatsapp.md`.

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
