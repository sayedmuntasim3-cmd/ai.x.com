# vclone.py <steps> <anchor ids...>: VoxCPM2 reading the passage from its designed anchor
import sys,time,os,torch,numpy as np,soundfile as sf
torch.set_num_threads(4)
from voxcpm import VoxCPM
steps=int(sys.argv[1]); B='/tmp/vb/bench/'; P=open(B+'passage.txt').read().split('\n\n')
m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,optimize=False,device='cpu'); sr=m.tts_model.sample_rate
for k in sys.argv[2:]:
    out=[]; t=time.time(); d=0
    for i,p in enumerate(P):
        torch.manual_seed(11); x=np.asarray(m.generate(text=p,reference_wav_path=f'{B}anchors/anchor_{k}.wav',cfg_value=2.0,inference_timesteps=steps),np.float32); d+=len(x)/sr
        z=np.flatnonzero(np.abs(x)>10**(-45/20)); x=x[max(0,z[0]-int(.04*sr)):z[-1]+int(.08*sr)]; out+=[x]+([np.zeros(int(.6*sr),np.float32)] if i<len(P)-1 else [])
    n=f'v{steps}_{k}'; sf.write(B+'raw_'+n+'.wav',np.concatenate(out),sr)
    os.system(f'ffmpeg -nostdin -loglevel error -y -i {B}raw_{n}.wav -af loudnorm=I=-16:TP=-1.5:LRA=11 -ac 1 -ar 44100 {B}{n}.wav')
    print(n,round(d,1),'s audio RTF',round((time.time()-t)/d,2),flush=True)
