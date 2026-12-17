"""Metades ANTES e DEPOIS de uma prova (saída de proof.py) para a capa do quiz em zoom.
Uso: python3 scripts/proof_capa.py site/assets/img/provas/p1.webp
Saída: p1-a.webp e p1-d.webp ao lado da entrada, sem a faixa das etiquetas (ANTES/DEPOIS são HTML na capa).
Ligar: CONFIG.provas[0].capa = ['/assets/img/provas/p1-a.webp', '/assets/img/provas/p1-d.webp'].
Com a foto original em alta, gere a prova com proof.py primeiro: o zoom da capa fica mais nítido.
"""
import os, sys
from PIL import Image

src = sys.argv[1]
TOPO = 60    # altura da faixa das etiquetas gravadas por proof.py (no tamanho de 800 px)
GAP = 6      # divisória entre os painéis em proof.py
im = Image.open(src).convert('RGB')
W, H = im.size
w = (W - GAP) // 2
base = os.path.splitext(src)[0]
for name, x0 in (('a', 0), ('d', W - w)):
    p = im.crop((x0, TOPO, x0 + w, H))
    p.save(f'{base}-{name}.webp', 'WEBP', quality=82, method=6)
    print(f'{base}-{name}.webp', p.size)
