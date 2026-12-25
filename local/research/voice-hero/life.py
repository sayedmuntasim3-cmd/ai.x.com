"""How alive a reading is, from the sound alone: loudness from phrase to phrase, pause lengths' variety, pitch level from phrase to phrase, voice texture."""
import sys,subprocess,numpy as np,librosa,json
for f in sys.argv[1:]:
    y=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-t","75","-af","volume=0dB","-ac","1","-ar","16000","-f","f32le","-"],capture_output=True).stdout,np.float32)
    h=160; r=20*np.log10(np.sqrt((y[:len(y)//h*h].reshape(-1,h)**2).mean(1))+1e-7); top=np.percentile(r,95); sp=r>top-32
    # phrases: speech between pauses of 0.2 s or more
    ph=[];st=None;q=0;pa=[]
    for i,v in enumerate(list(sp)+[False]*30):
        if v:
            if st is None: 
                if ph: pa.append((i-ph[-1][1])*.01)
                st=i
            q=0; last=i
        elif st is not None:
            q+=1
            if q>=20: ph.append((st,last+1)); st=None
    f0,v,_=librosa.pyin(y,fmin=60,fmax=350,sr=16000,frame_length=1024,hop_length=160); 
    L=[];P=[];R=[]
    for a,b in ph:
        if b-a<40: continue
        L.append(10*np.log10((10**(r[a:b]/10)).mean())); g=f0[a:b]; g=g[~np.isnan(g)]
        if len(g)>15: m=12*np.log2(g/100); P.append(np.median(m)); R.append(np.percentile(m,90)-np.percentile(m,10))
    pa=np.array(pa); S=np.abs(librosa.stft(y,n_fft=1024))**2; fr=np.fft.rfftfreq(1024,1/16000); e=lambda a,b:10*np.log10(S[(fr>=a)&(fr<b)].sum()/S.sum())
    within=[np.std(np.diff(r[a:b])) for a,b in ph if b-a>40]
    print(json.dumps(dict(id=f.split("/")[-1][:28],phrase_loudness_sd=round(float(np.std(L)),2),pause_sd=round(float(pa.std()),2),pause_cv=round(float(pa.std()/pa.mean()),2),phrase_pitch_sd=round(float(np.std(P)),2),pitch_in_phrase=round(float(np.median(R)),1),air_5_8k=round(float(e(5000,8000)),1),low_60_250=round(float(e(60,250)),1),floor=round(float(np.percentile(r,3)-top)))),flush=True)
