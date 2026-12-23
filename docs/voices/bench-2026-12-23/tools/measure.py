# measure.py <out.jsonl> <passage.txt|-> files... : one JSON row a file. '-' = no script (human reference): no WER, pace from heard words
import sys,json,math,re,subprocess,importlib.util,time,warnings; warnings.filterwarnings('ignore')
import numpy as np, librosa, torch
torch.set_num_threads(2)
sp=importlib.util.spec_from_file_location('hear','/home/user/ai.x.com/render/narrator-hear.py'); hear=importlib.util.module_from_spec(sp); sp.loader.exec_module(hear)
from faster_whisper import WhisperModel
from speechmos import dnsmos
import utmosv2
out,script,files=sys.argv[1],sys.argv[2],sys.argv[3:]
W=WhisperModel('small.en',device='cpu',compute_type='int8',cpu_threads=2); U=utmosv2.create_model(pretrained=True,device='cpu')
torch.manual_seed(0); np.random.seed(0)
for f in files:
    # the same condition for every voice: mono, 16 kHz, -16 LUFS
    y=np.frombuffer(subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-i',f,'-af','loudnorm=I=-16:TP=-1.5','-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32).copy(); sr=16000
    segs=list(W.transcribe(y,language='en',beam_size=5,word_timestamps=True)[0]); ws=[w for s in segs for w in s.words]
    r=dict(id=f.split('/')[-1][:-4],seconds=round(len(y)/sr,1)); heard=hear.words(' '.join(s.text for s in segs)); r['heard']=len(heard)
    if script!='-':
        wr=hear.words(open(script).read()); r['wer']=round(hear.edit_distance(heard,wr)/len(wr),4); r['wpm']=round(len(open(script).read().split())/(len(y)/sr)*60,1)
    else: r['wpm']=round(len(ws)/(len(y)/sr)*60,1)
    f0,v,_=librosa.pyin(y,fmin=65,fmax=400,sr=sr,frame_length=1024); g=f0[v&~np.isnan(f0)]; p=np.percentile(g,[10,50,90]); r['pitch_st']=round(12*math.log2(p[2]/p[0]),2); r['hz']=round(float(p[1]))
    gaps=[b.start-a.end for a,b in zip(ws,ws[1:])]; big=[x for x in gaps if x>=.25]; r['pauses_min']=round(len(big)/(len(y)/sr)*60,1); r['pause_med']=round(float(np.median(big)),2) if big else 0; r['pause_max']=round(max(gaps),2)
    # loudness movement between words (emphasis): spread of 100 ms speech frames in dB
    h=1600; db=20*np.log10(np.sqrt((y[:len(y)//h*h].reshape(-1,h)**2).mean(1))+1e-7); s=db[db>db.max()-30]; r['emph_db']=round(float(np.percentile(s,90)-np.percentile(s,20)),1)
    # MOS on 5 fixed 10 s windows across the clip, averaged
    n=10*sr; st=np.linspace(0,len(y)-n,5).astype(int); r['p808']=round(float(np.mean([dnsmos.run(np.clip(y[a:a+n],-1,1),sr)['p808_mos'] for a in st])),2)
    t=time.time(); xs=[float(np.ravel(U.predict(data=y[a:a+n],sr=sr,num_repetitions=1,verbose=False,num_workers=0,device='cpu'))[0]) for a in st]; r['utmosv2']=round(float(np.mean(xs)),3); r['utmos_sd']=round(float(np.std(xs)),3)
    print(json.dumps(r),flush=True); open(out,'a').write(json.dumps(r)+'\n'); print('mos s',round(time.time()-t),file=sys.stderr)
