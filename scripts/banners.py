#!/usr/bin/env python3
"""Separa a pilha de banners de checkout (5 banners empilhados numa imagem do Gemini) e exporta
1600x627 JPG, o tamanho do banner do checkout do Efeito Biquíni na Cakto (exibido ~749 px no desktop, ~340 no celular).
Uso: python3 scripts/banners.py pilha.jpg site/assets/img/checkout [--ordem acelerador,lista,barriga,cha,combo]"""
import argparse
import os

import numpy as np
from PIL import Image, ImageFilter


def faixas(im):
    """Acha os banners pelas faixas separadoras (linhas de cor uniforme)."""
    a = np.asarray(im.convert('RGB')).astype(float)
    sep = a.std(1).mean(1) < 4
    out, ini = [], 0
    i = 0
    while i < len(sep):
        if sep[i]:
            j = i
            while j + 1 < len(sep) and sep[j + 1]:
                j += 1
            if j - i >= 3:   # faixa de verdade, não uma linha lisa isolada
                out.append((ini, i)); ini = j + 1
            i = j
        i += 1
    out.append((ini, len(sep)))
    return [(y0, y1) for y0, y1 in out if y1 - y0 > 50]


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('pilha'); ap.add_argument('saida')
    ap.add_argument('--ordem', default='acelerador,lista,barriga,cha,combo')
    a = ap.parse_args()
    im = Image.open(a.pilha).convert('RGB')
    os.makedirs(a.saida, exist_ok=True)
    for k, (y0, y1) in zip(a.ordem.split(','), faixas(im)):
        b = im.crop((0, y0, im.width, y1)).resize((1600, 627), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 80, 2))
        b.save(os.path.join(a.saida, f'banner-{k}.jpg'), 'JPEG', quality=92)
        print('ok', k, y1 - y0)
