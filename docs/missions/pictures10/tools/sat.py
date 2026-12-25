import json,subprocess,random
from concurrent.futures import ThreadPoolExecutor
D='teton727/x/';t=json.load(open(D+'film.timeline.json'))['video']
random.seed(3);P=[x for x in t if x['type']=='clip'];random.shuffle(P)
K=[x for x in P if x.get('kinetic')][:36];N=[x for x in P if not x.get('kinetic')][:36]
def m(x):
    b=subprocess.run(['ffmpeg','-v','error','-ss',str((x['start']+x['end'])/2),'-i',D+'film.mp4','-frames:v','1','-vf','scale=96:54','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    px=[b[i:i+3] for i in range(0,len(b),3)]
    return sum((max(p)-min(p))/255 for p in px)/len(px),sum(1 for p in px if max(p)>250 or max(p)<4)/len(px)
with ThreadPoolExecutor(4) as e:
    for n,L in(('kinetic',K),('other',N)):
        r=sorted(e.map(m,L));print(n,'sat median %.2f p80 %.2f clipped %.3f'%(r[len(r)//2][0],r[int(len(r)*.8)][0],sum(x[1] for x in r)/len(r)), 'over .3:',sum(x[0]>.3 for x in r),'/',len(r))
