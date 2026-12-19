-- Teste da ingestão (rodar num banco DESCARTÁVEL com 001_eb.sql aplicado):
--   psql -d eb_teste -v ON_ERROR_STOP=1 -f db/migrations/001_eb.sql -f db/migrations/002_dash.sql -f db/tests/test_ingest.sql
-- Payloads no formato real (site: track.js; Cakto: webhook conferido em 14/12), com dados fictícios.
\set ON_ERROR_STOP 1
begin;
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
update eb.config set valor = '%@teste.invalid' where chave = 'emails_teste';

create temp table r (k text, v jsonb);

-- 1) site: visitante do anúncio faz o quiz e clica no checkout
insert into r select 'site1', eb.ingest_events($j${"events":[
 {"event_id":"e-pv-1","name":"page_view","ts":1797264000000,"url":"https://escoladobumbum.com.br/?utm_source=FB","visitor_id":"vis-aaaa-1111","session_id":"s1","arm":"47","angle":"praia","page":"quiz","funnel_version":"2026-12-15",
  "attribution":{"utm_source":"FB","utm_campaign":"camp|123","utm_content":"ad-praia|999","fbclid":"abc","fbp":"fb.1.1.1","fbc":"fb.1.1.abc","first":{"utm_source":"FB","utm_campaign":"camp|123","utm_content":"ad-praia|999","landing":"/","ts":"2026-12-15T10:00:00Z"}},
  "props":{"page":"quiz"},"capi":true,"meta":{"event_name":"PageView","custom_data":{"content_name":"quiz"}}},
 {"event_id":"e-qs-1","name":"quiz_start","ts":1797264010000,"visitor_id":"vis-aaaa-1111","page":"quiz","attribution":{},"props":{"angle":"praia"}},
 {"event_id":"e-qv-1","name":"quiz_step_view","ts":1797264020000,"visitor_id":"vis-aaaa-1111","page":"quiz","attribution":{},"props":{"step":5,"id":"nome","total":28}},
 {"event_id":"e-qa-1","name":"quiz_answer","ts":1797264030000,"visitor_id":"vis-aaaa-1111","page":"quiz","attribution":{},"props":{"step":1,"id":"idade","value":"35-44"}},
 {"event_id":"e-qa-2","name":"quiz_answer","ts":1797264031000,"visitor_id":"vis-aaaa-1111","page":"quiz","attribution":{},"props":{"step":2,"id":"nome","value":"preenchido"}},
 {"event_id":"e-qc-1","name":"quiz_complete","ts":1797264100000,"visitor_id":"vis-aaaa-1111","page":"quiz","attribution":{},"props":{"answers":{"idade":"35-44","desejo":["canga"],"evita":["praia"]},"has_name":true,"dor":"praia","dores":["praia","roupa"]},"private":{"nome":"Joana"},"capi":true,"meta":{"event_name":"CompleteRegistration","custom_data":{}}},
 {"event_id":"e-cta-1","name":"cta_click","ts":1797264200000,"visitor_id":"vis-aaaa-1111","page":"oferta","attribution":{"utm_source":"","fbp":"fb.1.1.1"},"props":{"product":"front","value":47},"capi":true,"meta":{"event_name":"InitiateCheckout","custom_data":{"value":47,"currency":"BRL"}}}
]}$j$::jsonb, '200.10.10.10', 'Mozilla/5.0 (iPhone)');

-- 1b) outra visitante: a tela 2 dela é outra (filhos), e ela para ali
insert into r select 'quiz2', eb.ingest_events($j${"events":[
 {"event_id":"e2-qs","name":"quiz_start","ts":1797265000000,"visitor_id":"vis-eeee-5555","page":"quiz","attribution":{},"props":{}},
 {"event_id":"e2-v1","name":"quiz_step_view","ts":1797265001000,"visitor_id":"vis-eeee-5555","page":"quiz","attribution":{},"props":{"step":1,"id":"idade","total":27}},
 {"event_id":"e2-a1","name":"quiz_answer","ts":1797265010000,"visitor_id":"vis-eeee-5555","page":"quiz","attribution":{},"props":{"step":1,"id":"idade","value":"25-34"}},
 {"event_id":"e2-v2","name":"quiz_step_view","ts":1797265013000,"visitor_id":"vis-eeee-5555","page":"quiz","attribution":{},"props":{"step":2,"id":"filhos","total":27}},
 {"event_id":"e2-a2","name":"quiz_answer","ts":1797265020000,"visitor_id":"vis-eeee-5555","page":"quiz","attribution":{},"props":{"step":2,"id":"desejo","value":["canga","jeans"]}}
]}$j$::jsonb, '200.20.20.20', 'Mozilla/5.0 (Android)');

