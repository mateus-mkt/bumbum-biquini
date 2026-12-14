#!/usr/bin/env python3
"""Troca o print do app antigo da VSL 1 (quiz) colando por cima do mp4 já editado.

Uso: python3 scripts/vsl-edit/patch_vsl1.py <entrada.mp4> <saida.mp4>

Insert "7 MINUTOS NA CAMA" (quadros 904..1009 a 30 fps, caixa 632×790 em x=44, y=134, medidos no vsl1.mp4
de 14/12): o app antigo ("Bom dia, Linda. Não levanta ainda.") vira scripts/vsl-edit/assets/mockup-app-v3.png.
Áudio copiado sem mexer."""
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from patch_vsl2 import CRF, FPS, H, REPO, W, paste, rgba_img  # noqa: E402

FRAMES = (904, 1009)
BOX = (44, 134, 632, 790)
SRC_IMG = REPO / 'scripts/vsl-edit/assets/mockup-app-v3.png'


def main(src, dst):
    x, y, w, h = BOX
    img, m = rgba_img(SRC_IMG, w, h)
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                           stdout=subprocess.PIPE)
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
                            '-r', str(FPS), '-i', '-', '-i', src, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264',
                            '-preset', 'slow', '-crf', CRF, '-pix_fmt', 'yuv420p', '-c:a', 'copy',
                            '-movflags', '+faststart', dst], stdin=subprocess.PIPE)
    size = W * H * 3
    n = 0
    while True:
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        f = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        if FRAMES[0] <= n <= FRAMES[1]:
            f = f.copy()
            paste(f, img, m, x, y)
        enc.stdin.write(f.tobytes())
        n += 1
    enc.stdin.close()
    enc.wait()
    dec.wait()
    print(f'ok: {n} quadros -> {dst}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
