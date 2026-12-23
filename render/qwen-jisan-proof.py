"""Real recognizer and basic signal check; not a human naturalness rating."""
import os, re, subprocess, sys, json
import numpy as np
from faster_whisper import WhisperModel

expected = open(sys.argv[1], encoding='utf-8').read()
file = sys.argv[2]
audio = np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',file,'-ar','16000','-ac','1','-f','f32le','-']), dtype=np.float32)
model = WhisperModel(os.environ.get('QWEN_ASR_MODEL', 'base.en'), device='cpu', compute_type='int8', cpu_threads=4)
segments,_=model.transcribe(audio, language='en', beam_size=5)
actual=' '.join(s.text.strip() for s in segments)
def words(s):
    s=s.lower().replace('there is',"there's").replace('it is',"it's").replace('here is',"here's").replace('do not',"don't")
    return re.findall(r"[a-z]+(?:'[a-z]+)?|\d+",s)
a,b=words(expected),words(actual)
prev=list(range(len(b)+1))
for i,x in enumerate(a,1):
    now=[i]
    for j,y in enumerate(b,1): now.append(min(now[-1]+1,prev[j]+1,prev[j-1]+(x!=y)))
    prev=now
wer=prev[-1]/max(1,len(a)); duration=len(audio)/16000
# PCM sample peak is distinct from the final MP3 true peak; check clipping and finite samples.
peak=float(np.max(np.abs(audio))); pace=len(a)*60/duration
print(json.dumps(dict(text=actual,wer=wer,seconds=duration,wpm=pace,peak=peak)))
if not (wer<=.05 and 100<=pace<=180 and np.isfinite(audio).all() and .01<peak<1):
    raise SystemExit('Voice proof failed: intelligibility, pacing or signal gate')
