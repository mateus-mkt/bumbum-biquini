#!/usr/bin/env python3
"""Edita a Mini VSL 2 v5 (oferta) a partir dos clipes aprovados da Bia (projeto VSL 2 v5, partes 1 a 15).
Uso: python3 scripts/vsl-edit/edit_vsl2.py --clips DIR [--lead A|B|C] --out OUT.mp4
Lead + T1..T12 (docs/vsl/vsl2.md). O pitch começa em T8 (o fim de T7 é impresso no final)."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from edit_vsl1 import render_sequence  # noqa: E402

A = 'scripts/vsl-edit/assets/'
BA = 'ELAS ACORDARAM.\\NSUA VEZ.'
# v5 (docs/vsl/vsl2.md): projeto "Efeito Biquíni · VSL 2 v5 (mecanismo)", partes 1-3 = leads A/B/C, 4-15 = T1..T12.
CLIPS = {
    'A': dict(part=1, sentences=[
        'Seu ritual ficou pronto.',
        'Agora a decisão é sua: acorda esse bumbum ou segue igual.',
        'Em dois minutos eu te mostro como.'], inserts=[]),
    'B': dict(part=2, sentences=[
        'Tem mulher que nunca pisou na academia e tem mais bumbum que quem agacha.',
        'Em dois minutos eu te mostro por quê.'], inserts=[]),
    'C': dict(part=3, sentences=[
        'Academia, creme, clínica, YouTube.',
        'Nada acordou o bumbum.',
        'Não é culpa sua.',
        'Em dois minutos eu te mostro o que faltou.'], inserts=[]),
    'T1': dict(part=4, sentences=[
        'Resumindo: sentada o dia todo, seu bumbum desligou, e a coxa rouba o trabalho dele.',
        'Por isso o agachamento só cresceu coxa.'], inserts=[
        dict(kind='title', t0=0.3, t1=1.0, title='A COXA ROUBA\\NO TRABALHO DELE')]),
    'T2': dict(part=5, sentences=[
        'E treinar mais pesado não resolve.',
        'Em pé a coxa sempre ganha.',
        'Deitada, de joelho dobrado, ela fica de fora.'], inserts=[
        dict(kind='title', t0=0.55, t1=1.0, title='DEITADA, A COXA\\NFICA DE FORA')]),
    'T3': dict(part=6, sentences=[
        'Esse é o Efeito Biquíni: sete minutos deitada na cama, antes de levantar, com o comando indo direto pro bumbum.'],
        inserts=[dict(kind='img', src=A + 'mockup-app-v3.png', t0=0.05, t1=0.7, scale=0.88, title='EFEITO BIQUÍNI')]),
    'T4': dict(part=7, sentences=[
        'Por que de manhã?',
        'Ligado cedo, ele trabalha em cada degrau, cada vez que você levanta.',
        'Quem treina é o seu dia.'], inserts=[
        dict(kind='img', img='quiz/escada.webp', t0=0.15, t1=0.72, scale=0.92),
        dict(kind='title', t0=0.72, t1=1.0, title='QUEM TREINA\\NÉ O SEU DIA')]),
    'T5': dict(part=8, sentences=[
        'Tudo num app: aperta o play e a voz te guia em cada movimento.',
        'Sem academia, sem equipamento, sem sair da cama.'], inserts=[
        dict(kind='vid', src='site/assets/video/ritual/ponte.mp4', t0=0.08, t1=0.62, scale=0.9, title='A VOZ TE GUIA')]),
    'T6': dict(part=9, sentences=[
        'Dia três, você sente o bumbum na escada: é o sinal de que acordou.',
        'Primeira semana, a calça veste diferente atrás.'], inserts=[
        dict(kind='img', src=A + 'tl-dia3.png', t0=0.04, t1=0.55, scale=0.86),
        dict(kind='img', src=A + 'tl-sem1.png', t0=0.57, t1=0.98, scale=0.86)]),
    'T7': dict(part=10, sentences=[
        'Dia vinte e um, a meta: parar de esconder o bumbum.',
        'Cada corpo responde de um jeito, mas o caminho é esse.'], inserts=[
        dict(kind='img', src=A + 'tl-dia21.png', t0=0.02, t1=0.4, scale=0.86),
        dict(kind='ba', img='provas/p2.webp', t0=0.42, t1=0.62, title=BA),
        dict(kind='ba', img='provas/p3.webp', t0=0.62, t1=0.81, title=BA),
        dict(kind='ba', img='provas/p4.webp', t0=0.81, t1=0.99, title=BA)]),
    # ---- pitch (início de T8) ----
    'T8': dict(part=11, sentences=[
        'E você leva três bônus:',
        'Pose de Biquíni, Bumbum na Rua, e Biquíni Certo,',
        'pro modelo que valoriza o seu formato.'], inserts=[
        dict(kind='img', img='capa-pose-v2.webp', t0=0.2, t1=0.36, scale=0.86, title='3 BÔNUS'),
        dict(kind='img', img='capa-rua-v2.webp', t0=0.36, t1=0.49, scale=0.86, title='3 BÔNUS'),
        dict(kind='img', img='capa-certo-v2.webp', t0=0.49, t1=0.62, scale=0.86, title='3 BÔNUS')]),
    'T9': dict(part=12, sentences=[
        'Faz a conta: academia, creme, clínica.',
        'Quanto já foi, e o bumbum continuou dormindo?',
        'Aqui é menos que um mês de academia.'], inserts=[]),
    'T10': dict(part=13, sentences=[
        'E o risco é todo nosso: sete dias de garantia.',
        'Não sentiu o bumbum acordar, ou não gostou?',
        'Devolvemos tudo.'], inserts=[
        dict(kind='img', src=A + 'selo-7dias.png', t0=0.05, t1=0.95, scale=0.86)]),
    'T11': dict(part=14, sentences=[
        'Sem risco, a única coisa que você perde é a vaga.',
        'Tá acabando.',
        'Última chance dessa turma.',
        'Toca no botão aí embaixo.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='ÚLTIMA CHANCE DA TURMA', fs=34)]),
    'T12': dict(part=15, sentences=[
        'Ou você acorda esse bumbum agora, ou passa mais um mês com a coxa fazendo o trabalho dele.',
        'Você decide.'], inserts=[
        dict(kind='ba', img='provas/p5.webp', t0=0.10, t1=0.52),
        dict(kind='ba', img='provas/p6.webp', t0=0.53, t1=0.92)]),
}
BODY = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12']

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', required=True)
    ap.add_argument('--lead', default='A', choices=['A', 'B', 'C'])
    ap.add_argument('--out', required=True)
    ap.add_argument('--noise', type=float, default=-30)
    a = ap.parse_args()
    ends = render_sequence([a.lead] + BODY, CLIPS, Path(a.clips), a.out, a.noise)
    print('pitchSeconds sugerido (fim de T7 = início dos bônus):', ends['T7'])
