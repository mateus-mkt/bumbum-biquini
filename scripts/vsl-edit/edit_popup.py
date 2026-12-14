#!/usr/bin/env python3
"""Edita o vídeo do popup de saída 50% (partes 30 a 33 do gerador).
Uso: python3 scripts/vsl-edit/edit_popup.py --clips DIR --out OUT.mp4
Roteiro v5 (docs/vsl/popup.md): partes 30 a 33 do gerador. O pitch cai no fim de P1 (impresso no final)."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edit_vsl1 import render_sequence  # noqa: E402

A = 'scripts/vsl-edit/assets/'
SPEED = 1.2   # fala acelerada (a fala natural do clipe é lenta para prender a atenção)
YB = 0.22     # com zoom, o corte sobe para manter o rosto no quadro
CLIPS = {
    'P1': dict(speed=SPEED, zoom=1.4, ybias=YB, part=30, sentences=[
        'Linda, eu vi aqui que você fez o teste até o fim,',
        'e o seu bumbum tá pedindo pra acordar.'], inserts=[]),
    'P2': dict(speed=SPEED, zoom=1.5, ybias=YB, part=31, sentences=[
        'Eu libero metade do preço',
        'só pra algumas pessoas que se encaixam no método.',
        'E você é uma delas.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='METADE DO PREÇO', fs=42)]),
    'P3': dict(speed=SPEED, zoom=1.4, ybias=YB, part=32, sentences=[
        'Você leva o app, o ritual de sete minutos,',
        'os três bônus e sete dias de garantia.',
        'Não gostou, devolvemos tudo.'], inserts=[
        dict(kind='img', src=A + 'selo-7dias.png', t0=0.62, t1=0.98, scale=0.86)]),
    'P4': dict(speed=SPEED, zoom=1.5, ybias=YB, part=33, sentences=[
        'Toca no botão aí embaixo',
        'e vamos juntas aumentar esse bumbum.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='ÚLTIMA CHANCE', fs=42)]),
}
SEQ = ['P1', 'P2', 'P3', 'P4']

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--noise', type=float, default=-30)
    a = ap.parse_args()
    ends = render_sequence(SEQ, CLIPS, Path(a.clips), a.out, a.noise)
    print('pitchSeconds sugerido (fim de P1):', ends['P1'])
