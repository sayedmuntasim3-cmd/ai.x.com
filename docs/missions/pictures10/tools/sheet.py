# contact sheet: middle frame of shots + spoken words. usage: sheet.py <dir> <out> all|random N seed [start]
import json,sys,subprocess,random,textwrap,os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont
d,out,mode,n,seed=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5])
t=json.load(open(f'{d}/film.timeline.json'));v=t['video']
W=None
for p in(f'{d}/prep/run/words.json',):
  if os.path.exists(p):
    w=json.load(open(p));W=w if isinstance(w,list) else w.get('words')
cap=t.get('captions')
def said(a,b):
  if W: return ' '.join(x.get('word') or x.get('text') or x.get('w') or '' for x in W if a-0.1<=(x.get('start',x.get('s',0)))<b)
  return ''
idx=list(range(len(v)))
if mode=='random': random.seed(seed);idx=sorted(random.sample(idx,n))
else: idx=idx[seed:seed+n]
os.makedirs(f'{d}/fr',exist_ok=True)
def fr(i):
  s=v[i];m=(s['start']+s['end'])/2;f=f'{d}/fr/{i}.jpg'
  if not os.path.exists(f): subprocess.run(['ffmpeg','-v','error','-y','-ss',str(m),'-i',f'{d}/film.mp4','-frames:v','1','-vf','scale=480:-2','-threads','1',f])
  return f
with ThreadPoolExecutor(4) as e: fs=list(e.map(fr,idx))
cols=5;cw,ch=480,270+92;F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else ImageFont.load_default()
rows=(len(idx)+cols-1)//cols;S=Image.new('RGB',(cols*cw,rows*ch),'white');D=ImageDraw.Draw(S)
for k,(i,f) in enumerate(zip(idx,fs)):
  x,y=(k%cols)*cw,(k//cols)*ch
  if os.path.exists(f): S.paste(Image.open(f).resize((476,268)),(x+2,y+2))
  s=v[i];txt=f"#{i} {s['id']} {s['start']:.0f}s {s['end']-s['start']:.1f}s {s.get('type')} rel={s.get('relevance')} | {(s.get('sourceTitle') or '')[:60]}\nSAYS: {said(s['start'],s['end'])}"
  D.multiline_text((x+4,y+272),'\n'.join('\n'.join(textwrap.wrap(q,64)) for q in txt.split('\n'))[:380],fill='black',font=F)
S.save(out,quality=80)
