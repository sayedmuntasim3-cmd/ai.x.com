# qclone.py <model 1.7B|0.6B> <threads> <seed> <anchor ids...>: the passage, 4 paragraphs in one batch, cloned from the designed anchor
import sys,time,re,os,torch,numpy as np,soundfile as sf
from qwen_tts import Qwen3TTSModel
size,th,seed=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); torch.set_num_threads(th)
B='/tmp/vb/bench/'
T="For nearly forty years, the dam held back the river, and almost nobody gave it a second thought. Then, one morning in June, a worker noticed something strange: a thin line of muddy water, where no water should have been. By noon, it was gone."
P=open(B+'passage.txt').read().split('\n\n')
m=Qwen3TTSModel.from_pretrained(f'Qwen/Qwen3-TTS-12Hz-{size}-Base',device_map='cpu',dtype=torch.bfloat16,attn_implementation='sdpa')
for k in sys.argv[4:]:
    p=m.create_voice_clone_prompt(ref_audio=f'{B}anchors/anchor_{k}.wav',ref_text=T)
    torch.manual_seed(seed); t=time.time(); w,sr=m.generate_voice_clone(text=P,language=['English']*len(P),voice_clone_prompt=p*len(P)); el=time.time()-t
    out=[]
    for i,x in enumerate(w):
        z=np.flatnonzero(np.abs(x)>10**(-45/20)); x=x[max(0,z[0]-int(.04*sr)):z[-1]+int(.08*sr)]; out+=[x]+([np.zeros(int(.6*sr),np.float32)] if i<len(w)-1 else [])
    y=np.concatenate(out); n=f'q{size[:3]}_{k}_s{seed}'; sf.write(B+'raw_'+n+'.wav',y,sr)
    os.system(f'ffmpeg -nostdin -loglevel error -y -i {B}raw_{n}.wav -af loudnorm=I=-16:TP=-1.5:LRA=11 -ac 1 -ar 44100 {B}{n}.wav')
    d=sum(len(x) for x in w)/sr; print(n,round(d,1),'s audio',round(el),'s wall RTF',round(el/d,2),flush=True)
