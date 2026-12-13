#!/usr/bin/env python3
"""Gera os áudios do ritual (voz natural pré-gravada) via OpenRouter (modelo de áudio) e confere cada um por transcrição.
Uso:  OR=<chave OpenRouter> node scripts/ritual-frases.mjs > frases.json && python3 scripts/ritual-audio.py frases.json [voz]
Saída: site/assets/audio/ritual/*.mp3 + site/assets/js/ritual-audio-map.js (texto -> arquivo). A chave NUNCA vai pro repositório."""
import os, sys, json, base64, re, time, unicodedata, subprocess, urllib.request, urllib.error, hashlib

KEY = os.environ['OR']
VOICE = sys.argv[2] if len(sys.argv) > 2 else 'nova'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site/assets/audio/ritual')
STYLE = ("Você é uma instrutora de pilates simpática, firme e acolhedora, falando com uma aluna deitada na cama de manhã. "
         "Português do Brasil, sotaque brasileiro natural, voz feminina próxima e animada, ritmo natural de conversa "
         "(nem lento nem arrastado), com energia suave. Leia EXATAMENTE o texto, sem acrescentar nem cortar palavras.")

def post(body):
    # a OpenRouter devolve 402/429 de forma intermitente quando o saldo está baixo: espera e tenta de novo
    for tent in range(6):
        req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', data=json.dumps(body).encode(),
                                     headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
        try:
            return urllib.request.urlopen(req, timeout=180)
        except urllib.error.HTTPError as e:
            if e.code not in (402, 429, 500, 502, 503) or tent == 5: raise
            time.sleep(4 * (tent + 1))

def tts(text):
    body = {'model': 'openai/gpt-audio', 'modalities': ['text', 'audio'], 'audio': {'voice': VOICE, 'format': 'pcm16'}, 'stream': True, 'max_tokens': 900,
            'messages': [{'role': 'system', 'content': STYLE}, {'role': 'user', 'content': 'Repita exatamente, sem comentar: ' + text}]}
    pcm = b''
    for line in post(body):
        line = line.decode().strip()
        if not line.startswith('data:') or line.endswith('[DONE]'): continue
        try: j = json.loads(line[5:])
        except Exception: continue
        for c in j.get('choices', []):
            a = (c.get('delta') or {}).get('audio') or {}
            if a.get('data'): pcm += base64.b64decode(a['data'])
    return pcm

def to_mp3(pcm, path):
    raw = path + '.pcm'; open(raw, 'wb').write(pcm)
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', raw,
                    '-af', trim + ',loudnorm=I=-18:TP=-2:LRA=7,afade=t=in:d=0.02,areverse,afade=t=in:d=0.05,areverse',
                    '-ar', '44100', '-b:a', '64k', path], check=True)
    os.remove(raw)

def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\bpra\b', 'para', s); s = re.sub(r'[^a-z ]', ' ', s)
    return ' '.join(s.split())

def stt(path):
    b = base64.b64encode(open(path, 'rb').read()).decode()
    body = {'model': 'google/gemini-3.1-flash-lite', 'stream': False, 'max_tokens': 300, 'temperature': 0, 'messages': [{'role': 'user', 'content': [
        {'type': 'text', 'text': 'Transcreva literalmente este áudio em português. Responda SÓ com a transcrição, sem comentários.'},
        {'type': 'input_audio', 'input_audio': {'data': b, 'format': 'mp3'}}]}]}
    return json.load(post(body))['choices'][0]['message']['content']

def dur(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).strip())

os.makedirs(OUT, exist_ok=True)
frases = json.load(open(sys.argv[1]))
OKF = os.environ.get('RITUAL_OK', '/tmp/ritual-ok.json')
verificados = json.load(open(OKF)) if os.path.exists(OKF) else {}
mapa, problemas = {}, []
for t in frases:
    slug = re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', norm(t).replace(' ', '-')))[:36].strip('-') + '-' + hashlib.sha1(t.encode()).hexdigest()[:6]
    path = os.path.join(OUT, slug + '.mp3')
    ok = False
    if verificados.get(t) == slug and os.path.exists(path):
        print('JÁ OK', slug); mapa[t] = {'f': slug + '.mp3', 'd': round(dur(path), 2)}; continue
    for tent in range(3):
        try:
            to_mp3(tts(t), path)
            got = stt(path)
        except Exception as e:
            print('  erro', t, e); continue
        if norm(got) == norm(t): ok = True; break
        print(f'  tentativa {tent+1}: esperado «{t}» / ouvido «{got}»')
    d = dur(path) if os.path.exists(path) else 0
    print(('OK  ' if ok else 'FALHA'), f'{d:4.1f}s', slug, '|', t)
    if ok: verificados[t] = slug; json.dump(verificados, open(OKF, 'w'))
    if not ok: problemas.append(t)
    mapa[t] = {'f': slug + '.mp3', 'd': round(d, 2)}
js = '/* GERADO por scripts/ritual-audio.py (voz ' + VOICE + '). Não editar à mão. texto -> {f: arquivo, d: segundos} */\nexport const AUDIO = ' + json.dumps(mapa, ensure_ascii=False, indent=1) + ';\n'
open(os.path.join(ROOT, 'site/assets/js/ritual-audio-map.js'), 'w').write(js)
print('\nfrases:', len(frases), 'problemas:', len(problemas))
for p in problemas: print('  -', p)
