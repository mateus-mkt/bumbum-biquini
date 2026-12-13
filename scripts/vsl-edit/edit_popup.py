#!/usr/bin/env python3
"""Edita o vídeo do popup de saída 50% (partes 24 a 29 do gerador).
Uso: python3 scripts/vsl-edit/edit_popup.py --clips DIR --out OUT.mp4
Gancho A + T1..T5 (docs/vsl/popup.md). O pitch cai no início de T4 (impresso no final)."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edit_vsl1 import render_sequence  # noqa: E402

A = 'scripts/vsl-edit/assets/'
CLIPS = {
    'G': dict(part=24, sentences=['Para.', 'Você ia fechar e continuar com o bumbum dormindo?'], inserts=[]),
    'T1': dict(part=25, sentences=[
        'Você pensa: será que funciona pra mim?',
        'Já tentou de tudo e nada acordou esse bumbum.',
        'Não foi culpa sua.'], inserts=[]),
    'T2': dict(part=26, sentences=[
        'Então eu libero metade do preço',
        'pra você parar de enrolar e começar,',
        'com o app, o ritual e os três bônus.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='METADE DO PREÇO', fs=42)]),
    'T3': dict(part=27, sentences=[
        'E ainda tem os sete dias de garantia.',
        'Você faz o ritual, e se não sentir o bumbum acordar,',
        'devolvemos tudo.'], inserts=[
        dict(kind='img', src=A + 'selo-7dias.png', t0=0.05, t1=0.95, scale=0.86)]),
    'T4': dict(part=28, sentences=[
        'Pensa: o risco de tentar é pequeno.',
        'As vagas tão acabando.',
        'Depois, é mais um mês com o bumbum dormindo.'], inserts=[
        dict(kind='ba', img='provas/p3.webp', t0=0.05, t1=0.95, title='ELAS ACORDARAM.')]),
    'T5': dict(part=29, sentences=[
        'Essa é a última chance de pegar metade do preço.',
        'Toca no botão aí embaixo e acorda esse bumbum.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='ÚLTIMA CHANCE', fs=42)]),
}
SEQ = ['G', 'T1', 'T2', 'T3', 'T4', 'T5']

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--noise', type=float, default=-30)
    a = ap.parse_args()
    ends = render_sequence(SEQ, CLIPS, Path(a.clips), a.out, a.noise)
    print('pitchSeconds sugerido (fim de T3):', ends['T3'])
