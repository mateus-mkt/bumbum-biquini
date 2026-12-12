/* Ilustrações em linha das posições do ritual (figura deitada na cama).
   O ponto laranja pulsando marca o bumbum: é onde ela tem que sentir. */

const BED = `<rect x="18" y="132" width="290" height="14" rx="7" fill="#E9DCC9"/><rect x="26" y="114" width="62" height="18" rx="9" fill="#F4ECE0"/>`;
const L = (pts, w = 11) => `<polyline points="${pts}" fill="none" stroke="#1F3A4D" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const HEAD = (x, y) => `<circle cx="${x}" cy="${y}" r="14" fill="#1F3A4D"/>`;
const GLUTE = (x, y) => `<circle class="glute" cx="${x}" cy="${y}" r="13" fill="#E0663B" opacity=".85"/>`;
const STYLE = `<style>.glute{transform-box:fill-box;transform-origin:center;animation:gl 1.4s ease-in-out infinite}@keyframes gl{50%{transform:scale(1.35);opacity:.45}}@media (prefers-reduced-motion:reduce){.glute{animation:none}}</style>`;

const POS = {
  costas: HEAD(58, 108) + L('80,120 172,122') + L('172,122 214,82 252,128') + L('86,124 140,128', 8) + GLUTE(168, 126),
  ponte: HEAD(58, 110) + L('80,122 172,90') + L('172,90 222,74 252,128') + L('86,126 138,130', 8) + GLUTE(166, 98),
  marcha: HEAD(58, 110) + L('80,122 172,90') + L('172,90 222,74 252,128') + L('172,90 206,58 248,64', 10) + L('86,126 138,130', 8) + GLUTE(166, 98),
  concha: HEAD(58, 104) + L('80,116 170,118') + L('170,118 214,128 248,114') + L('170,116 210,84 248,108') + L('62,124 98,128', 8) + L('110,112 150,110', 8) + GLUTE(166, 108),
  abducao: HEAD(58, 104) + L('80,116 170,118') + L('170,122 212,130 252,126') + L('170,114 270,76') + L('62,124 98,128', 8) + GLUTE(164, 110),
};

export function poseSVG(pos, flip = false) {
  const g = POS[pos] || POS.costas;
  return `<svg class="pose-svg" viewBox="0 34 326 120" role="img" aria-label="Posição: ${pos}">${STYLE}<g${flip ? ' transform="translate(326,0) scale(-1,1)"' : ''}>${BED}${g}</g></svg>`;
}
