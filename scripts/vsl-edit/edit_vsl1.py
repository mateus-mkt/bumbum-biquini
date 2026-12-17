#!/usr/bin/env python3
"""Edita a Mini VSL 1 v5 (o mecanismo) a partir dos clipes aprovados da Bia.

Entrada: pasta com cena-01-parte-NN.mp4 (os clipes do gerador, 720x1280).
Saída: um mp4 vertical (720x1280, 30 fps) com
  - corte do começo/fim ociosos de cada clipe (detecção de fala; a cauda depois da última palavra sai inteira:
    o gerador põe ruído ou movimento aleatório ali),
  - punch-in alternado (1.00x / 1.07x) para dar ritmo nos cortes secos,
  - legenda queimada em blocos curtos (tempo ajustado às pausas da fala),
  - inserts: antes e depois reais (provas p1–p6), 4 formatos de bumbum, mockup do app,
  - chips de texto (ex.: VAGAS ACABANDO).

Uso:
  python3 scripts/vsl-edit/edit_vsl1.py --clips DIR --lead A --out OUT.mp4
  (--lead A|B|C escolhe a abertura; o corpo T1..T11 é o mesmo)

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
TAIL = 0.15  # s depois da última palavra (antes era 0,28; ver PENDENCIAS/feedback de edição)

# part = número da parte no gerador (cena-01-parte-NN). sentences = frases da fala, em ordem.
# inserts: t0/t1 = fração da fala (0..1). kind: 'ba' (antes -> depois), 'img' (imagem única), 'vid', 'title', 'chip'.
# v5 (docs/vsl/vsl1.md): projeto "Efeito Biquíni · VSL 1 v5 (mecanismo)", partes 1-3 = leads A/B/C, 4-14 = T1..T11.
CLIPS = {
    'A': dict(part=1, sentences=[
        'Por que tem mulher que nunca pisou na academia e tem mais bumbum que você, que agacha três vezes por semana?'],
        inserts=[]),
    'B': dict(part=2, sentences=[
        'Quem te mandou agachar nunca te contou que o seu bumbum tá dormindo.',
        'Por isso só a coxa cresce.',
        'Fica comigo.'], inserts=[]),
    'C': dict(part=3, sentences=[
        'Faz comigo agora: aperta só o bumbum, sem mexer a coxa.',
        'A coxa apertou junto?',
        'Fica até o fim que eu explico.'], inserts=[
        dict(kind='chip', t0=0.0, t1=0.62, title='FAZ AGORA: APERTA SÓ O BUMBUM', fs=34)]),
    'T1': dict(part=4, sentences=[
        'Não é genética, nem preguiça.',
        'Sentada o dia todo, o bumbum fica parado, e o cérebro para de chamar ele.'], inserts=[
        dict(kind='grid4', t0=0.04, t1=0.44, title='NÃO É GENÉTICA.\\NELE DESLIGOU.')]),
    'T2': dict(part=5, sentences=[
        'Aí, quando você agacha, quem atende é a coxa.',
        'O bumbum dorme no expediente, e a coxa faz o serviço dele.'], inserts=[
        dict(kind='title', t0=0.45, t1=1.0, title='A COXA FAZ\\NO SERVIÇO DELE')]),
    'T3': dict(part=6, sentences=[
        'Por isso, quanto mais você treinou, mais a coxa cresceu e mais ela roubou.',
        'Não foi falta de esforço.',
        'Foi o contrário.'], inserts=[
        dict(kind='title', t0=0.0, t1=0.62, title='QUANTO MAIS TREINOU,\\NMAIS A COXA ROUBOU')]),
    'T4': dict(part=7, sentences=[
        'Treinar mais pesado não resolve.',
        'É lâmpada com fio solto: trocar por uma mais forte não acende.',
        'Tem que religar o fio.'], inserts=[
        dict(kind='title', t0=0.72, t1=1.0, title='TEM QUE RELIGAR O FIO')]),
    'T5': dict(part=8, sentences=[
        'Em pé, a coxa sempre ganha.',
        'Deitada, de joelho dobrado, ela fica de fora, e o comando vai direto pro bumbum.'], inserts=[
        dict(kind='title', t0=0.3, t1=1.0, title='DEITADA, A COXA\\NFICA DE FORA')]),
    'T6': dict(part=9, sentences=[
        'Olha: deitada, joelhos dobrados, aperta o bumbum três segundos e solta.',
        'Coxa e barriga soltas.',
        'Sentiu? É ele acordando.'], inserts=[
        dict(kind='vid', src='site/assets/video/ritual/costas.mp4', t0=0.04, t1=0.7, scale=0.9, title='APERTA 3 SEGUNDOS E SOLTA')]),
    'T7': dict(part=10, sentences=[
        'Por isso é antes de levantar.',
        'O primeiro comando do dia é o caminho que o corpo repete até a noite.'], inserts=[
        dict(kind='img', src='scripts/vsl-edit/assets/mockup-app-v3.png', t0=0.04, t1=0.5, scale=0.88, title='ANTES DE LEVANTAR')]),
    'T8': dict(part=11, sentences=[
        'Ligado de manhã, ele trabalha em cada degrau, cada vez que você levanta da cadeira.',
        'Os sete minutos são o despertador.'], inserts=[
        dict(kind='img', img='quiz/escada.webp', t0=0.04, t1=0.6, scale=0.92, title='ELE TRABALHA O DIA TODO')]),
    'T9': dict(part=12, sentences=[
        'Quem treina é o seu dia.',
        'E todo dia o caminho abre mais, como trilha no mato que vira estrada.'], inserts=[
        dict(kind='title', t0=0.0, t1=0.45, title='QUEM TREINA\\NÉ O SEU DIA')]),
    'T10': dict(part=13, sentences=[
        'O sinal vem no dia três: você sente o bumbum trabalhar na escada.',
        'É o fio religado.',
        'Esse é o plano.'], inserts=[
        dict(kind='ba', img='provas/p1.webp', t0=0.36, t1=0.66, title='MESMA MULHER.\\NBUMBUM ACORDADO.'),
        dict(kind='ba', img='provas/p2.webp', t0=0.68, t1=0.96, title='MESMA MULHER.\\NBUMBUM ACORDADO.')]),
    'T11': dict(part=14, sentences=[
        'As vagas dessa turma estão acabando.',
        'Toca em continuar meu teste, e o seu ritual sai no seu nome.'], inserts=[
        dict(kind='chip', t0=0.0, t1=1.0, title='VAGAS ACABANDO')]),
}
BODY = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11']


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit('ERRO: ' + ' '.join(map(str, cmd[:6])) + '\n' + r.stderr[-1500:])
    return r


def duration(path):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)])
    return float(r.stdout.strip())


def detect(path, loud_db, max_speech=None):
    """Retorna (dur, fala_ini, fala_fim, pausas[(ini, fim)]), por energia RMS em janelas de 20 ms.

    Fala = trechos acima de `loud_db` (padrão -30 dB; a fala dos clipes fica entre -12 e -25 dB e o ruído
    de sala abaixo de -34). Trechos curtos e baixos (cliques, respiração) são ignorados, e a cabeça e a cauda são aparadas
    quando têm som solto antes da primeira ou depois da última palavra.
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
            runs.append((i * 0.02, j * 0.02))
            i = j
        else:
            i += 1
    if not runs:
        return dur, 0.0, dur, []
    # Trecho curto (< 0,25 s) só conta como fala se for alto (palavra curta como "Faz", "Seu");
    # baixo e curto é clique ou respiração.
    db_all = 20 * np.log10(rms)
    pk = lambda r: db_all[int(round(r[0] / 0.02)):max(int(round(r[0] / 0.02)) + 1, int(round(r[1] / 0.02)))].max()
    top0 = max(pk(r) for r in runs)
    runs = [r for r in runs if r[1] - r[0] >= 0.25 or pk(r) >= top0 - 8]
    if not runs:
        return dur, 0.0, dur, []
    # Cauda: depois da última palavra o gerador às vezes solta um ruído/som solto ou a Bia mexe a boca.
    # Um trecho curto (< 0,7 s) separado da fala por silêncio >= 0,35 s no fim do clipe não é fala: descarta.
    # Com `max_speech` (duração esperada pela contagem de palavras), também descarta o que começa muito depois.
    # Também descarta trecho curto no fim bem mais baixo que a fala (pico 14 dB abaixo do pico da fala): é o som solto.
    db = 20 * np.log10(rms)
    peak = lambda r: db[int(r[0] / 0.02):max(int(r[0] / 0.02) + 1, int(r[1] / 0.02))].max()
    top = max(peak(r) for r in runs)
    while len(runs) > 1:
        a, b = runs[-1]
        gap = a - runs[-2][1]
        late = max_speech is not None and a > runs[0][0] + max_speech * 1.2
        faint = b - a < 0.6 and peak(runs[-1]) < top - 14
        edge = b >= dur - 0.06 and b - a < 0.3  # estalo nos últimos quadros do clipe
        if (b - a < 0.7 and gap >= 0.35) or late or faint or edge:
            print(f'   cauda descartada: {a:.2f}-{b:.2f}s (silêncio antes {gap:.2f}s, pico {peak(runs[-1]):.0f} dB)')
            runs.pop()
        else:
            break
    # Cabeça: antes da primeira palavra o gerador às vezes solta um estalo, respiro alto ou som solto.
    # Descarta o primeiro trecho se for curto e bem mais baixo que a fala, se for um estalo nos
    # primeiros quadros, ou se for curto, isolado por silêncio longo e não for uma palavra alta.
    while len(runs) > 1:
        a, b = runs[0]
        gap = runs[1][0] - b
        faint = b - a < 0.6 and peak(runs[0]) < top - 14
        edge = a <= 0.06 and b - a < 0.3 and gap >= 0.25 and peak(runs[0]) < top - 6  # estalo nos primeiros quadros (palavra curta e alta como "Olha" fica)
        isolated = b - a < 0.5 and gap >= 0.6 and peak(runs[0]) < top - 6
        if faint or edge or isolated:
            print(f'   cabeça descartada: {a:.2f}-{b:.2f}s (silêncio depois {gap:.2f}s, pico {peak(runs[0]):.0f} dB)')
            runs.pop(0)
        else:
            break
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
    words = sum(len(x.split()) for x in spec['sentences'])
    dur, ini, fim, inner = detect(src, noise_db, max_speech=words / 2.6 / speed)
    ss = max(0.0, ini - 0.12)
    # Corta logo depois da última palavra (TAIL): no resto do clipe o gerador costuma pôr ruído ou movimento aleatório.
    to = min(dur, fim + spec.get('tail', TAIL))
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
            ty = 45 if kind in ('ba', 'grid4', 'img', 'vid') else 120  # 'title' no alto, longe do rosto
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
    chain.append('[0:a]aresample=48000,afade=t=in:st=0:d=0.02,afade=t=out:st=%.3f:d=0.08[aout]'
                 % max(0, clip_len - 0.08))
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
