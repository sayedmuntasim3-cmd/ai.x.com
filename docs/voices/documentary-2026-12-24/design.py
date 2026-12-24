import time,torch,soundfile as sf,sys
torch.set_num_threads(4)
from qwen_tts import Qwen3TTSModel
m=Qwen3TTSModel.from_pretrained("models/qvd",device_map="cpu",dtype=torch.bfloat16)
base="A mature American man in his forties narrating a serious documentary. Low, warm, slightly textured voice, close to a studio microphone. "
I=[base+"Calm, simple and clear, like telling a true story to one person across a table. Natural breaths and real pauses, his pitch falls at the end of a thought and lifts gently when something changes. Not an announcer.",
   base+"Quiet and unhurried but emotionally present: curiosity in the set-up, a held breath before the turn, real weight on the last words. Expressive, natural, conversational intonation, never monotone, never theatrical.",
   base+"Relaxed and conversational, thoughtful, with small natural variations of speed: he slows down for the important words and hurries slightly through the small ones. Audible soft breaths. Human and unpolished, not a commercial read."]
T="At four in the morning, the water reached the top of the wall. The night watchman saw it first. He picked up the telephone, and then... he waited. Because nobody had ever told him who to call."
torch.manual_seed(21);t=time.time()
w,sr=m.generate_voice_design(text=[T]*3,language=["English"]*3,instruct=I,max_new_tokens=240)
for i,x in enumerate(w): sf.write(f"out/d{i+1}.wav",x,sr); print(i+1,round(len(x)/sr,1),"s")
print("cpu",round(time.time()-t))
