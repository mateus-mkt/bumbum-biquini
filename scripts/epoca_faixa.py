"""Ilustração de época do cabeçalho do quiz: separa o enfeite da esquerda e o da direita.
Uso: python3 scripts/epoca_faixa.py <ilustracao.png> <id>   (id = natal | anonovo | carnaval | verao | ...)
Saída: site/assets/img/epoca/<id>-l.webp e <id>-r.webp (180 px de altura = 60 px em tela 3x, fundo transparente).
- Entrada: imagem larga, enfeites só nas laterais, centro vazio em creme (prompts no histórico de 17/12).
- O creme do fundo vira transparente (sem retângulo visível sobre o cabeçalho).
- Cada lado é recortado no próprio enfeite e fica colado à sua borda (quiz.css: .qhead.ep-faixa).
- Ligar a época: FASES[].faixa = '<id>' em site/assets/js/epoca.js.
"""
import os, sys
import numpy as np
from PIL import Image

src, key = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', 'site', 'assets', 'img', 'epoca')
os.makedirs(out, exist_ok=True)

im = Image.open(src).convert('RGB')
a = np.asarray(im).astype(float)
H, W, _ = a.shape
bg = np.median(a[5:60, int(W * .4):int(W * .6)].reshape(-1, 3), axis=0)   # creme do topo central
d = np.abs(a - bg).sum(2)
mask = d > 45                                                             # o que é enfeite
full = Image.fromarray(np.dstack([a, np.clip((d - 22) / 18, 0, 1) * 255]).astype(np.uint8), 'RGBA')

for side, (x0, x1) in (('l', (0, W // 2)), ('r', (W // 2, W))):
    sub = mask[:, x0:x1]
    ys, xs = np.where(sub.any(1))[0], np.where(sub.any(0))[0]
    top, bot = max(0, ys.min() - 6), min(H, ys.max() + 7)
    L, R = (0, min(W // 2, xs.max() + 8)) if side == 'l' else (W // 2 + max(0, xs.min() - 8), W)
    c = full.crop((L, top, R, bot))
    c = c.resize((round(c.width * 180 / c.height), 180), Image.LANCZOS)
    px = np.asarray(c).copy()
    px[..., 3] = np.where(px[..., 3] < 40, 0, px[..., 3])   # tira o ruído quase transparente (arquivo menor)
    px[px[..., 3] == 0, :3] = 0
    path = os.path.join(out, f'{key}-{side}.webp')
    Image.fromarray(px, 'RGBA').save(path, 'WEBP', quality=78, alpha_quality=60, method=6)
    print(path, c.size, os.path.getsize(path), 'bytes')
