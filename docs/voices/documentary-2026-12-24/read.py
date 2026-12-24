import sys,time,re,torch,numpy as np,soundfile as sf
torch.set_num_threads(4)
from qwen_tts import Qwen3TTSModel
ref,out=sys.argv[1:3]
RT="At four in the morning, the water reached the top of the wall. The night watchman saw it first. He picked up the telephone, and then... he waited. Because nobody had ever told him who to call."
P=["On the morning of June fifth, nineteen seventy-six, a small wet spot appeared on the face of the Teton Dam. It didn't look like much. Just muddy water, trickling down the side of a mountain of earth.",
"Two bulldozers were sent down to push dirt into the hole. But the hole... kept growing. Before noon, the ground opened beneath them, and both machines slid in. The drivers got out. Barely.",
"Within the hour, the dam was gone. And here is the part that still bothers engineers today. The dam was brand new. It had never even been filled before."]
m=Qwen3TTSModel.from_pretrained("models/qbase",device_map="cpu",dtype=torch.bfloat16)
torch.manual_seed(5);t=time.time()
pr=m.create_voice_clone_prompt(ref_audio=ref,ref_text=RT)
w,sr=m.generate_voice_clone(text=P,language=["English"]*3,voice_clone_prompt=pr,max_new_tokens=260)
o=[]
for x in w: o+=[x,np.zeros(int(sr*.7),np.float32)]
o=np.concatenate(o[:-1]); sf.write(out,o,sr); print(out,round(len(o)/sr,1),"s",[round(len(x)/sr,1) for x in w],"cpu",round(time.time()-t))
