# picture readings of one film from its timeline: baseline.py <dir>
import json,sys,statistics as st,collections
from urllib.parse import urlparse
d=sys.argv[1];t=json.load(open(f'{d}/film.timeline.json'));v=t['video']
T=sum(x['frames'] for x in v)/t['fps'];sec=lambda x:x['frames']/t['fps']
pic=[x for x in v if x['type']=='clip' and x.get('url')]
key=lambda x:x['url'].split('?')[0]
c=collections.Counter(key(x) for x in pic)
rel=[x['relevance'] for x in pic if isinstance(x.get('relevance'),(int,float))]
mov=[x for x in pic if not x.get('still')]
own=lambda x:('/banks/' in x['url'])
print(d,'shots',len(v),'pictures',len(pic),'cards',sum(x['type']=='card' for x in v))
print(' distinct files',len(c),f"{len(c)/len(pic):.0%}",'used>2:',sum(n>2 for n in c.values()),'max',c.most_common(1)[0][1])
print(' median s/shot',round(st.median(sec(x) for x in v),2),'mean',round(T/len(v),2))
print(' measured rel',len(rel),'of',len(pic),'mean',round(st.mean(rel),3),'under .25',f"{sum(r<.25 for r in rel)/len(rel):.0%}")
print(' moving footage share of time',f"{sum(map(sec,mov))/T:.0%}",'clips',len(mov),'hosts',collections.Counter(urlparse(x['url']).netloc for x in mov).most_common(5))
print(' picture hosts',collections.Counter(urlparse(x['url']).netloc for x in pic).most_common(7))
print(' ai illustrations',json.dumps(t.get('aiIllustrations'))[:300])
print(' library',sum('drive' in x['url'] or 'library' in str(x.get('origin','')) for x in pic),'colourised',sum(bool(x.get('colourised')) for x in pic))
