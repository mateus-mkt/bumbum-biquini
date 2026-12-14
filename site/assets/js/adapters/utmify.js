/* Utmify — script de UTMs (repassa utm/src/sck p/ links de checkout).
   A VENDA chega na Utmify pelo postback/integração da plataforma de checkout, não por aqui.
   CONFERIR o snippet atual no painel da Utmify antes de ligar (docs/plugar.md). */
import { outbox } from '../outbox.js';

export default {
  name: 'utmify',
  init(cfg) {
    if (cfg.tracking.mode !== 'live' || !cfg.tracking.utmify.enabled) return;
    const s = document.createElement('script');
    s.src = 'https://cdn.utmify.com.br/scripts/utms/latest.js';
    s.async = true; s.defer = true;
    s.setAttribute('data-utmify-prevent-xcod-sck', '');   // NÃO deixa a Utmify trocar o sck (= visitor_id, chave do nosso banco)
    s.setAttribute('data-utmify-prevent-subids', '');
    document.head.appendChild(s);
  },
  send(evt) {
    if (evt.name !== 'cta_click') return;
    outbox('utmify', { note: 'utms repassadas no link do checkout', checkout_url: evt.props.checkout_url });
  },
};
