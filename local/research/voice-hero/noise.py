"""Noise floor (5th percentile frame level) and speech level, dBFS, and energy share above 6 kHz: is a low mark a noisy recording or a bad voice?"""
import sys,subprocess,numpy as np
for f in sys.argv[1:]:
    y=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-af","loudnorm=I=-16:TP=-1.5","-ac","1","-ar","24000","-f","f32le","-"],capture_output=True).stdout,np.float32)
    n=len(y)//480; r=20*np.log10(np.sqrt((y[:n*480].reshape(n,480)**2).mean(1))+1e-9)
    S=np.abs(np.fft.rfft(y))**2; fr=np.fft.rfftfreq(len(y),1/24000)
    print(f.split("/")[-1],"floor",round(np.percentile(r,5)),"speech",round(np.percentile(r,80)),"hf dB",round(10*np.log10(S[fr>6000].sum()/S.sum())))
