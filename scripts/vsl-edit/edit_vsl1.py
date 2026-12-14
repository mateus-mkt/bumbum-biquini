#!/usr/bin/env python3
"""Edita a Mini VSL 1 (o ritual) a partir dos clipes aprovados da Bia.

Entrada: pasta com cena-01-parte-NN.mp4 (os clipes do gerador, 720x1280).
Saída: um mp4 vertical (720x1280, 30 fps) com
  - corte do começo/fim ociosos de cada clipe (detecção de silêncio),
  - punch-in alternado (1.00x / 1.07x) para dar ritmo nos cortes secos,
  - legenda queimada em blocos curtos (tempo ajustado às pausas da fala),
  - inserts: antes e depois reais (provas p1–p6), 4 formatos de bumbum, mockup do app,
  - chips de texto (ex.: VAGAS ACABANDO).

Uso:
  python3 scripts/vsl-edit/edit_vsl1.py --clips DIR --lead A --out OUT.mp4
  (--lead A|B|C escolhe a abertura; o corpo T1..T8 é o mesmo)

A legenda e os inserts são posicionados por fração da fala de cada clipe, então
sempre vale assistir o resultado e ajustar `CLIPS` abaixo se algo cair fora do ponto.
"""
import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
IMG = REPO / 'site' / 'assets' / 'img'
FONT_DIR = '/usr/share/fonts/opentype/inter'
FONT_FILE = FONT_DIR + '/Inter-ExtraBold.otf'
W, H, FPS = 720, 1280, 30

# part = número da parte no gerador (cena-01-parte-NN). sentences = frases da fala, em ordem.
# inserts: t0/t1 = fração da fala (0..1). kind: 'ba' (antes -> depois), 'img' (imagem única).
CLIPS = {
    'A': dict(part=1, sentences=[
        'Quem te mandou agachar nunca falou que o seu bumbum tá dormindo.',
        'Por isso só a coxa cresce.',
        'Fica um minuto.'], inserts=[]),
    'B': dict(part=4, sentences=[
        'Anos de academia e o bumbum continua reto.',
        'A culpa não é sua.',
        'Em um minuto eu te mostro de quem é.'], inserts=[
        dict(kind='img', img='quiz/formato-achatado.webp', t0=0.05, t1=0.36, scale=0.92)]),
    'C': dict(part=5, sentences=[
        'Canga amarrada, luz apagada, risada fingida.',
        'Chega.',
        'Não é culpa sua.',
        'Em um minuto eu te mostro por quê.'], inserts=[
        dict(kind='img', img='quiz/canga.webp', t0=0.0, t1=0.34, scale=0.92)]),
    'T1': dict(part=2, sentences=[
        'Escuta: não é genética e não é preguiça.',
        'Seu bumbum dormiu de tanto ficar sentada, e ninguém te avisou.'], inserts=[
        dict(kind='grid4', t0=0.04, t1=0.44, title='NÃO É GENÉTICA.\\NELE DORMIU.')]),
    'T2': dict(part=3, sentences=[
        'Ele virou funcionário que dorme no expediente.',
        'A coxa faz o trabalho dele, em dobro.',
        'Por isso ela cresce e ele some.'], inserts=[]),
    'T3': dict(part=6, sentences=[
        'E o treino que te passaram ignora isso.',
        'Manda agachar pesado num bumbum dormindo.',
        'Primeiro acorda, depois treina.',
        'Nessa ordem.'], inserts=[
        dict(kind='title', t0=0.62, t1=1.0, title='PRIMEIRO ACORDA.\\NDEPOIS TREINA.')]),
    'T4': dict(part=7, sentences=[
        'São sete minutos, deitada na cama, antes de levantar.',
        'Sem academia, sem peso, sem equipamento.',
        'Cabe na sua manhã.'], inserts=[
        dict(kind='img', src='scripts/vsl-edit/assets/mockup-app-novo.png', t0=0.04, t1=0.5, scale=0.88, title='7 MINUTOS NA CAMA')]),
    'T5': dict(part=8, sentences=[
        'Olha o primeiro movimento: deitada, joelhos dobrados, aperta o bumbum por três segundos e solta.',
        'Só ele.',
        'Coxa e barriga soltas.'], inserts=[]),
    'T6': dict(part=9, sentences=[
        'Dia três: você sente o bumbum trabalhar na escada.',
        'Primeira semana: a calça veste diferente atrás.',
        'Esse é o plano.'], inserts=[
        dict(kind='img', img='quiz/escada.webp', t0=0.04, t1=0.34, scale=0.92, title='DIA 3'),
        dict(kind='ba', img='provas/p1.webp', t0=0.36, t1=0.66, title='MESMA MULHER.\\NBUMBUM ACORDADO.'),
        dict(kind='ba', img='provas/p2.webp', t0=0.68, t1=0.94, title='MESMA MULHER.\\NBUMBUM ACORDADO.')]),
    'T7': dict(part=10, sentences=[
        'Dia vinte e um: a meta é você parar de se esconder.',
        'Cada corpo responde de um jeito.',
        'Ninguém muda sem começar.'], inserts=[
        dict(kind='ba', img='provas/p4.webp', t0=0.40, t1=0.80, title='ELAS ACORDARAM.')]),
    'T8': dict(part=11, sentences=[
        'As vagas dessa turma estão acabando.',
        'Agora a decisão é sua: toca em continuar meu teste e acorda esse bumbum hoje.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='VAGAS ACABANDO')]),
}
BODY = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit('ERRO: ' + ' '.join(map(str, cmd[:6])) + '\n' + r.stderr[-1500:])
    return r


def duration(path):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)])
    return float(r.stdout.strip())


