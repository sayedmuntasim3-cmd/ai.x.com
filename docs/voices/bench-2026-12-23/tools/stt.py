import sys,json
from faster_whisper import WhisperModel, BatchedInferencePipeline
m=BatchedInferencePipeline(WhisperModel('base.en',device='cpu',compute_type='int8',cpu_threads=2))
for f in sys.argv[1:]:
    segs,_=m.transcribe(f,language='en',word_timestamps=True,batch_size=8)
    w=[(x.word.strip(),round(x.start,2),round(x.end,2)) for s in segs for x in s.words]
    json.dump(w,open(f[:-4]+'.words.json','w')); print(f.split('/')[-1],len(w),flush=True)
