"""python takes.py <script.txt> <takes folder> [paragraph numbers, e.g. 1,53,5]
Each paragraph in the warm narrator's voice; every take is heard back (Whisper), checked against the script and the voice,
and redone up to 3 times. A paragraph already done is skipped, so a stopped run goes on where it was."""
import sys,os,json,time,difflib,torch,soundfile as sf,librosa
from qwen_tts import Qwen3TTSModel
from common import MODELS,REFERENCE,emb as E16,load,paragraphs
from faster_whisper import WhisperModel
from whisper_normalizer.english import EnglishTextNormalizer
torch.set_num_threads(4)
out=sys.argv[2]; os.makedirs(out,exist_ok=True)
paras=paragraphs(sys.argv[1])
ids=[int(x) for x in sys.argv[3].split(",")] if len(sys.argv)>3 else list(range(1,len(paras)+1))
m=Qwen3TTSModel.from_pretrained(os.path.join(MODELS,"base"),device_map="cpu",dtype=torch.bfloat16)
w=WhisperModel("small.en",device="cpu",compute_type="int8",cpu_threads=4)
norm=EnglishTextNormalizer()
EA=E16(load(REFERENCE))
P=m.create_voice_clone_prompt(ref_audio=REFERENCE,x_vector_only_mode=True)[0]
def check(n,y):
    s,_=w.transcribe(librosa.resample(y,orig_sr=24000,target_sr=16000),beam_size=1)
    a=norm(paras[n-1]).split(); b=norm(" ".join(x.text for x in s)).split()
    ok=sum(x.size for x in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks())
    err=1-ok/max(len(a),len(b),1); wpm=len(paras[n-1].split())/(len(y)/24000)*60
    return dict(err=round(err,3),sim=round(float(E16(librosa.resample(y,orig_sr=24000,target_sr=16000))@EA),3),wpm=round(wpm),sec=round(len(y)/24000,1),bad=abs(len(a)-ok))
good=lambda c,n:(c["err"]<=.08 or c["bad"]<=1) and (c["wpm"]<=200 and c["wpm"]>=85 or len(paras[n-1].split())<12) and c["sim"]>=(.72 if c["sec"]>5 else .5)
best={}
todo=[n for n in ids if not os.path.exists(f"{out}/P{n:03d}.json")]
t0=time.time()
for attempt in range(4):
    todo.sort(key=lambda n:len(paras[n-1])); bad=[]
    # same-length lines together: a batch waits for its longest line
    B=[]; 
    for n in todo:
        if B and len(B[-1])<8: B[-1].append(n)
        else: B.append([n])
    for b in B:
        torch.manual_seed(100*attempt+b[0])
        ws,sr=m.generate_voice_clone(text=[paras[n-1] for n in b],language=["English"]*len(b),voice_clone_prompt=[P]*len(b),max_new_tokens=int(max(len(paras[n-1].split()) for n in b)/1.5*12.5)+50)
        for n,y in zip(b,ws):
            c=check(n,y); key=(not good(c,n),c["err"]-.3*c["sim"])
            if n not in best or key<best[n]: best[n]=key; sf.write(f"{out}/P{n:03d}.wav",y,sr); json.dump(c,open(f"{out}/P{n:03d}.tmp","w"))
            if key[0]: bad.append(n)
            else: os.replace(f"{out}/P{n:03d}.tmp",f"{out}/P{n:03d}.json")
            print(n,c,"REDO" if key[0] else "ok",round(time.time()-t0),flush=True)
    todo=bad
    if not todo: break
print("UNRESOLVED",todo,flush=True)
sys.exit(1 if todo else 0)