def detect(path, loud_db):
    """Retorna (dur, fala_ini, fala_fim, pausas[(ini, fim)]), por energia RMS em janelas de 20 ms.

    Fala = trechos acima de `loud_db` (padrão -30 dB; a fala dos clipes fica entre -12 e -25 dB e o ruído
    de sala abaixo de -34). Trechos de fala com menos de 0,25 s (cliques, respiração) são ignorados.
    (silencedetect não serve: olha o pico das amostras e o ruído de sala passa do limiar.)"""
    import numpy as np
    dur = duration(path)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', '16000',
                          '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(float) / 32768
    win = 320  # 20 ms
    n = len(x) // win
    rms = np.sqrt((x[:n * win].reshape(n, win) ** 2).mean(axis=1)) + 1e-9
    loud = 20 * np.log10(rms) > loud_db
    # une buracos de até 2 janelas (80 ms) entre sílabas
    k = 2
    pad = np.pad(loud, k)
    loud = np.array([pad[i:i + 2 * k + 1].any() for i in range(n)])
    runs, i = [], 0
    while i < n:
        if loud[i]:
            j = i
            while j < n and loud[j]:
                j += 1
            if (j - i) * 0.02 >= 0.25:
                runs.append((i * 0.02, j * 0.02))
            i = j
        else:
            i += 1
    if not runs:
        return dur, 0.0, dur, []
    ini, fim = runs[0][0], runs[-1][1]
    inner = [(runs[m][1], runs[m + 1][0]) for m in range(len(runs) - 1)
             if runs[m + 1][0] - runs[m][1] >= 0.10]
    return dur, ini, fim, inner


def boundaries(sentences, ini, fim, inner):
    """Tempo (s) do fim de cada frase: usa a pausa mais perto da proporção por caracteres."""
    lens = [len(s) for s in sentences]
    total = sum(lens)
    acc, res = 0, []
    for ln in lens[:-1]:
        acc += ln
        guess = ini + (fim - ini) * acc / total
        best = min(inner, key=lambda p: abs((p[0] + p[1]) / 2 - guess), default=None)
        if best and abs((best[0] + best[1]) / 2 - guess) < 0.18 * (fim - ini):
            res.append((best[0] + best[1]) / 2)
        else:
            res.append(guess)
    res.append(fim)
    return res


def ts(t):
    t = max(0.0, t)
    return f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'


def chunks(sentence, max_chars=22):
    words = sentence.split()
    out, cur = [], []
    for w in words:
        if cur and len(' '.join(cur + [w])) > max_chars:
            out.append(cur)
            cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    # não termina bloco em palavra curta (a, o, e, de, que...): leva para o próximo
    for i in range(len(out) - 1):
        while len(out[i]) > 1 and len(out[i][-1].strip(',.:;!?')) <= 2:
            out[i + 1].insert(0, out[i].pop())
    return out