-- 1c) chat do upsell: viu 2 perguntas, respondeu a 1, viu a oferta e saiu nela
insert into r select 'chat', eb.ingest_events($j${"events":[
 {"event_id":"c-v","name":"upsell_view","ts":1797265100000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"value":67}},
 {"event_id":"c-1","name":"chat_step_view","ts":1797265101000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"etapa":"abertura","n":1,"seg":3}},
 {"event_id":"c-2","name":"chat_step","ts":1797265105000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"etapa":"abertura","choice":"ok","n":1,"seg_resposta":4}},
 {"event_id":"c-3","name":"chat_step_view","ts":1797265110000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"etapa":"meta","n":2,"seg":10}},
 {"event_id":"c-4","name":"upsell_offer_view","ts":1797265150000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"value":67}},
 {"event_id":"c-5","name":"chat_leave","ts":1797265160000,"visitor_id":"vis-aaaa-1111","page":"upsell","attribution":{},"props":{"ultima_etapa":"oferta","n":3,"respondeu":false,"resultado":"","viu_oferta":true}}
]}$j$::jsonb, '200.10.10.10', 'Mozilla/5.0 (iPhone)');

-- e-mail conhecido no aparelho (who) liga o visitante à pessoa
insert into r select 'who', eb.ingest_events('{"who":{"email":"Carla@Exemplo.com"},"events":[{"event_id":"e-app-1","name":"app_open","ts":1797264000000,"visitor_id":"vis-cccc-3333","page":"app","attribution":{},"props":{}}]}', '200.1.1.1', 'Mozilla/5.0');

-- reenvio do mesmo lote não duplica
insert into r select 'site1-repete', eb.ingest_events('{"events":[{"event_id":"e-pv-1","name":"page_view","ts":1797264000000,"visitor_id":"vis-aaaa-1111"}]}', '200.10.10.10', 'Mozilla/5.0');

-- 2) robô de revisão da Meta: grava, marca e NÃO manda à CAPI
insert into r select 'robo', eb.ingest_events('{"events":[{"event_id":"e-bot-1","name":"page_view","ts":1797264000000,"visitor_id":"vis-bot-00001","page":"quiz","attribution":{},"props":{},"capi":true,"meta":{"event_name":"PageView"}}]}', '173.252.107.5', 'facebookexternalhit/1.1');

-- 3) Cakto: secret errado é descartado
insert into r select 'cakto-secret-errado', eb.ingest_cakto('{"secret":"x","event":"purchase_approved","data":{"id":"o1"}}');

-- 4) Cakto: Pix gerado → pago → reembolso (formato real)
insert into r select 'pix_gerado', eb.ingest_cakto($j${"secret":"segredo-teste","event":"pix_gerado","data":{"id":"ord-0001","refId":"R1","customer":{"id":1,"name":"Joana Silva","email":"Joana@Exemplo.com","phone":"5511999990000","docType":"cpf","docNumber":"00000000000"},"offer":{"id":"z3eh8ft","name":"Efeito Biquíni · R$47","price":47},"offer_type":"main","product":{"name":"Efeito Biquíni","id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"parent_order":"","checkoutUrl":null,"status":"waiting_payment","baseAmount":47,"discount":"0.00","amount":47.99,"commissions":[{"totalAmount":44.51,"type":"producer"}],"couponCode":null,"paymentMethod":"pix","installments":1,"fees":2.49,"charged_fees":"0.99","utm_source":"FB","utm_campaign":"camp|123","utm_content":"ad-praia|999","sck":"vis-aaaa-1111","fbc":null,"fbp":null,"createdAt":"2026-12-15T10:05:00-03:00","paidAt":null,"pix":{"qrCode":"000201PIXCOPIAECOLA","expirationDate":"2026-12-16T13:05:00Z"}}}$j$::jsonb);
insert into r select 'aprovado', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":{"id":"ord-0001","refId":"R1","customer":{"name":"Joana Silva","email":"joana@exemplo.com","phone":"5511999990000"},"offer":{"id":"z3eh8ft","price":47},"offer_type":"main","product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","baseAmount":47,"discount":"0.00","amount":47.99,"commissions":[{"totalAmount":44.51,"type":"producer"}],"paymentMethod":"pix","fees":2.49,"charged_fees":"0.99","sck":"vis-aaaa-1111","createdAt":"2026-12-15T10:05:00-03:00","paidAt":"2026-12-15T10:06:00-03:00","pix":{"qrCode":"000201PIXCOPIAECOLA"}}}$j$::jsonb);
-- reentrega do mesmo webhook: não manda e-mail nem CAPI de novo
insert into r select 'aprovado-repete', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":{"id":"ord-0001","customer":{"email":"joana@exemplo.com"},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","amount":47.99,"charged_fees":"0.99"}}$j$::jsonb);
select eb.log_capi('purchase_ord-0001', 'Purchase', 'cakto', 200, '{"events_received":1,"fbtrace_id":"T1"}');
insert into r select 'aprovado-depois-capi', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":{"id":"ord-0001","product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","amount":47.99,"charged_fees":"0.99"}}$j$::jsonb);

-- 5) upsell no cartão com cupom, ligado ao front
insert into r select 'upsell', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":[{"id":"ord-0002","customer":{"name":"Joana Silva","email":"joana@exemplo.com","phone":"11999990000"},"offer":{"id":"46iuyhf","price":67},"offer_type":"upsell","parent_order":"ord-0001","product":{"id":"b1b5c306-eea0-4e62-abba-77f2e6699758"},"status":"paid","baseAmount":67,"discount":"0.00","amount":67,"charged_fees":"0","fees":4.1,"commissions":[{"totalAmount":62.9,"type":"producer"}],"paymentMethod":"credit_card","installments":3,"card":{"brand":"visa","lastDigits":"4242"},"sck":"vis-aaaa-1111","paidAt":"2026-12-15T10:10:00-03:00"}]}$j$::jsonb);

