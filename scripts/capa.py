#!/usr/bin/env python3
"""Capas quadradas dos produtos: recorta a grade do Gemini (ou usa PNGs soltos), escreve o título
em Montserrat ExtraBold e exporta para o app (webp 600x600 (capa-<id>-<versao>.webp)) e para a Cakto (jpg 1000x1000).

Uso:
  python3 scripts/capa.py --grade grade.jpg --font Montserrat-ExtraBold.ttf --cakto-out /caminho/cakto
  python3 scripts/capa.py --solta acelerador=a.png --solta cha=c.png --font ...

A grade tem 3 colunas x 2 linhas, na ordem: acelerador, lista, barriga / cha, combo.
Bônus do ritual: --ordem pose,rua,certo (1 linha, 3 colunas).
A arte vem SEM texto (ver docs/prompts-imagens.md); o título é desenhado aqui, com a fonte da marca.
Fonte: https://fonts.google.com/specimen/Montserrat (peso 800)."""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ORDEM = ['acelerador', 'lista', 'barriga', 'cha', 'combo']
TITULOS = {
    'acelerador': ['Prato', 'Que Empina'],
    'lista': ['Mercado', 'do Bumbum'],
    'barriga': ['Barriga', 'de Biquíni'],
    'cha': ['Shot Ativa', 'Bumbum'],
    'combo': ['Kit Biquíni', 'Completo'],
    'lisinho': ['Bumbum', 'Lisinho'],
    'cadeira': ['Bumbum', 'na Cadeira'],
    'dupla': ['Lisinho', '+ Cadeira'],
    'pose': ['Pose', 'de Biquíni'],
    'rua': ['Bumbum', 'na Rua'],
    'certo': ['Biquíni', 'Certo'],
}
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _faixas_legado(v, limiar):
    out, ini = [], None
    for i, x in enumerate(v > limiar):
        if x and ini is None:
            ini = i
        if not x and ini is not None:
            out.append((ini, i - 1)); ini = None
    if ini is not None:
        out.append((ini, len(v) - 1))
    return out


def _entre_faixas(v):
    """Intervalos entre faixas separadoras (linhas/colunas de cor quase uniforme)."""
    sep = v < 4
    out, ini, i = [], 0, 0
    while i < len(sep):
        if sep[i]:
            j = i
            while j + 1 < len(sep) and sep[j + 1]:
                j += 1
            if j - i >= 3:
                out.append((ini, i)); ini = j + 1
            i = j
        i += 1
    out.append((ini, len(sep)))
    return [(a, b) for a, b in out if b - a > 50]


def recortar_grade(caminho, ordem=ORDEM):
    """Acha os quadrados da grade pelas faixas separadoras (creme) entre eles."""
    im = Image.open(caminho).convert('RGB')
    a = np.asarray(im).astype(float)
    linhas, cols = _entre_faixas(a.std(1).mean(1)), _entre_faixas(a.std(0).mean(1))
    tiles = [im.crop((x0, y0, x1, y1)) for (y0, y1) in linhas for (x0, x1) in cols]
    return dict(zip(ordem, tiles))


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
    ap.add_argument('--ordem', default=','.join(ORDEM), help='ids da grade, em ordem de leitura (ex.: pose,rua,certo)')
    ap.add_argument('--font', required=True)
    ap.add_argument('--cakto-out', help='pasta para os JPG 1000x1000 da Cakto')
    ap.add_argument('--app-out', default=os.path.join(RAIZ, 'site', 'assets', 'img'))
    ap.add_argument('--versao', default='v2', help='sufixo do arquivo (muda o nome p/ furar o cache de 30 dias do nginx)')
    ap.add_argument('--limpas-out', help='pasta para guardar as artes sem título')
    a = ap.parse_args()
    artes = recortar_grade(a.grade, a.ordem.split(',')) if a.grade else {}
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
