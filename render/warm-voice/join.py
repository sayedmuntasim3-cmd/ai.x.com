"""python join.py <script.txt> <takes folder> <out.wav>
The takes in order: silence trimmed, fast lines slowed a little (pitch kept), pauses lengthened with their own room tone,
each paragraph set to one loudness."""
import sys,subprocess,numpy as np,soundfile as sf,pyloudnorm as pl
from concurrent.futures import ThreadPoolExecutor
from common import paragraphs
SR=24000; paras=paragraphs(sys.argv[1]); TAKES=sys.argv[2]
H=240
def runs(y):
    e=np.array([np.sqrt(np.mean(y[i:i+H]**2)) for i in range(0,len(y)-H+1,H)]); q=e<np.percentile(e,95)*10**(-34/20); r=[];i=0
    while i<len(q):
        j=i
        while j<len(q) and q[j]==q[i]: j+=1
        r.append((bool(q[i]),i*H,j*H)); i=j
    return r
def one(n):
    y,_=sf.read(f"{TAKES}/P{n:03d}.wav"); w=len(paras[n-1].split())
    r=runs(y); a=r[0][2] if r[0][0] else 0; b=r[-1][1] if r[-1][0] else len(y); y=y[max(0,a-int(.05*SR)):b+int(.12*SR)]
    wpm=w/(len(y)/SR)*60
    if wpm>176 and w>=8: # a little slower, pitch kept
        k=max(.92,170/wpm); p=subprocess.run(["ffmpeg","-v","error","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-af",f"rubberband=tempo={k}:formant=preserved","-f","f32le","-"],input=y.astype(np.float32).tobytes(),capture_output=True)
        if p.returncode: p=subprocess.run(["ffmpeg","-v","error","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-af",f"atempo={k}","-f","f32le","-"],input=y.astype(np.float32).tobytes(),capture_output=True,check=True)
        y=np.frombuffer(p.stdout,np.float32).astype(float)
    # sentence pauses (over 0.25 s) breathe a little longer: room tone repeated from the pause itself, never digital silence
    out=[];last=0
    for q,s,e in runs(y):
        d=(e-s)/SR
        if q and s>0 and e<len(y)-H and d>.25:
            add=int(min(.28,max(0,.95-d))*SR); mid=(s+e)//2; tone=y[s+int(.06*SR):e-int(.06*SR)]
            if add>0 and len(tone)>1200:
                t=np.tile(np.concatenate([tone,tone[::-1]]),add//(2*len(tone))+1)[:add]; f=240; t=t.copy(); 
                out+= [y[last:mid],t]; last=mid
    out.append(y[last:]); y=np.concatenate(out); f=int(.02*SR); y[:f]*=np.linspace(0,1,f); y[-f:]*=np.linspace(1,0,f)
    m=pl.Meter(SR,block_size=.4); l=m.integrated_loudness(y) if len(y)>.5*SR else -23
    return y*10**((-20-l)/20 if np.isfinite(l) else 0),wpm
with ThreadPoolExecutor(4) as ex: P=list(ex.map(one,range(1,len(paras)+1)))
full=[]
for i,(y,_) in enumerate(P):
    full.append(y)
    if i<len(P)-1: full.append(np.zeros(int((.85 if paras[i].endswith("?") or len(paras[i].split())<12 else .65)*SR)))
y=np.concatenate(full); sf.write(sys.argv[3],y.astype(np.float32),SR,subtype="FLOAT"); print("min",round(len(y)/SR/60,2),"wpm",round(sum(len(p.split()) for p in paras)/(len(y)/SR/60)),"peak",abs(y).max())
