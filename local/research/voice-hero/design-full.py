import json,sys,time,torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4)
s=json.load(open('/home/user/ai.x.com/local/research/voice-hero/personas.json'))
m=Qwen3TTSModel.from_pretrained("models/qvd",device_map="cpu",dtype=torch.bfloat16)
P=["f22","f23","f24","m18"]
for seed in range(700,706):
    for p in P:
        torch.manual_seed(seed); t=time.time()
        d=s["personas"][p]+("" if p in s["whole"] else s["tail"])
        w,sr=m.generate_voice_design(text=[s["text"]]*4,language=["English"]*4,instruct=[d]*4,max_new_tokens=260)
        for i,x in enumerate(w): sf.write(f"hero/des/{p}-{seed}-{i}.wav",x,sr)
        print(p,seed,round(time.time()-t),flush=True)
