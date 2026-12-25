# design_read.py <variant> <outdir> : design a female documentary voice (Qwen3-TTS 1.7B VoiceDesign, Apache-2.0, no real person),
# then read the 167-word Johnstown bench passage with it through the 1.7B Base model, as the New Documentary voice was made.
# Variant "newdoc" skips the design and reads with the approved New Documentary reference, for a same-passage comparison.
import sys,re,time,torch,numpy as np,soundfile as sf
torch.set_num_threads(4)
from qwen_tts import Qwen3TTSModel
v,out=sys.argv[1:3]
RT="At four in the morning, the water reached the top of the wall. The night watchman saw it first. He picked up the telephone, and then... he waited. Because nobody had ever told him who to call."
B="A mature American woman in her late thirties narrating a serious documentary. Warm, grounded, mid-low voice, close to a studio microphone. "
I={"f1":B+"Calm, simple and clear, like telling a true story to one person across a table. Natural breaths and real pauses, her pitch falls at the end of a thought and lifts gently when something changes. Not an announcer.",
   "f2":B+"Quiet and unhurried but emotionally present: curiosity in the set-up, a held breath before the turn, real weight on the last words. Expressive, natural, conversational intonation, never monotone, never theatrical.",
   "f3":B+"Relaxed and conversational, thoughtful, with small natural variations of speed: she slows down for the important words and hurries slightly through the small ones. Audible soft breaths. Human and unpolished, not a commercial read.",
   "f4":B+"Calm authority, measured and steady, like a respected science journalist explaining what went wrong. Low and even, but never flat; every sentence lands with quiet confidence.",
   "f5":B+"Soft and slightly husky, intimate, like a late-night radio storyteller. Gentle, close and personal, with natural pauses that pull the listener in. Never breathy for effect, never whispering.",
   "f6":B+"Clear and engaged, curious and alive, like an investigative podcast host who has just found the key fact. Natural rises of interest, grounded low notes, never thin, never bubbly."}
SEED={"f1":21,"f2":22,"f3":23,"f4":24,"f5":25,"f6":26}
t0=time.time()
if v=="newdoc": ref="docs/voices/documentary-2026-12-24/reference.flac"
else:
    d=Qwen3TTSModel.from_pretrained("models/qvd",device_map="cpu",dtype=torch.bfloat16)
    torch.manual_seed(SEED[v]); w,sr=d.generate_voice_design(text=[RT],language=["English"],instruct=[I[v]],max_new_tokens=260)
    ref=f"{out}/{v}-reference.wav"; sf.write(ref,w[0],sr); del d
    print("design s",round(time.time()-t0),flush=True)
paras=[p.strip() for p in re.split(r"\n\s*\n",open("passage.txt").read()) if p.strip()]
m=Qwen3TTSModel.from_pretrained("models/qbase",device_map="cpu",dtype=torch.bfloat16)
pr=m.create_voice_clone_prompt(ref_audio=ref,ref_text=RT)
o=[];sr=None
for p in paras:
    sents=[s for s in re.split(r"(?<=[.!?])\s+",p) if s]
    torch.manual_seed(5); w,sr=m.generate_voice_clone(text=sents,language=["English"]*len(sents),voice_clone_prompt=pr,max_new_tokens=400)
    for x in w: o+=[x,np.zeros(int(sr*.35),np.float32)]
    o+=[np.zeros(int(sr*.45),np.float32)]
o=np.concatenate(o); sf.write(f"{out}/{v}.wav",o,sr); print(v,round(len(o)/sr,1),"s cpu",round(time.time()-t0),flush=True)