-- 6) cartão recusado + abandono de outra pessoa (sck dentro da URL)
insert into r select 'recusado', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_refused","data":{"id":"ord-0003","customer":{"name":"Maria","email":"maria@exemplo.com","phone":"21988887777"},"offer":{"id":"z3eh8ft","price":47},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"refused","amount":47,"reason":"Saldo insuficiente","refusal_category":"insufficient_funds","paymentMethod":"credit_card","createdAt":"2026-12-15T11:00:00-03:00"}}$j$::jsonb);
insert into r select 'abandono', eb.ingest_cakto($j${"secret":"segredo-teste","event":"checkout_abandonment","data":{"offer":{"id":"z3eh8ft","name":"Efeito Biquíni","price":47},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"customerName":"Ana","customerEmail":"ana@exemplo.com","customerCellphone":"(31) 98888-1111","checkoutUrl":"https://pay.cakto.com.br/z3eh8ft?utm_source=FB&sck=vis-bbbb-2222&src=FB","createdAt":"2026-12-15T12:00:00-03:00"}}$j$::jsonb);
insert into r select 'parcela', eb.ingest_cakto($j${"secret":"segredo-teste","event":"smart_installment_late","data":{"id":"parc-77","order_id":"ord-0002","installment":2}}$j$::jsonb);

