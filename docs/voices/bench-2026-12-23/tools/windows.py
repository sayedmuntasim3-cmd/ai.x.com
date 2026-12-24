# pick, per reference film, the ~60 s of continuous narration with the quietest gaps (least music), never by any quality score
import json,sys,glob,numpy as np,soundfile as sf
for f in sorted(glob.glob('/tmp/vb/ref/csb_*.wav')):
    if '_w60' in f: continue
    w=json.load(open(f[:-4]+'.words.json')); y,sr=sf.read(f); best=None
    for i in range(len(w)):
        t0=w[i][1]; j=i
        while j+1<len(w) and w[j+1][1]-w[j][2]<1.6 and w[j][2]-t0<60: j+=1
        if w[j][2]-t0<45: continue
        a=y[int(max(0,t0-.1)*sr):int((w[j][2]+.2)*sr)]; h=int(.05*sr)
        db=20*np.log10(np.sqrt((a[:len(a)//h*h].reshape(-1,h)**2).mean(1))+1e-7)
        floor=np.percentile(db,90)-np.percentile(db,5)
        if best is None or floor>best[0]: best=(floor,t0,w[j][2],i,j)
    if not best: print(f,'no window'); continue
    r,t0,t1,i,j=best; a=y[int(max(0,t0-.1)*sr):int((t1+.2)*sr)]; o=f[:-4]+'_w60.wav'; sf.write(o,a,sr)
    print(f.split('/')[-1],round(t0),round(t1),'speech/floor dB',round(r,1),'wpm',round((j-i+1)/(t1-t0)*60),' '.join(x[0] for x in w[i:i+14]),'...')
