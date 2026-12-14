#!/usr/bin/env python3
"""Monta o mockup do app (800×1000, opaco) para o insert das VSLs, no mesmo enquadramento do antigo
(fundo creme, celular navy com a tela em x 190..609, y 90..1000).
Uso: python3 scripts/vsl-edit/mockup_app.py <print.png> scripts/vsl-edit/assets/mockup-app-v3.png
O print vem de scripts/vsl-edit/shot_app.mjs (390×812 css, escala 2)."""
import sys
from PIL import Image, ImageDraw

W, H = 800, 1000
BG_TOP, BG_BOT = (234, 219, 198), (243, 233, 222)
BEZEL = (23, 41, 58)
SX0, SY0, SX1, SY1 = 190, 90, 610, 1000     # tela (420×910)
STATUS = 36                                  # barra de status (fundo do app)


def main(src, out):
    im = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):   # degradê vertical suave, como o antigo
        k = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * k) for a, b in zip(BG_TOP, BG_BOT)))
    # sombra leve + corpo do celular (passa da borda de baixo, como no antigo)
    d.rounded_rectangle((175, 75, 625, H + 60), radius=56, fill=BEZEL)
    shot = Image.open(src).convert('RGB')
    sw = SX1 - SX0
    shot = shot.resize((sw, round(shot.height * sw / shot.width)), Image.LANCZOS)
    screen = Image.new('RGB', (sw, SY1 - SY0), shot.getpixel((4, 4)))
    screen.paste(shot.crop((0, 0, sw, min(shot.height, SY1 - SY0 - STATUS))), (0, STATUS))
    mask = Image.new('L', screen.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, sw - 1, screen.height + 60), radius=42, fill=255)
    im.paste(screen, (SX0, SY0), mask)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((348, 100, 453, 124), radius=12, fill=BEZEL)   # ilha da câmera
    im.save(out)
    print('ok', out, im.size)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
