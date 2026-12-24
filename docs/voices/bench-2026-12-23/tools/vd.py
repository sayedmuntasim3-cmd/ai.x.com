# Qwen3-TTS voice design: an original voice from a written description (no real person's recording)
import sys,time,torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(int(sys.argv[1]))
S='/tmp/vb/bench/anchors/'
m=Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign',device_map='cpu',dtype=torch.bfloat16,attn_implementation='sdpa')
T="For nearly forty years, the dam held back the river, and almost nobody gave it a second thought. Then, one morning in June, a worker noticed something strange: a thin line of muddy water, where no water should have been. By noon, it was gone."
D={'m1':"American man in his early forties. Deep, warm, resonant baritone. A premium documentary narrator: calm authority, natural conversational storytelling, subtle tension, clear diction, unhurried pace with meaningful pauses. Close, clean studio microphone.",
'm2':"American man in his mid thirties. Rich, slightly husky low voice. Investigative documentary storyteller, intimate and gripping, varied intonation, natural emphasis on key words, measured pace. Dry studio recording.",
'f1':"American woman in her late thirties. Warm, rich, low mezzo voice. A premium documentary narrator: calm authority, natural storytelling, subtle tension, clear diction, unhurried pace with meaningful pauses. Close, clean studio microphone.",
'f2':"American woman in her early thirties. Smooth, clear, confident voice. Investigative documentary storyteller, engaging and human, varied intonation, natural emphasis on key words, measured pace. Dry studio recording."}
for k in sys.argv[2:]:
    torch.manual_seed(7); t=time.time(); w,sr=m.generate_voice_design(text=T,instruct=D[k],language='English'); d=len(w[0])/sr
    sf.write(S+k+'.wav',w[0],sr); print(k,round(d,1),'s audio',round(time.time()-t),'s wall RTF',round((time.time()-t)/d,2),flush=True)
