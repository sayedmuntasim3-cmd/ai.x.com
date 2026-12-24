import sys,time,torch,soundfile as sf
torch.set_num_threads(4)
from voxcpm import VoxCPM
t=time.time(); m=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,optimize=False,device='cpu'); print('load',round(time.time()-t),next(m.tts_model.parameters()).dtype,flush=True)
S='/tmp/vb/bench/anchors/'
T="For nearly forty years, the dam held back the river, and almost nobody gave it a second thought. Then, one morning in June, a worker noticed something strange: a thin line of muddy water, where no water should have been. By noon, it was gone."
D={'vm1':"American man in his early forties, deep warm resonant baritone, premium documentary narrator, calm authority, natural storytelling, subtle tension, unhurried pace",
'vf1':"American woman in her late thirties, warm rich low voice, premium documentary narrator, calm authority, natural storytelling, subtle tension, unhurried pace"}
for k in sys.argv[1:]:
    torch.manual_seed(7); t=time.time(); w=m.generate(text=f"({D[k]}){T}",cfg_value=2.0,inference_timesteps=10); sr=m.tts_model.sample_rate; d=len(w)/sr
    sf.write(S+'anchor_'+k+'.wav',w,sr); print(k,round(d,1),'s audio RTF',round((time.time()-t)/d,2),flush=True)
