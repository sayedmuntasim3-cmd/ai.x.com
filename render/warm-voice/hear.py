"""python hear.py <script.txt> <finished audio> : the whole file heard back against the script, then the voice and its pitch movement in 8 places."""
import sys,difflib,librosa,numpy as np
from faster_whisper import WhisperModel,BatchedInferencePipeline
from whisper_normalizer.english import EnglishTextNormalizer
from common import REFERENCE,emb,load
N=EnglishTextNormalizer(); y=load(sys.argv[2]); A=emb(load(REFERENCE))
t=" ".join(s.text for s in BatchedInferencePipeline(WhisperModel("small.en",device="cpu",compute_type="int8",cpu_threads=4)).transcribe(y,batch_size=8)[0])
a=N(open(sys.argv[1],encoding="utf-8").read()).split(); b=N(t).split()
o=[x for x in difflib.SequenceMatcher(None,a,b,autojunk=False).get_opcodes() if x[0]!="equal"]
print("script words",len(a),"heard",len(b),"differences",sum(max(x[2]-x[1],x[4]-x[3]) for x in o)); 
for x in o: print("  ",x[0]," ".join(a[x[1]:x[2]]),"=>"," ".join(b[x[3]:x[4]]))
n=len(y)//8
for i in range(8):
    c=y[i*n:i*n+30*16000]; p,_,_=librosa.pyin(c,fmin=65,fmax=450,sr=16000); p=p[~np.isnan(p)]
    print(i,"sim",round(float(emb(c)@A),2),"Hz",round(np.median(p)),"move",round(12*np.log2(np.percentile(p,90)/np.percentile(p,10)),1))
