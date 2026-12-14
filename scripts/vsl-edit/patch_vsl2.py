#!/usr/bin/env python3
"""Troca as imagens antigas da Mini VSL 2 colando por cima do mp4 já editado (sem os clipes originais).

Uso: python3 scripts/vsl-edit/patch_vsl2.py <entrada.mp4> <saida.mp4>

O que muda (quadros a 30 fps, medidos no vsl2.mp4 de 14/12):
- T2, quadros 464..590: o print do app antigo (caixa 632×790 em x=44, y=134) vira
  scripts/vsl-edit/assets/mockup-app-v3.png (app atual; gerado por shot_app.mjs + mockup_app.py).
- T7: os 3 cartões chapados com emoji (caixa 618×464 em x=50, y=298) viram as capas que o app usa hoje
  (site/assets/img/capa-{pose,rua,certo}-v2.webp), 618×618, mesmo centro. Cada capa entra no quadro em
  que a legenda fala o nome (antes os cartões vinham ~0,4 s adiantados):
    Pose de Biquíni 1641..1685 · Bumbum na Rua 1686..1719 · Biquíni Certo 1720..1757.
  O escurecimento original acaba no quadro 1734; de 1735 a 1757 o script escurece igual ao editor
  (fator 0,21, medido no próprio vídeo) e recoloca o título "3 BÔNUS" e a legenda "E BIQUÍNI CERTO," copiados do quadro 1734.
Áudio copiado sem mexer."""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[2]
W, H, FPS = 720, 1280, 30
CRF = '24'   # ~ mesmo tamanho do original (5–6 MB); 20 dava 8,4 MB

MOCK = dict(frames=(464, 590), box=(44, 134, 632, 790), src=REPO / 'scripts/vsl-edit/assets/mockup-app-v3.png')
CARD_BOX = (51, 221, 618, 618)          # cobre a caixa antiga 50..667 × 298..761 com folga
CARDS = [((1641, 1685), 'capa-pose-v2.webp'),
         ((1686, 1719), 'capa-rua-v2.webp'),
         ((1720, 1757), 'capa-certo-v2.webp')]
DIM_END = 1734                           # último quadro escurecido no original
TITLE_REF = 1734                         # quadro de onde copiamos o título "3 BÔNUS"
TITLE_ROWS = (20, 130)
SUB_ROWS, SUB_COLS = (930, 1120), (30, 690)


def rgba_img(path, w, h, radius=0):
    im = Image.open(path).convert('RGB').resize((w, h), Image.LANCZOS)
    a = np.asarray(im).copy()
    if radius:
        m = Image.new('L', (w, h), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
        return a, (np.asarray(m) > 127)
    return a, np.ones((h, w), bool)


def paste(frame, img, mask, x, y):
    h, w = mask.shape
    reg = frame[y:y + h, x:x + w]
    reg[mask] = img[mask]


def dilate(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(m, dy, 0), dx, 1)
    return out


def main(src, dst):
    mx, my, mw, mh = MOCK['box']
    mock, mock_m = rgba_img(MOCK['src'], mw, mh)
    cx, cy, cw, ch = CARD_BOX
    cards = [(a, b, *rgba_img(REPO / 'site/assets/img' / f, cw, ch, radius=26)) for (a, b), f in CARDS]

    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                            '-r', str(FPS), '-i', '-', '-i', src, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264',
                            '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-c:a', 'copy',
                            '-movflags', '+faststart', dst], stdin=subprocess.PIPE)
    size = W * H * 3
    title = sub_ref = None
    n = 0
    while True:
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
        if n == TITLE_REF:   # título branco + contorno: máscara dos pixels claros, com folga p/ o contorno
            band = f[TITLE_ROWS[0]:TITLE_ROWS[1]]
            m = dilate(band.min(axis=2) > 200, 4)
            title = (band.copy(), m)
            # legenda "E BIQUÍNI CERTO," já escurecida (mesmo texto até o quadro 1757): copiar dela evita
            # manter claros os brancos do fundo (costura da legging) que uma máscara no quadro sem escurecer pegaria
            sb = f[SUB_ROWS[0]:SUB_ROWS[1], SUB_COLS[0]:SUB_COLS[1]]
            sub_ref = (sb.copy(), dilate(sb.max(axis=2) > 110, 5))
        if MOCK['frames'][0] <= n <= MOCK['frames'][1]:
            paste(f, mock, mock_m, mx, my)
        for a, b, img, m in cards:
            if a <= n <= b:
                if n > DIM_END:
                    f = (f.astype(np.float32) * 0.21).round().astype(np.uint8)
                    sb, sm = sub_ref
                    f[SUB_ROWS[0]:SUB_ROWS[1], SUB_COLS[0]:SUB_COLS[1]][sm] = sb[sm]
                    if title is not None:
                        tb, tm = title
                        f[TITLE_ROWS[0]:TITLE_ROWS[1]][tm] = tb[tm]
                paste(f, img, m, cx, cy)
        enc.stdin.write(f.tobytes())
        n += 1
    enc.stdin.close()
    enc.wait()
    dec.wait()
    print(f'ok: {n} quadros -> {dst}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
