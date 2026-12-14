#!/usr/bin/env python3
"""Edita a Mini VSL 2 (oferta) a partir dos clipes aprovados da Bia (partes 12 a 23 do gerador).
Uso: python3 scripts/vsl-edit/edit_vsl2.py --clips DIR --out OUT.mp4
Lead A + T1..T11 (docs/vsl/vsl2.md). O pitch cai no fim de T6 (impresso no final)."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edit_vsl1 import render_sequence  # noqa: E402

A = 'scripts/vsl-edit/assets/'
BA = 'ELAS ACORDARAM.\\NSUA VEZ.'
CLIPS = {
    'L': dict(part=12, sentences=[
        'Seu ritual ficou pronto.',
        'Agora a decisão é sua: acorda esse bumbum ou segue igual.',
        'Em dois minutos eu te mostro como.'], inserts=[]),
    'T1': dict(part=13, sentences=[
        'Resumindo: seu bumbum dormiu, e o treino que te passaram só fez a coxa crescer.',
        'Acorda ele primeiro, ou fica igual.'], inserts=[
        dict(kind='title', t0=0.62, t1=1.0, title='ACORDA PRIMEIRO')]),
    'T2': dict(part=14, sentences=[
        'O Efeito Biquíni: sete minutos, deitada na cama, antes de levantar.',
        'O mesmo ritual todo dia.',
        'Sem enrolação.'], inserts=[
        dict(kind='img', src=A + 'mockup-app-v3.png', t0=0.05, t1=0.62, scale=0.88, title='EFEITO BIQUÍNI')]),
    'T3': dict(part=15, sentences=[
        'Tudo num app.',
        'Aperta o play e a voz te guia em cada movimento.',
        'Sem academia, sem equipamento, sem complicação.'], inserts=[
        dict(kind='vid', src='site/assets/video/ritual/ponte.mp4', t0=0.08, t1=0.62, scale=0.9, title='A VOZ TE GUIA')]),
    'T4': dict(part=16, sentences=[
        'O plano: dia três, você sente o bumbum trabalhar na escada.',
        'Primeira semana, a calça veste diferente atrás.'], inserts=[
        dict(kind='img', src=A + 'tl-dia3.png', t0=0.04, t1=0.5, scale=0.86),
        dict(kind='img', src=A + 'tl-sem1.png', t0=0.52, t1=0.98, scale=0.86)]),
    'T5': dict(part=17, sentences=[
        'Segunda semana, legging e short param de sobrar.',
        'Dia vinte e um, a meta: parar de esconder o bumbum.'], inserts=[
        dict(kind='img', src=A + 'tl-sem2.png', t0=0.02, t1=0.46, scale=0.86),
        dict(kind='img', src=A + 'tl-dia21.png', t0=0.48, t1=0.98, scale=0.86)]),
    'T6': dict(part=18, sentences=[
        'Cada corpo responde de um jeito.',
        'O caminho é o mesmo: acordar primeiro, treinar depois.',
        'O treino comum pula essa etapa.'], inserts=[
        dict(kind='ba', img='provas/p2.webp', t0=0.04, t1=0.34, title=BA),
        dict(kind='ba', img='provas/p3.webp', t0=0.35, t1=0.65, title=BA),
        dict(kind='ba', img='provas/p4.webp', t0=0.66, t1=0.97, title=BA)]),
    'T7': dict(part=19, sentences=[
        'E você leva três bônus:',
        'Pose de Biquíni, Bumbum na Rua, e Biquíni Certo,',
        'pro modelo que valoriza o seu formato.'], inserts=[
        dict(kind='img', img='capa-pose-v2.webp', t0=0.2, t1=0.36, scale=0.86, title='3 BÔNUS'),
        dict(kind='img', img='capa-rua-v2.webp', t0=0.36, t1=0.49, scale=0.86, title='3 BÔNUS'),
        dict(kind='img', img='capa-certo-v2.webp', t0=0.49, t1=0.62, scale=0.86, title='3 BÔNUS')]),
    'T8': dict(part=20, sentences=[
        'Faz a conta: academia, creme, clínica.',
        'Quanto já foi, e o bumbum continuou dormindo?',
        'Aqui é menos que um mês de academia.'], inserts=[]),
    'T9': dict(part=21, sentences=[
        'E o risco é todo nosso: sete dias de garantia.',
        'Não sentiu o bumbum acordar, ou não gostou?',
        'Devolvemos tudo.'], inserts=[
        dict(kind='img', src=A + 'selo-7dias.png', t0=0.05, t1=0.95, scale=0.86)]),
    'T10': dict(part=22, sentences=[
        'Sem risco, a única coisa que você perde é a vaga.',
        'Tá acabando.',
        'Última chance dessa turma.',
        'Toca no botão aí embaixo.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='ÚLTIMA CHANCE DA TURMA', fs=34)]),
    'T11': dict(part=23, sentences=[
        'Ou você entra agora, ou fica mais um mês com o bumbum dormindo.',
        'Você decide.'], inserts=[
        dict(kind='ba', img='provas/p5.webp', t0=0.10, t1=0.52),
        dict(kind='ba', img='provas/p6.webp', t0=0.53, t1=0.92)]),
}
SEQ = ['L', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11']

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--noise', type=float, default=-30)
    a = ap.parse_args()
    ends = render_sequence(SEQ, CLIPS, Path(a.clips), a.out, a.noise)
    print('pitchSeconds sugerido (fim de T6):', ends['T6'])
