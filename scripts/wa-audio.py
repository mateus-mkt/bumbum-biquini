#!/usr/bin/env python3
"""Áudios das respostas automáticas do WhatsApp (nota de voz ogg/opus) via OpenRouter + conferência por transcrição.
Uso:  OR=<chave OpenRouter> python3 scripts/wa-audio.py scripts/wa-audio-textos.json [chave ...]
Entrada: JSON { "<chave eb.config sem 'wa_audio_'>": { "voz": "coral", "texto": "..." } }
Saída: site/assets/audio/wa/<chave>.ogg (opus mono 16 kHz, p/ enviar com voice:true). A chave da OpenRouter NUNCA vai pro repositório."""
import os, sys, json, base64, re, time, unicodedata, subprocess, urllib.request, urllib.error

KEY = os.environ['OR']
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site/assets/audio/wa')
STYLE = {
  'bia': ("Você é a Bia, instrutora de pilates simpática, firme e acolhedora, mandando uma nota de voz no WhatsApp para uma aluna. "
          "Português do Brasil, sotaque brasileiro natural, voz feminina próxima, tom de conversa de quem fala com uma amiga, "
          "ritmo natural (nem lento nem arrastado), sem tom de locutora de anúncio. Leia EXATAMENTE o texto, sem acrescentar nem cortar palavras."),
  'ritual': ("Você é uma instrutora de pilates simpática, firme e acolhedora, falando com uma aluna deitada na cama de manhã. "
             "Português do Brasil, sotaque brasileiro natural, voz feminina próxima e animada, ritmo natural de conversa "
             "(nem lento nem arrastado), com energia suave. Leia EXATAMENTE o texto, sem acrescentar nem cortar palavras."),
}

def post(body):
    for tent in range(6):
        req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', data=json.dumps(body).encode(),
                                     headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'})
        try:
            return urllib.request.urlopen(req, timeout=180)
        except urllib.error.HTTPError as e:
            if e.code not in (402, 429, 500, 502, 503) or tent == 5: raise
            time.sleep(4 * (tent + 1))

def tts(text, voz, estilo):
    body = {'model': 'openai/gpt-audio', 'modalities': ['text', 'audio'], 'audio': {'voice': voz, 'format': 'pcm16'}, 'stream': True, 'max_tokens': 1500,
            'messages': [{'role': 'system', 'content': STYLE[estilo]}, {'role': 'user', 'content': 'Repita exatamente, sem comentar: ' + text}]}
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

def to_ogg(pcm, path):
    raw = path + '.pcm'; open(raw, 'wb').write(pcm)
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', raw,
                    '-af', trim + ',loudnorm=I=-18:TP=-2:LRA=7', '-ar', '16000', '-ac', '1', '-c:a', 'libopus', '-b:a', '24k', '-application', 'voip', path], check=True)
    os.remove(raw)

def norm(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\bpra\b', 'para', s); s = re.sub(r'[^a-z ]', ' ', s)
    return ' '.join(s.split())

def stt(path):
    b = base64.b64encode(open(path, 'rb').read()).decode()
    mp3 = path + '.tmp.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-ar', '24000', mp3], check=True)
    b = base64.b64encode(open(mp3, 'rb').read()).decode(); os.remove(mp3)
    body = {'model': 'google/gemini-3.1-flash-lite', 'stream': False, 'max_tokens': 400, 'temperature': 0, 'messages': [{'role': 'user', 'content': [
        {'type': 'text', 'text': 'Transcreva literalmente este áudio em português. Números por extenso como foram falados. Responda SÓ com a transcrição, sem comentários.'},
        {'type': 'input_audio', 'input_audio': {'data': b, 'format': 'mp3'}}]}]}
    return json.load(post(body))['choices'][0]['message']['content']

def dur(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).strip())

os.makedirs(OUT, exist_ok=True)
itens = json.load(open(sys.argv[1]))
so = sys.argv[2:]
for chave, it in itens.items():
    if so and chave not in so: continue
    path = os.path.join(OUT, chave + '.ogg')
    ok = False
    for tent in range(3):
        try:
            to_ogg(tts(it['texto'], it['voz'], it.get('estilo', 'bia')), path)
            got = stt(path)
        except Exception as e:
            print('  erro', chave, e); continue
        if norm(got) == norm(it.get('falado', it['texto'])): ok = True; break
        print(f'  tentativa {tent+1} [{chave}]: ouvido «{got}»')
    print(('OK   ' if ok else 'FALHA'), f'{dur(path):5.1f}s', chave, it['voz'], os.path.getsize(path), 'bytes')