-- 7) conciliação acha pedido pago que o webhook perdeu
insert into r select 'conciliacao', eb.ingest_order($j${"id":"ord-0004","customer":{"name":"Bia","email":"bia@exemplo.com"},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","amount":23.5,"charged_fees":"0","couponCode":"METADE","paidAt":"2026-12-15T13:00:00-03:00"}$j$::jsonb, 'purchase_approved', 'conciliacao');

-- 7b) conciliação no formato da API /public_api/orders/ (sem charged_fees, comissão em commissionValue, valores em texto)
insert into r select 'conciliar', eb.conciliar($j${"results":[
 {"id":"ord-0005","refId":"R5","status":"paid","offer_type":"main","baseAmount":"47.00","discount":"0.00","amount":"47.99","paymentMethod":"pix","customer":{"name":"Lia","email":"lia@exemplo.com","phone":"21977776666"},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"},"commissions":[{"type":"producer","commissionValue":44.51}],"sck":"vis-dddd-4444","paidAt":"2026-12-15T14:00:00-03:00","createdAt":"2026-12-15T13:59:00-03:00"},
 {"id":"ord-0003","status":"refused"}
]}$j$::jsonb);
insert into r select 'conciliar-erro', eb.conciliar('{"erro":"HTTP 401 token"}');
update eb.config set valor = 'tok-dash' where chave = 'dash_token';

-- 8) reembolso do front + pedido de e-mail de teste
insert into r select 'refund', eb.ingest_cakto($j${"secret":"segredo-teste","event":"refund","data":{"id":"ord-0001","product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"refunded","paidAt":"2026-12-15T10:06:00-03:00","refundedAt":"2026-12-20T10:00:00-03:00","refund_reason":"não gostei"}}$j$::jsonb);
insert into r select 'teste', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":{"id":"ord-9999","customer":{"email":"dono@teste.invalid"},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","amount":47}}$j$::jsonb);
-- teste do dono que passou pelo quiz (visitante ligado ao pedido de teste pelo sck) e um ?utm_source=teste sem compra
insert into r select 'teste_site', eb.ingest_events($j${"events":[
 {"event_id":"e-tst-1","name":"page_view","ts":1797264000000,"visitor_id":"vis-test-9998","page":"quiz","props":{}},
 {"event_id":"e-tst-2","name":"quiz_start","ts":1797264001000,"visitor_id":"vis-test-9998","page":"quiz","props":{}},
 {"event_id":"e-tst-3","name":"page_view","ts":1797264002000,"visitor_id":"vis-test-9997","page":"quiz","url":"https://escoladobumbum.com.br/?utm_source=teste","attribution":{"utm_source":"teste"},"props":{}}
]}$j$::jsonb, '200.1.1.9', 'Mozilla/5.0 (iPhone)');
insert into r select 'teste2', eb.ingest_cakto($j${"secret":"segredo-teste","event":"purchase_approved","data":{"id":"ord-9998","sck":"vis-test-9998","customer":{"email":"dono@teste.invalid"},"product":{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"},"status":"paid","baseAmount":47,"amount":47.99,"paidAt":"2026-12-15T10:01:00-03:00"}}$j$::jsonb);

-- 8b) resposta da Meta para um lote do site (ok e recusa)
select eb.log_capi_lote('{"origem":"site","status":200,"resp":{"events_received":2,"fbtrace_id":"F1"},"eventos":[{"event_id":"e-pv-1","event_name":"PageView"},{"event_id":"e-cta-1","event_name":"InitiateCheckout"}]}');
select eb.log_capi_lote('{"origem":"site","status":400,"resp":{"error":{"message":"Invalid parameter","fbtrace_id":"F2"}},"eventos":[{"event_id":"e-x","event_name":"Lead"}]}');

-- 9) formulário do chat de upsell com e-mail
insert into r select 'form', eb.ingest_form('{"tipo":"chat_upsell","email":"joana@exemplo.com","visitor_id":"vis-aaaa-1111","nome":"Joana","meta":"tirar a canga"}');

-- ======== asserções ========
do $$
declare x jsonb; n int; o eb.orders;
begin
  select v into x from r where k = 'site1';
  assert (x->>'novos')::int = 7, 'site1 novos ' || x;
  assert jsonb_array_length(x->'capi') = 3, 'site1 capi ' || x;
  assert x->'capi'->0->'user_data'->>'fbp' = 'fb.1.1.1', 'fbp';
  select v into x from r where k = 'site1-repete'; assert (x->>'novos')::int = 0, 'repete';
  select v into x from r where k = 'robo'; assert (x->>'robo')::boolean and jsonb_array_length(x->'capi') = 0, 'robo ' || x;
  assert (select is_bot from eb.visitors where visitor_id = 'vis-bot-00001'), 'visitante robô';

  assert (select ft_content from eb.visitors where visitor_id = 'vis-aaaa-1111') = 'ad-praia|999', 'first touch';
  assert (select lt_source from eb.visitors where visitor_id = 'vis-aaaa-1111') = 'FB', 'last touch não apaga com vazio';
  assert (select dor_principal from eb.quiz where visitor_id = 'vis-aaaa-1111') = 'praia', 'dor';
  assert (select nome from eb.quiz where visitor_id = 'vis-aaaa-1111') = 'Joana', 'nome do quiz';
  assert (select respostas->>'idade' from eb.quiz where visitor_id = 'vis-aaaa-1111') = '35-44', 'resposta';
  assert not (select respostas ? 'nome' from eb.quiz where visitor_id = 'vis-aaaa-1111'), 'nome não vira resposta';
  assert (select ultima_etapa from eb.quiz where visitor_id = 'vis-aaaa-1111') = 5, 'etapa';

  select v into x from r where k = 'cakto-secret-errado'; assert not (x->>'ok')::boolean, 'secret';
  select v into x from r where k = 'aprovado';
  assert (x->'itens'->0->>'enviar_capi')::boolean and (x->'itens'->0->>'enviar_acesso')::boolean, 'aprovado flags ' || x;
  assert (x->'itens'->0->'capi'->'custom_data'->>'value')::numeric = 47, 'valor sem taxa ' || x;
  assert x->'itens'->0->'capi'->'user_data'->>'fbp' = 'fb.1.1.1', 'fbp do visitante no Purchase';
  select v into x from r where k = 'aprovado-repete';
  assert not (x->'itens'->0->>'enviar_acesso')::boolean, 'e-mail 1x';
  select v into x from r where k = 'aprovado-depois-capi';
  assert not (x->'itens'->0->>'enviar_capi')::boolean, 'CAPI 1x';

  select * into o from eb.orders where order_id = 'ord-0001';
  assert o.pix_code = '000201PIXCOPIAECOLA', 'pix';
  assert o.valor_venda = 47 and o.net = 44.51, 'valores ' || o.valor_venda || ' ' || o.net;
  assert o.email = 'joana@exemplo.com' and o.telefone = '5511999990000', 'contato';
  assert o.status = 'refunded' and o.refund_reason = 'não gostei' and o.utm_content = 'ad-praia|999', 'refund';
  select * into o from eb.orders where order_id = 'ord-0002';
  assert o.parent_order = 'ord-0001' and o.offer_type = 'upsell' and o.produto = 'acelerador' and o.cartao_final = '4242', 'upsell';
  assert o.telefone = '5511999990000', 'fone normalizado';
  assert (select count(distinct contact_id) from eb.orders where order_id in ('ord-0001','ord-0002')) = 1, 'mesma pessoa';
  assert (select recusa_categoria from eb.orders where order_id = 'ord-0003') = 'insufficient_funds', 'recusa';
  assert (select visitor_id from eb.checkout_abandonments where email = 'ana@exemplo.com') = 'vis-bbbb-2222', 'sck do abandono';
  assert (select count(*) from eb.alerts where tipo = 'pedido_recuperado' and severidade = 'critico' and detalhe like '%ord-0004%') = 1, 'alerta conciliação';
  assert (select is_test from eb.orders where order_id = 'ord-9999'), 'is_test';
  assert not exists (select 1 from eb.orders where order_id = 'parc-77'), 'parcela não vira pedido';
  assert (select count(*) from eb.order_events where order_id = 'ord-0002' and evento = 'smart_installment_late') = 1, 'parcela crua';
  assert (select count(*) from eb.alerts where tipo = 'parcelamento') = 1, 'alerta parcela';

  select count(*) into n from eb.seg_cartao_recusado; assert n = 1, 'seg recusado';
  select count(*) into n from eb.seg_checkout_abandonado; assert n = 1, 'seg abandono';
  select count(*) into n from eb.seg_pix_pendente; assert n = 0, 'seg pix (já pago)';
  assert (select dor_principal from eb.seg_reembolsou where order_id = 'ord-0001') = 'praia', 'dor no segmento';
  assert (select contact_id from eb.visitors where visitor_id = 'vis-aaaa-1111') is not null, 'visitante ligado à pessoa';
  assert (select nome from eb.v_cliente_360 where email = 'joana@exemplo.com') = 'Joana Silva', '360';
  assert (select count(*) from eb.forms where tipo = 'chat_upsell' and contact_id is not null) = 1, 'form';
  assert (select c.email from eb.visitors v join eb.contacts c using (contact_id) where v.visitor_id = 'vis-cccc-3333') = 'carla@exemplo.com', 'who';
  select v into x from r where k = 'conciliar';
  assert (x->>'inseridos')::int = 1 and (x->>'lidos')::int = 2, 'conciliar contagem ' || x;
  assert jsonb_array_length(x->'itens') = 1 and (x->'itens'->0->>'enviar_capi')::boolean, 'conciliar devolve ações p/ venda recuperada ' || x;
  assert (select valor_venda from eb.orders where order_id = 'ord-0005') = 47 and (select net from eb.orders where order_id = 'ord-0005') = 44.51, 'valores da API';
  assert (select count(*) from eb.sync_runs where erro is not null) = 1, 'sync com erro registrado';
  assert (eb.dash_api('{"token":"errado","q":"resumo"}')->>'status')::int = 401, 'dash token';
  assert (eb.dash_api('{"token":"tok-dash","q":"drop table"}')->>'status')::int = 400, 'dash consulta';
  assert (eb.dash_api('{"token":"tok-dash","q":"resumo","de":"2026-12-01","ate":"2026-12-31"}')->>'status')::int = 200, 'dash ok';
  assert (select count(*) from eb.capi_log where origem = 'site' and ok) = 2, 'capi lote ok';
  assert (select erro from eb.capi_log where event_id = 'e-x') = 'Invalid parameter', 'capi lote erro';
  assert eb.cfg('graph_version') = 'v27.0', 'graph version';
  raise notice 'TODAS AS ASSERÇÕES OK';
end $$;

-- painel: telas do quiz por id, onde param, tempo, e respostas por opção
do $$
declare f jsonb := eb.dash('funil', '2026-12-01', '2026-12-31', null); rs jsonb := eb.dash('respostas', '2026-12-01', '2026-12-31', null); e jsonb;
begin
  select x into e from jsonb_array_elements(f->'etapas_quiz') x where x->>'id' = 'filhos';
  assert (e->>'visitantes')::int = 1 and (e->>'parou_aqui')::int = 1, 'tela filhos ' || f->'etapas_quiz';
  select x into e from jsonb_array_elements(f->'etapas_quiz') x where x->>'id' = 'idade';
  assert (e->>'seg_mediana')::numeric = 12, 'tempo na tela idade ' || e;
  assert (rs->>'respondentes')::int = 2, 'respondentes ' || rs;
  select x into e from jsonb_array_elements(rs->'perguntas'->'idade') x where x->>'opcao' = '35-44';
  assert (e->>'qtd')::int = 1 and (e->>'pct')::numeric = 50 and (e->>'checkout')::int = 1, 'opção 35-44 ' || e;
  select x into e from jsonb_array_elements(rs->'perguntas'->'desejo') x where x->>'opcao' = 'canga';
  assert (e->>'qtd')::int = 2, 'multi canga ' || e;
  assert not (rs->'perguntas' ? 'nome'), 'nome fora das respostas';
  assert (eb.dash_api('{"token":"tok-dash","q":"respostas"}')->>'status')::int = 200, 'dash_api respostas';
  select x into e from jsonb_array_elements(f->'etapas_chat') x where x->>'step' = 'abertura';
  assert (e->>'viram')::int = 1 and (e->>'responderam')::int = 1 and (e->>'seg_mediana')::numeric = 4, 'chat abertura ' || e;
  select x into e from jsonb_array_elements(f->'etapas_chat') x where x->>'step' = 'oferta';
  assert (e->>'pararam_aqui')::int = 1, 'chat saiu na oferta ' || f->'etapas_chat';
  assert (f->'chat'->>'abriram')::int = 1 and (f->'chat'->>'viram_oferta')::int = 1, 'chat resumo ' || (f->'chat');
  raise notice 'PAINEL DO QUIZ OK';
end $$;

-- botão "Testes" do /dash: fora por padrão, dentro com testes = true; segmentos nunca têm teste
do $$
declare r0 jsonb := eb.dash('resumo', '2026-12-01', '2026-12-31', null);
        r1 jsonb := eb.dash('resumo', '2026-12-01', '2026-12-31', null, true);
        f0 jsonb := eb.dash('funil', '2026-12-01', '2026-12-31', null);
        f1 jsonb := eb.dash('funil', '2026-12-01', '2026-12-31', null, true);
        vis0 int; vis1 int;
begin
  assert (select count(*) from eb.v_visitantes_teste where visitor_id in ('vis-test-9998', 'vis-test-9997')) = 2, 'visitantes de teste';
  assert (r1->>'pedidos_pagos')::int = (r0->>'pedidos_pagos')::int + 1, 'pedido de teste (ord-9998) só com testes ' || (r0->>'pedidos_pagos') || '/' || (r1->>'pedidos_pagos');
  assert (r1->>'visitantes')::int = (r0->>'visitantes')::int + 2, 'visitantes de teste só com testes';
  assert (r1->>'quiz_inicio')::int = (r0->>'quiz_inicio')::int + 1, 'quiz de teste só com testes';
  select sum((x->>'visitas')::int) into vis0 from jsonb_array_elements(f0->'por'->'dia') x;
  select sum((x->>'visitas')::int) into vis1 from jsonb_array_elements(f1->'por'->'dia') x;
  assert vis1 = vis0 + 2, 'funil por dia com testes ' || vis0 || '/' || vis1;
  assert not exists (select 1 from eb.seg_comprou_sem_upsell where order_id in ('ord-9998', 'ord-9999')), 'segmento sem teste';
  assert (eb.dash_api('{"token":"tok-dash","q":"resumo","de":"2026-12-01","ate":"2026-12-31","testes":"1"}')->'body'->>'pedidos_pagos')::int = (r1->>'pedidos_pagos')::int, 'dash_api testes=1';
  raise notice 'TESTES NO PAINEL OK';
end $$;

-- UTMs no padrão Utmify ("nome|id"): os ids do anúncio vão para as colunas; quem já tem id não muda
insert into r select 'utmify', eb.ingest_events($j${"events":[
 {"event_id":"e-utm-1","name":"page_view","ts":1797264000000,"visitor_id":"vis-utm-0001","page":"quiz",
  "attribution":{"utm_source":"FB","utm_campaign":"ABO | Efeito Biquíni | Teste 01-05|120255695789580523","utm_medium":"01|120255695795970523","utm_content":"01_efeito_biquini|120255696041910523","utm_term":"Instagram_Reels",
   "first":{"utm_source":"FB","utm_campaign":"ABO | Efeito Biquíni | Teste 01-05|120255695789580523","utm_medium":"01|120255695795970523","utm_content":"01_efeito_biquini|120255696041910523"}},"props":{}},
 {"event_id":"e-utm-2","name":"page_view","ts":1797264000000,"visitor_id":"vis-utm-0002","page":"quiz",
  "attribution":{"utm_content":"criativo|120255696042120523","ad_id":"777","first":{"utm_content":"criativo|120255696042120523","ad_id":"777"}},"props":{}}
]}$j$::jsonb, '200.10.10.12', 'Mozilla/5.0 (iPhone)');

do $$
declare v record;
begin
  select * into v from eb.visitors where visitor_id = 'vis-utm-0001';
  assert v.ft_campaign_id = '120255695789580523' and v.lt_campaign_id = '120255695789580523', 'campaign_id da UTM';
  assert v.ft_adset_id = '120255695795970523' and v.lt_adset_id = '120255695795970523', 'adset_id da UTM';
  assert v.ft_ad_id = '120255696041910523' and v.lt_ad_id = '120255696041910523', 'ad_id da UTM';
  assert (select ft_ad_id from eb.visitors where visitor_id = 'vis-utm-0002') = '777', 'ad_id explícito vence a UTM';
  assert (select ft_ad_id from eb.visitors where visitor_id = 'vis-aaaa-1111') is null, 'id curto (999) não é id do Meta';
  assert eb.utm_nome('01_efeito_biquini|120255696041910523') = '01_efeito_biquini', 'nome sem id';
  assert eb.utm_nome('ad-praia|999') = 'ad-praia|999' and eb.utm_id(null) is null and eb.utm_nome(null) is null, 'utm sem id do Meta fica igual';
  -- backfill da migração: visitante antigo sem id ganha o id; quem tem id não muda
  update eb.visitors set ft_ad_id = null, lt_ad_id = null where visitor_id = 'vis-utm-0001';
  update eb.visitors set
    ft_ad_id = coalesce(ft_ad_id, eb.utm_id(ft_content)), lt_ad_id = coalesce(lt_ad_id, eb.utm_id(lt_content))
  where (ft_ad_id is null and eb.utm_id(ft_content) is not null) or (lt_ad_id is null and eb.utm_id(lt_content) is not null);
  assert (select lt_ad_id from eb.visitors where visitor_id = 'vis-utm-0001') = '120255696041910523', 'backfill';
  assert (select ft_ad_id from eb.visitors where visitor_id = 'vis-utm-0002') = '777', 'backfill não mexe em quem tem id';
  raise notice 'IDS DO ANÚNCIO OK';
end $$;

-- painel (002_dash.sql): cada consulta devolve JSON sem erro
select left(eb.dash('resumo', '2026-12-01', '2026-12-31', null)::text, 400) as resumo;
select left(eb.dash('funil', '2026-12-01', '2026-12-31', null)::text, 300) as funil;
select left(eb.dash('respostas', '2026-12-01', '2026-12-31', null)::text, 300) as respostas;
select left(eb.dash('receita', '2026-12-01', '2026-12-31', null)::text, 300) as receita;
select left(eb.dash('segmentos', '2026-12-01', '2026-12-31', null)::text, 300) as segmentos;
select left(eb.dash('cliente', null, null, 'joana@exemplo.com')::text, 600) as cliente;
select left(eb.dash('alertas', null, null, null)::text, 300) as alertas;
-- A/B de captura: o braço (campo `captura` no topo do evento) vai pro banco e alimenta o bloco Recuperação do /dash
select eb.ingest_events($j${"events":[
 {"event_id":"cap-q1","name":"quiz_start","ts":1797266000000,"visitor_id":"vis-cap-quiz","captura":"quiz","page":"quiz","attribution":{},"props":{}},
 {"event_id":"cap-q2","name":"lead","ts":1797266010000,"visitor_id":"vis-cap-quiz","captura":"quiz","page":"quiz","attribution":{},"props":{"source":"quiz"}},
 {"event_id":"cap-q3","name":"quiz_complete","ts":1797266020000,"visitor_id":"vis-cap-quiz","captura":"quiz","page":"quiz","attribution":{},"props":{}},
 {"event_id":"cap-c1","name":"quiz_start","ts":1797266100000,"visitor_id":"vis-cap-compra","captura":"compra","page":"quiz","attribution":{},"props":{}},
 {"event_id":"cap-c2","name":"quiz_complete","ts":1797266120000,"visitor_id":"vis-cap-compra","captura":"compra","page":"quiz","attribution":{},"props":{}},
 {"event_id":"cap-c3","name":"cta_click","ts":1797266140000,"visitor_id":"vis-cap-compra","captura":"compra","page":"oferta","attribution":{},"props":{"product":"front"}},
 {"event_id":"cap-x","name":"page_view","ts":1797266200000,"visitor_id":"vis-cap-lixo","captura":"hacker","page":"quiz","attribution":{},"props":{}}
]}$j$::jsonb, '200.30.30.30', 'Mozilla/5.0 (iPhone)');
do $$
declare x jsonb;
begin
  assert (select props->>'captura' from eb.events where event_id = 'cap-q1') = 'quiz', 'captura quiz gravada';
  assert (select props->>'captura' from eb.events where event_id = 'cap-c3') = 'compra', 'captura compra gravada';
  assert (select props ? 'captura' from eb.events where event_id = 'cap-x') = false, 'captura inválida ignorada';
  x := eb.dash_api('{"token":"tok-dash","q":"recuperacao","de":"2026-12-01","ate":"2026-12-31"}');
  assert (x->>'status')::int = 200, 'dash recuperacao 200';
  assert (select count(*) from jsonb_array_elements(x->'body'->'captura')) = 2, 'dash: 2 braços de captura ' || x->'body'->>'captura';
  assert (select (e->>'viram_resultado')::int from jsonb_array_elements(x->'body'->'captura') e where e->>'braco' = 'quiz') = 1, 'dash: quiz viu resultado';
  assert (select (e->>'foram_ao_checkout')::int from jsonb_array_elements(x->'body'->'captura') e where e->>'braco' = 'compra') = 1, 'dash: compra foi ao checkout';
  assert jsonb_typeof(x->'body'->'templates') = 'array' and jsonb_typeof(x->'body'->'botoes') = 'array' and jsonb_typeof(x->'body'->'objecoes') = 'array', 'dash: templates, botões e objeções (arrays)';
  assert (x->'body'->'nao_escolheu'->>'falaram')::int = 0, 'dash: "não escolheu" zerado sem toques';
  assert (eb.dash_api('{"token":"errado","q":"recuperacao"}')->>'status')::int = 401, 'dash recuperacao exige token';
  assert eb.is_bot('1.1.1.1', 'Mozilla/5.0 (compatible; Googlebot/2.1)') and eb.is_bot('1.1.1.1', 'bingbot/2.0') and not eb.is_bot('1.1.1.1', 'Mozilla/5.0 (iPhone) Safari'), 'is_bot reconhece Googlebot/bingbot e não pega navegador';
  raise notice 'CAPTURA A/B + DASH RECUPERAÇÃO OK';
end $$;
-- 19/12) produtos e status: Véspera pelo id; produto de outro negócio da mesma conta Cakto; webhook repetido; precedência de status
do $$ declare x jsonb; c jsonb := '{"name":"Ana Ordem","email":"ana.ordem@exemplo.com","phone":"5511987650301"}'; begin
  -- Véspera comprada no app (id em eb.produtos) = 'vespera', nunca 'front'
  perform eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'purchase_approved', 'data', jsonb_build_object('id', 'ord-vesp',
    'customer', c, 'offer', '{"id":"afz5hsu","price":27}'::jsonb, 'offer_type', 'main', 'product', '{"id":"2172f928-118f-4c9a-ac22-19591653fa60","name":"Protocolo Véspera"}'::jsonb,
    'status', 'paid', 'paymentMethod', 'pix', 'amount', 27.99, 'charged_fees', '0.99', 'createdAt', '2026-12-16T10:00:00-03:00', 'paidAt', '2026-12-16T10:01:00-03:00')));
  assert (select produto from eb.orders where order_id = 'ord-vesp') = 'vespera', 'Véspera vira vespera';
  -- produto novo ainda sem id: o nome resolve (sem cair em front)
  assert eb.produto_slug('{"id":"x-novo","name":"Protocolo Véspera 2"}') = 'vespera' and eb.produto_slug('{"id":"x","name":"Dupla Bumbum Lisinho + Cadeira"}') = 'dupla', 'slug pelo nome';
  -- outro negócio na mesma conta: não é da Escola
  assert eb.produto_slug('{"id":"c0cd7e56-c65f-4c61-b2e2-ef186efe7bd7","name":"Palavras Certas · Essencial (10 conversas)"}') is null, 'outro negócio = null';
  x := eb.conciliar(jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', 'ord-outro', 'customer', c, 'offer', '{"id":"zz","price":97}'::jsonb,
    'product', '{"id":"c0cd7e56-c65f-4c61-b2e2-ef186efe7bd7","name":"Palavras Certas · Essencial (10 conversas)"}'::jsonb, 'status', 'paid', 'baseAmount', 97, 'paidAt', now()))));
  assert not exists (select 1 from eb.orders where order_id = 'ord-outro') and jsonb_array_length(x->'itens') = 0, 'conciliação ignora produto de outro negócio ' || x::text;
  x := eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'purchase_approved', 'data', jsonb_build_object('id', 'ord-outro2', 'customer', c,
    'offer', '{"id":"zz","price":97}'::jsonb, 'product', '{"id":"c0cd7e56-c65f-4c61-b2e2-ef186efe7bd7","name":"Palavras Certas"}'::jsonb, 'status', 'paid', 'amount', 97, 'paidAt', now())));
  assert (select produto from eb.orders where order_id = 'ord-outro2') = 'desconhecido' and not (x->'itens'->0->>'enviar_capi')::boolean and not (x->'itens'->0->>'enviar_acesso')::boolean,
    'webhook de produto desconhecido: grava, sem Purchase e sem acesso ' || x::text;
  -- pago não volta a aguardando: pix_gerado repetido (mesmo corpo) e pix_gerado diferente chegando depois do purchase_approved
  perform eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'pix_gerado', 'data', jsonb_build_object('id', 'ord-prec', 'customer', c,
    'offer', '{"id":"z3eh8ft","price":47}'::jsonb, 'offer_type', 'main', 'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb,
    'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', '2026-12-16T11:00:00-03:00')));
  perform eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'purchase_approved', 'data', jsonb_build_object('id', 'ord-prec', 'customer', c,
    'offer', '{"id":"z3eh8ft","price":47}'::jsonb, 'offer_type', 'main', 'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb,
    'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', '2026-12-16T11:00:00-03:00', 'paidAt', '2026-12-16T11:02:00-03:00')));
  x := eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'pix_gerado', 'data', jsonb_build_object('id', 'ord-prec', 'customer', c,
    'offer', '{"id":"z3eh8ft","price":47}'::jsonb, 'offer_type', 'main', 'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb,
    'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', '2026-12-16T11:00:00-03:00')));
  assert (x->'itens'->0->>'duplicado')::boolean and (select status from eb.orders where order_id = 'ord-prec') = 'paid', 'webhook repetido não reaplica ' || x::text;
  perform eb.ingest_order(jsonb_build_object('id', 'ord-prec', 'customer', c, 'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"}'::jsonb,
    'status', 'waiting_payment', 'paymentMethod', 'pix', 'pix', '{"qrCode":"novo"}'::jsonb), 'pix_gerado', 'webhook');
  assert (select status from eb.orders where order_id = 'ord-prec') = 'paid', 'pix_gerado depois do pago não rebaixa';
  -- conciliação: retrato antigo não desfaz o webhook recente; e não troca o valor do webhook (sem a taxa do comprador)
  perform eb.conciliar(jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', 'ord-prec', 'customer', c,
    'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb, 'status', 'refused', 'baseAmount', 47, 'discount', 0))));
  assert (select status from eb.orders where order_id = 'ord-prec') = 'paid', 'conciliação não rebaixa pago';
  perform eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'refund', 'data', jsonb_build_object('id', 'ord-prec', 'customer', c,
    'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb, 'status', 'refunded', 'refundedAt', '2026-12-17T10:00:00-03:00')));
  perform eb.conciliar(jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', 'ord-prec', 'customer', c,
    'product', '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c","name":"Efeito Biquíni"}'::jsonb, 'status', 'paid', 'baseAmount', 47, 'discount', 0))));
  assert (select status from eb.orders where order_id = 'ord-prec') = 'refunded', 'conciliação não desfaz reembolso recente do webhook';
  assert (select valor_venda from eb.orders where order_id = 'ord-prec') = 47, 'valor do webhook mantido';
  raise notice 'PRODUTOS E STATUS OK';
end $$;
rollback;
