#!/usr/bin/env python3
"""Gera os cartões (PNG) usados como insert nas VSLs: linha do tempo e selo de garantia.
Uso: python3 scripts/vsl-edit/make_cards.py   (grava em scripts/vsl-edit/assets/)"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / 'assets'
BOLD = '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
REG = '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'
NAVY, TERRA, CREAM = (31, 58, 77), (196, 102, 74), (247, 241, 234)


def card(name, big, small, w=620, h=300):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=34, fill=NAVY + (255,), outline=TERRA + (255,), width=6)
    f1 = ImageFont.truetype(BOLD, 92)
    d.text((w / 2, 100), big, font=f1, fill=TERRA + (255,), anchor='mm')
    f2 = ImageFont.truetype(REG, 34)
    lines = small.split('\n')
    for i, ln in enumerate(lines):
        d.text((w / 2, 190 + i * 44), ln, font=f2, fill=CREAM + (255,), anchor='mm')
    im.save(OUT / f'{name}.png')


card('tl-dia3', 'DIA 3', 'sente o bumbum trabalhar\nna escada')
card('tl-sem1', 'SEMANA 1', 'a calça veste diferente\natrás')
card('tl-sem2', 'SEMANA 2', 'legging e short\nparam de sobrar')
card('tl-dia21', 'DIA 21', 'a meta: parar de\nesconder o bumbum')
card('selo-7dias', '7 DIAS', 'de garantia\nnão sentiu? devolvemos tudo')
print('ok', sorted(p.name for p in OUT.glob('*.png')))
