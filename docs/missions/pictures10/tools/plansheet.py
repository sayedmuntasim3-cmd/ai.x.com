import json,sys,random,os,textwrap
from PIL import Image,ImageDraw
d,out,n,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
t=json.load(open(d+'/timeline.json'));v=[x for x in t['video'] if x.get('type')=='clip' and x.get('url')]
import hashlib
have={f.split('.')[0]:f for f in os.listdir(d+'/clips')}
def find(u):
    h=hashlib.sha256(json.dumps(u,ensure_ascii=False).encode()).hexdigest()[:16]
    return d+'/clips/'+have.get(h,'none-'+h)
print('found',sum('none-' not in find(x['url']) for x in v),len(v))
caps=t.get('captions') or []
def said(x): 
    a,b=x['start'],x['end'];w=[]
    for c in caps:
        for k in (c.get('words') or [c]):
            s=k.get('start',k.get('s',0));
            if a-.2<=s<b: w.append(k.get('text') or k.get('word') or k.get('w') or '')
    return ' '.join(w)
print(len(v),list(v[0].keys())[:40]); print(json.dumps(caps[:1])[:300])
random.seed(seed);p=sorted(random.sample(v,n),key=lambda x:x['start'])
W,H,C=380,214,5;im=Image.new('RGB',(W*C,(H+66)*((n+C-1)//C)),'white');dr=ImageDraw.Draw(im)
import subprocess
for i,x in enumerate(p):
    X,Y=(i%C)*W,(i//C)*(H+66);f=x.get('file') or x.get('path') or x.get('local') or x['url']
    f=find(x['url'])
    try:
        if f.endswith('.mp4'):
            subprocess.run(['ffmpeg','-loglevel','error','-y','-ss','1','-i',f,'-frames:v','1','/tmp/plansheet-frame.jpg'],check=True);f='/tmp/plansheet-frame.jpg'
        g=Image.open(f).convert('RGB');g.thumbnail((W-4,H-2));im.paste(g,(X,Y))
    except Exception as e: dr.text((X+5,Y+50),'missing '+os.path.basename(f)[:40],fill='red')
    dr.text((X+2,Y+H),'\n'.join(textwrap.wrap(f"{i+1} {x['id']}: {said(x) or x.get('said','')}",60)[:4]),fill='black')
im.save(out,quality=85)
