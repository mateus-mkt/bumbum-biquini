"""Recorta as pranchas do Gemini (pose / rua / certo) em imagens por item e exporta webp.
Uso: python3 -I scripts/bonus_img.py <pose.jpg> <rua.jpg> <certo.jpg>
As pranchas originais NÃO ficam no repo (só o resultado em site/assets/img/bonus/)."""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'site' / 'assets' / 'img' / 'bonus'
OUT.mkdir(parents=True, exist_ok=True)
INSET = 8   # tira a borda arredondada/sombra da célula

# células (x0, y0, x1, y1) medidas nas pranchas entregues
POSE = {'pose-1': (42, 38, 410, 402), 'pose-2': (440, 38, 806, 402), 'pose-3': (838, 38, 1206, 402),
        'pose-4': (42, 430, 410, 796), 'pose-5': (440, 430, 806, 796), 'pose-dica': (838, 430, 1206, 796)}
RUA = {'rua-1': (90, 58, 549, 518), 'rua-2': (634, 58, 1093, 518), 'rua-3': (1178, 58, 1638, 518)}
CERTO = {'certo': (44, 40, 1300, 714)}

def corta(src, cells, largura):
    im = Image.open(src).convert('RGB')
    for nome, (a, b, c, d) in cells.items():
        r = im.crop((a + INSET, b + INSET, c - INSET, d - INSET))
        h = round(r.height * largura / r.width)
        r.resize((largura, h), Image.LANCZOS).save(OUT / f'{nome}.webp', 'WEBP', quality=82, method=6)
        print(nome, largura, h, (OUT / f'{nome}.webp').stat().st_size // 1024, 'KB')

pose, rua, certo = sys.argv[1:4]
corta(pose, POSE, 520)
corta(rua, RUA, 520)
corta(certo, CERTO, 900)
