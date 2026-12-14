/* Registro de programas (aba Treinos). O ritual é o 1º; novos programas = 1 entrada aqui + 1 módulo de conteúdo.
   produto: id em CONFIG.products que libera o programa (front = já incluso na compra principal). */
export const PROGRAMAS = [
  { id: 'ritual',  produto: 'front',   dias: 21, nome: 'Ritual Efeito Biquíni', tag: '21 dias', resumo: '7 minutos na cama, antes de levantar. O mesmo ritual todo dia, em 3 semanas que mudam o ritmo.', capa: '/assets/img/ritual/capa.webp', rota: 'treinos/ritual' },
  { id: 'barriga', produto: 'barriga', dias: 14, nome: 'Barriga de Biquíni',    tag: '14 dias', resumo: 'Desinchar a barriga com checklist diário, respiração e cardápio de 3 dias.', capa: '/assets/img/capa-barriga-sq.webp', rota: 'barriga' },
];
export const programa = id => PROGRAMAS.find(p => p.id === id);
