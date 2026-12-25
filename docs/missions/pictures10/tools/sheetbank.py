import json,sys,random,subprocess,os,textwrap,urllib.request
from concurrent.futures import ThreadPoolExecutor
t=sys.argv[1];B='https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/'+t+'/'
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=40).read()
m=json.loads(get(B+'manifest.json'));A=m.get('assets',m);print(len(A),list(A[0])[:30])
from collections import Counter
print(Counter(a.get('source') for a in A))
P=[a for a in A if a.get('kind')=='photo' and a.get('source')!='owner-library'];print('real photos',len(P))
random.seed(5);S=random.sample(P,min(48,len(P)));D='bs-'+t;os.makedirs(D,exist_ok=True)
def f(i):
    a=S[i];u=a.get('file') or a.get('url') or '';u=u if u.startswith('http') else 'https://ai-x-com.sayedmuntasim3.workers.dev'+u if u.startswith('/') else B+'files/'+u
    try: open(f'{D}/{i}.bin','wb').write(get(u))
    except Exception as e: print(i,e,u);return
    open(f'{D}/{i}.txt','w').write('\n'.join(textwrap.wrap(f"{i+1} "+(a.get('title')or''),38)[:2]))
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'{D}/{i}.bin','-frames:v','1','-vf',f"scale=320:200:force_original_aspect_ratio=decrease,pad=320:240:(ow-iw)/2:0:white,drawtext=textfile={D}/{i}.txt:x=3:y=203:fontsize=14:fontcolor=black,setsar=1,format=rgb24",f'{D}/{i:02d}.ppm'])
with ThreadPoolExecutor(6) as e:list(e.map(f,range(len(S))))
subprocess.run(['ffmpeg','-v','error','-y','-i',D+'/%02d.ppm','-frames:v','1','-vf','tile=8x6',D+'.jpg'])
