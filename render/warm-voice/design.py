"""python design.py : how reference.wav was made (voice A), from words alone; no real person's voice was used. Not needed for a narration."""
import os,time,torch,soundfile as sf
from common import MODELS
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4)
m=Qwen3TTSModel.from_pretrained(os.path.join(MODELS,"design"),device_map="cpu",dtype=torch.bfloat16)
text=("On Sunday afternoon, February twelfth, twenty seventeen, the sheriff of Butte County, California, went on the air with an order nobody expected. Leave now. This is not a drill. "
"Nearly one hundred and ninety thousand people were told to evacuate. The danger was above them, at the tallest dam in the United States.")
V={"A":"A mature American woman in her early forties, a prize-winning documentary narrator. Warm, low, slightly husky voice, close to the microphone. Unhurried and restrained, with quiet tension, natural breaths and real pauses, as if telling a true story to one person. Never theatrical, never like an advert.",
"B":"An American female investigative journalist, mid thirties, General American accent. Clear, intimate, natural conversational voice with subtle emotion, varied rhythm and gentle emphasis on key facts; serious and human, medium-low pitch, steady measured pace, audible soft breaths."}
for k,d in V.items():
    torch.manual_seed(7); t=time.time()
    w,sr=m.generate_voice_design(text=text,language="English",instruct=d)
    sf.write(f"qwen-{k}.wav",w[0],sr); print(k,len(w[0])/sr,"s audio in",time.time()-t,flush=True)
