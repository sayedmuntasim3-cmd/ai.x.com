# How much each designed shot really moves: python3 motion-seen.py <run folders holding film/film.mp4 and film.timeline.json>
import subprocess,sys,json
def frames(f,a,d):
    p=subprocess.run(['ffmpeg','-v','error','-ss',str(a),'-t',str(d),'-i',f,'-vf','fps=2,scale=160:90,format=gray','-f','rawvideo','-'],capture_output=True).stdout
    return [p[i:i+14400] for i in range(0,len(p)-14399,14400)]
import json,sys,collections
res=collections.defaultdict(list)
for r in sys.argv[1:]:
    t=json.load(open(r+'/film/film.timeline.json'))
    for v in t['video']:
        if v['type']!='card' and not v.get('graphic'): continue
        k=(v.get('graphic') or {}).get('template') or ('card:'+str(v.get('shotType')))
        F=frames(r+'/film/film.mp4',v['start']+0.3,v['end']-v['start']-0.5)
        m=[sum(1 for x,y in zip(a[:11520],b[:11520]) if abs(x-y)>12)/11520 for a,b in zip(F,F[1:])]
        if m: res[k].append((sorted(m)[len(m)//2]*100, sum(x<0.01 for x in m)/len(m)))
for k,v in sorted(res.items()):
    print(k,len(v),'median change%',[round(a,1) for a,b in v][:12],'frozen share',round(sum(b for a,b in v)/len(v),2))
