#!/usr/bin/env python3
"""Capas quadradas dos produtos: recorta a grade do Gemini (ou usa PNGs soltos), escreve o título
em Montserrat ExtraBold e exporta para o app (webp 600x600 (capa-<id>-<versao>.webp)) e para a Cakto (jpg 1000x1000).

Uso:
  python3 scripts/capa.py --grade grade.jpg --font Montserrat-ExtraBold.ttf --cakto-out /caminho/cakto
  python3 scripts/capa.py --solta acelerador=a.png --solta cha=c.png --font ...

A grade tem 3 colunas x 2 linhas, na ordem: acelerador, lista, barriga / cha, combo.
A arte vem SEM texto (ver docs/prompts-imagens.md); o título é desenhado aqui, com a fonte da marca.
Fonte: https://fonts.google.com/specimen/Montserrat (peso 800)."""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ORDEM = ['acelerador', 'lista', 'barriga', 'cha', 'combo']
TITULOS = {
    'acelerador': ['Acelerador', 'Bumbum Cheio'],
    'lista': ['Lista', 'Bumbum Cheio'],
    'barriga': ['Barriga', 'de Biquíni'],
    'cha': ['Chás Asiáticos', 'Shot Ativa Bumbum'],
    'combo': ['Combo Efeito', 'Biquíni Completo'],
}
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _faixas(v, limiar):
    out, ini = [], None
    for i, x in enumerate(v > limiar):
        if x and ini is None:
            ini = i
        if not x and ini is not None:
            out.append((ini, i - 1)); ini = None
    if ini is not None:
        out.append((ini, len(v) - 1))
    return out


def recortar_grade(caminho):
    """Acha os quadrados da grade pelo contraste com o fundo creme das bordas."""
    im = Image.open(caminho).convert('RGB')
    a = np.asarray(im).astype(int)
    dif = np.abs(a - a[2, 2]).sum(2) > 40
    cols, linhas = _faixas(dif.sum(0), 100), _faixas(dif.sum(1), 100)
    tiles = []
    for (y0, y1) in linhas:
        for (x0, x1) in cols:
            tiles.append(im.crop((x0, y0, x1 + 1, y1 + 1)))
    return dict(zip(ORDEM, tiles))


def compor(arte, linhas, fonte, lado):
    im = arte.convert('RGB')
    # corta para quadrado exato e amplia (LANCZOS) até o lado pedido
    m = min(im.size)
    im = im.crop(((im.width - m) // 2, (im.height - m) // 2, (im.width + m) // 2, (im.height + m) // 2)).resize((lado, lado), Image.LANCZOS)
    # degradê escuro na base (azul-marinho da marca) para o título ter contraste
    base = np.asarray(im).astype(float)
    navy = np.array([0x1F, 0x3A, 0x4D], float)
    y = np.linspace(0, 1, lado)[:, None, None]
    a = np.clip((y - .62) / .38, 0, 1) ** 1.3 * .82
    im = Image.fromarray((base * (1 - a) + navy * a).astype('uint8'))
    d = ImageDraw.Draw(im)
    tam = int(lado * .086)
    while True:
        f = ImageFont.truetype(fonte, tam)
        if max(d.textlength(t, font=f) for t in linhas) <= lado * .86:
            break
        tam -= 2
    alt = int(tam * 1.22)
    y0 = int(lado * .955) - alt * len(linhas)
    for i, t in enumerate(linhas):
        w = d.textlength(t, font=f)
        d.text(((lado - w) / 2 + 2, y0 + i * alt + 3), t, font=f, fill=(0, 0, 0, 90))   # sombra leve
        d.text(((lado - w) / 2, y0 + i * alt), t, font=f, fill=(0xF5, 0xEF, 0xE7))
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--grade')
    ap.add_argument('--solta', action='append', default=[], help='id=arquivo.png')
    ap.add_argument('--font', required=True)
    ap.add_argument('--cakto-out', help='pasta para os JPG 1000x1000 da Cakto')
    ap.add_argument('--app-out', default=os.path.join(RAIZ, 'site', 'assets', 'img'))
    ap.add_argument('--versao', default='v2', help='sufixo do arquivo (muda o nome p/ furar o cache de 30 dias do nginx)')
    ap.add_argument('--limpas-out', help='pasta para guardar as artes sem título')
    a = ap.parse_args()
    artes = recortar_grade(a.grade) if a.grade else {}
    for s in a.solta:
        k, v = s.split('=', 1)
        artes[k] = Image.open(v)
    for k, arte in artes.items():
        if a.limpas_out:
            os.makedirs(a.limpas_out, exist_ok=True)
            arte.convert('RGB').save(os.path.join(a.limpas_out, f'{k}-sem-titulo.png'))
        compor(arte, TITULOS[k], a.font, 600).save(os.path.join(a.app_out, f'capa-{k}-{a.versao}.webp'), 'WEBP', quality=88, method=6)
        if a.cakto_out:
            os.makedirs(a.cakto_out, exist_ok=True)
            compor(arte, TITULOS[k], a.font, 1000).save(os.path.join(a.cakto_out, f'{k}-1000.jpg'), 'JPEG', quality=92)
        print('ok', k, arte.size)


if __name__ == '__main__':
    main()
