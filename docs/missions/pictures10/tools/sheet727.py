import json,subprocess,re,os,textwrap,random
from concurrent.futures import ThreadPoolExecutor
D='./teton727/'
t=json.load(open(D+'x/film.timeline.json'));v=t['video']
s=open(D+'x/film.srt').read();C=[]
def ts(x):
    h,m,r=x.replace(',','.').split(':');return int(h)*3600+int(m)*60+float(r)
for b in re.split(r'\n\n+',s):
    l=b.strip().split('\n')
    if len(l)>2 and '-->' in l[1]:
        a,z=l[1].split(' --> ');C.append((ts(a),ts(z),' '.join(l[2:])))
said=lambda a,z:' '.join(c[2] for c in C if c[1]>a+.2 and c[0]<z-.2)
from collections import Counter
print(Counter((x.get('type'),bool(x.get('still'))) for x in v))
P=[x for x in v if x.get('url') and x.get('type')=='clip'];print(len(P),'picture shots')
random.seed(727);S=sorted(random.sample(P,40),key=lambda x:x['start'])
os.makedirs(D+'sh',exist_ok=True)
def f(i):
    x=S[i];m=(x['start']+x['end'])/2
    w=textwrap.wrap(f"{i+1} {x['id']} | "+said(x['start'],x['end']),46)[:3]
    open(D+f'sh/{i}.txt','w').write('\n'.join(w))
    subprocess.run(['ffmpeg','-v','error','-y','-ss',str(m),'-i',D+'x/film.mp4','-frames:v','1','-vf',f"scale=480:270,pad=480:334:0:0:white,drawtext=textfile={D}sh/{i}.txt:x=4:y=273:fontsize=17:fontcolor=black",D+f'sh/{i:02d}.png'],check=True)
with ThreadPoolExecutor(4) as e:list(e.map(f,range(40)))
for k in(0,1):
    subprocess.run(['ffmpeg','-v','error','-y','-start_number',str(k*20),'-i',D+'sh/%02d.png','-frames:v','1','-vf','tile=4x5',D+f'sheet{k}.jpg'],check=True)
for i,x in enumerate(S):print(i+1,x['id'],'|',said(x['start'],x['end'])[:90],'|',(x.get('sourceTitle') or '')[:60],'|',x['url'].split('/')[2][:20])