def make_ass(path, sentences, ini, ends, off):
    lines = []
    start = ini
    for sent, end in zip(sentences, ends):
        cs = chunks(sent)
        n = sum(len(' '.join(c)) for c in cs)
        t = start
        for c in cs:
            txt = ' '.join(c)
            d = (end - start) * len(txt) / n
            if len(c) >= 3:  # quebra em 2 linhas
                h = (len(c) + 1) // 2
                txt = ' '.join(c[:h]) + '\\N' + ' '.join(c[h:])
            lines.append(f'Dialogue: 0,{ts(t - off)},{ts(t + d - off)},Cap,,0,0,0,,{txt.upper()}')
            t += d
        start = end
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Cap,Inter,58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,5,1,2,40,40,190,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
"""
    path.write_text(head + '\n'.join(lines) + '\n', encoding='utf-8')


def esc(txt):
    return txt.replace('\\N', '\n').replace(':', '\\:').replace("'", '').replace('%', '\\%')


def edit_clip(key, spec, clips_dir, work, noise_db, zoom, out):
    src = clips_dir / f"cena-01-parte-{spec['part']:02d}.mp4"
    if not src.exists():
        sys.exit(f'Falta o clipe: {src}')
    speed = spec.get('speed', 1.0)
    if speed != 1.0:  # acelera antes de detectar a fala (voz mantém o tom com atempo)
        fast = work / f'{key}-fast.mp4'
        run(['ffmpeg', '-hide_banner', '-y', '-i', str(src), '-filter_complex',
             f'[0:v]setpts=PTS/{speed}[v];[0:a]atempo={speed}[a]', '-map', '[v]', '-map', '[a]',
             '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-c:a', 'aac', '-b:a', '192k', str(fast)])
        src = fast
    dur, ini, fim, inner = detect(src, noise_db)
    ss = max(0.0, ini - 0.12)
    to = min(dur, fim + 0.28)
    ends = boundaries(spec['sentences'], ini, fim, inner)
    ass = work / f'{key}.ass'
    make_ass(ass, spec['sentences'], ini, ends, ss)
    clip_len = to - ss
    speech = fim - ini

    inputs = ['-ss', f'{ss:.3f}', '-t', f'{clip_len:.3f}', '-i', str(src)]
    chain = []
    z = float(zoom) if not isinstance(zoom, bool) else (1.07 if zoom else 1.0)
    yb = spec.get('ybias', 0.5)  # 0 = alinha o corte ao topo (mantém o rosto), 0.5 = centro
    chain.append(f'[0:v]scale=trunc({W}*{z}/2)*2:trunc({H}*{z}/2)*2,crop={W}:{H}:(iw-{W})/2:(ih-{H})*{yb},fps={FPS},setsar=1[v0]')
    cur, nin = 'v0', 1
    n = 0

    def win(i):
        t0 = (ini - ss) + i['t0'] * speech
        t1 = (ini - ss) + i['t1'] * speech
        return t0, t1

    for ins in spec['inserts']:
        t0, t1 = win(ins)
        en = f"enable='between(t,{t0:.2f},{t1:.2f})'"
        kind = ins['kind']
        if kind in ('img', 'ba', 'grid4', 'vid'):
            n += 1
            nxt = f'd{n}'
            chain.append(f'[{cur}]drawbox=0:0:iw:ih:color=black@0.78:t=fill:{en}[{nxt}]')
            cur = nxt
        if kind == 'img':
            path = (REPO / ins['src']) if 'src' in ins else (IMG / ins['img'])
            inputs += ['-loop', '1', '-framerate', str(FPS), '-t', f'{clip_len:.3f}', '-i', str(path)]
            w = int(W * ins.get('scale', 0.9)) // 2 * 2
            n += 1
            chain.append(f'[{nin}:v]scale={w}:-2,format=rgba[i{n}]')
            chain.append(f'[{cur}][i{n}]overlay=(W-w)/2:(H-h)/2-110:{en}[o{n}]')
            cur = f'o{n}'
            nin += 1
        elif kind == 'vid':
            path = (REPO / ins['src'])
            inputs += ['-stream_loop', '-1', '-t', f'{clip_len:.3f}', '-i', str(path)]
            w = int(W * ins.get('scale', 0.9)) // 2 * 2
            n += 1
            chain.append(f'[{nin}:v]scale={w}:-2,fps={FPS},format=rgba[i{n}]')
            chain.append(f'[{cur}][i{n}]overlay=(W-w)/2:(H-h)/2-110:{en}[o{n}]')
            cur = f'o{n}'
            nin += 1
        elif kind == 'ba':
            path = IMG / ins['img']
            mid = (t0 + t1) / 2
            for half, (a, b) in enumerate([(t0, mid), (mid, t1)]):
                inputs += ['-loop', '1', '-framerate', str(FPS), '-t', f'{clip_len:.3f}', '-i', str(path)]
                n += 1
                x = 'iw/2' if half else '0'
                chain.append(f'[{nin}:v]crop=iw/2:ih:{x}:0,scale=640:-2,format=rgba[i{n}]')
                chain.append(f"[{cur}][i{n}]overlay=(W-w)/2:150:enable='between(t,{a:.2f},{b:.2f})'[o{n}]")
                cur = f'o{n}'
                nin += 1
        elif kind == 'grid4':
            names = ['caido', 'achatado', 'quadrado', 'semvolume']
            for q, nm in enumerate(names):
                inputs += ['-loop', '1', '-framerate', str(FPS), '-t', f'{clip_len:.3f}', '-i',
                           str(IMG / f'quiz/formato-{nm}.webp')]
                n += 1
                chain.append(f'[{nin}:v]scale=336:336,format=rgba[i{n}]')
                x = 20 + (q % 2) * 344
                y = 175 + (q // 2) * 344
                chain.append(f"[{cur}][i{n}]overlay={x}:{y}:{en}[o{n}]")
                cur = f'o{n}'
                nin += 1
        # texto do insert
        title = ins.get('title')
        if title and kind != 'chip':
            n += 1
            ty = 45 if kind in ('ba', 'grid4', 'img', 'vid') else 300
            chain.append(
                f"[{cur}]drawtext=fontfile={FONT_FILE}:text='{esc(title)}':fontsize=44:fontcolor=white:"
                f"borderw=4:bordercolor=black:x=(w-text_w)/2:y={ty}:line_spacing=8:{en}[t{n}]")
            cur = f't{n}'
        if kind == 'chip':
            n += 1
            chain.append(
                f"[{cur}]drawtext=fontfile={FONT_FILE}:text='{esc(title)}':fontsize={ins.get('fs', 40)}:fontcolor=white:"
                f"box=1:boxcolor=0xD6336C@0.95:boxborderw=18:x=(w-text_w)/2:y=110[t{n}]")
            cur = f't{n}'
        if kind == 'title':
            pass  # o título é desenhado acima
    chain.append(f"[{cur}]subtitles={ass.name}:fontsdir={FONT_DIR}[vout]")
    chain.append('[0:a]aresample=48000,afade=t=in:st=0:d=0.02,afade=t=out:st=%.3f:d=0.04[aout]'
                 % max(0, clip_len - 0.04))
    cmd = ['ffmpeg', '-hide_banner', '-y'] + inputs + [
        '-filter_complex', ';'.join(chain), '-map', '[vout]', '-map', '[aout]',
        '-t', f'{clip_len:.3f}', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
        '-pix_fmt', 'yuv420p', '-r', str(FPS), '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', str(out)]
    run(cmd, cwd=work)
    print(f'{key}: parte {spec["part"]:02d} {dur:.2f}s -> {clip_len:.2f}s (fala {ini:.2f}-{fim:.2f}s, {len(inner)} pausas)')
    return clip_len


def render_sequence(seq, clips_map, clips_dir, out_path, noise_db):
    """Edita cada clipe de `seq`, junta e normaliza o áudio. Devolve o fim (s) de cada trecho."""
    work = Path(tempfile.mkdtemp(prefix='vsl-edit-'))
    parts, total, ends = [], 0.0, {}
    for i, k in enumerate(seq):
        out = work / f'{k}.mp4'
        total += edit_clip(k, clips_map[k], clips_dir, work, noise_db, zoom=clips_map[k].get('zoom', (i % 2 == 1)), out=out)
        ends[k] = round(total, 2)
        parts.append(out)
    lst = work / 'list.txt'
    lst.write_text(''.join(f"file '{p}'\n" for p in parts))
    joined = work / 'joined.mp4'
    run(['ffmpeg', '-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(joined)])
    run(['ffmpeg', '-hide_banner', '-y', '-i', str(joined), '-c:v', 'copy', '-af',
         'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', out_path])
    shutil.rmtree(work, ignore_errors=True)
    print(f'OK: {out_path} ({total:.1f}s)  fim de cada trecho: {ends}')
    return ends


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--clips', required=True, help='pasta com cena-01-parte-NN.mp4')
    ap.add_argument('--lead', default='A', choices=['A', 'B', 'C'])
    ap.add_argument('--out', required=True)
    ap.add_argument('--noise', type=float, default=-30, help='nível (dB RMS) acima do qual conta como fala (padrão -30)')
    a = ap.parse_args()
    render_sequence([a.lead] + BODY, CLIPS, Path(a.clips), a.out, a.noise)


if __name__ == '__main__':
    main()
