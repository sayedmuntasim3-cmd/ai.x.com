import json,re,io,sys,time,base64,urllib.request,concurrent.futures as cf
from PIL import Image,ImageDraw,ImageFont
import numpy as np
exec(open('pool.py').read().split('def real')[0])
BIG=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',34)
src=open('lines.mjs').read().split('const L=')[1].split('\nfor(const')[0]
WANT={'hyatt':{4:[7],5:[2,8,32],8:[5],10:[3,8],11:[15],12:[3,8],13:[8,6],21:[15,16],26:[21,13,10,6],27:[15,32],31:[7],32:[41,38,43],35:[36,37],36:[36,37,16]},
 'surf':{3:[19,42,18,46],4:[12,13],19:[26,50,30,55],27:[12,13]},'dwh':{5:'gas rising',6:'gas rising',8:'on fire|fire boats',9:'on fire|fire boats'}}
POOL={'hyatt':'phy','surf':'psu','dwh':None}
RIGHT={'hyatt':[1,2,6,9,14,15,16,17,18,19,20,22,23,25,30,33,34],'surf':[2,6,7,8,9,13,14,16,18,24],'dwh':[7,11,12,13,19,20,21,24,26,28]}
def centred(L,P):
    r=L@P.T; r=r-r.mean(0); return r/(r.std() or 1)
imgcache={}
def get(u):
    if u not in imgcache:
        try:
            d=urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'zupona-replay'}),timeout=60).read() if u.startswith('http') else open(u,'rb').read()
            im=Image.open(io.BytesIO(d)).convert('RGB');im.thumbnail((256,200));imgcache[u]=im
        except Exception: imgcache[u]=None
    return imgcache[u]
def jobs():
    for n in WANT:
        bank=[e for e in json.load(open(f'replay-{n}/topic-bank.json')) if e.get('url') and e.get('still')!=False and e.get('aiGenerated')!=True and not e.get('says')]
        sent=json.load(open(f'{n}-lines.json'));a=json.load(open(f'vec-{n}.json'))
        S=len(sent);L=np.array(a['textVectors'][:S]);T=np.array(a['textVectors'][S:S+len(bank)])
        dim=L.shape[1];has=[str(i) in a['vectors'] for i in range(len(bank))]
        P=np.array([a['vectors'].get(str(i),[0]*dim) for i in range(len(bank))])
        sc=(centred(L,P)*np.array(has)+centred(L,T))/2
        items=json.load(open(POOL[n]+'.json')) if POOL[n] else None
        for s in sent:
            k=s['n']
            if k in RIGHT[n]: continue
            w=WANT[n].get(k)
            good=set() if w is None else ({e['url'] for e in bank if re.search(w,e['title'] or '',re.I)} if isinstance(w,str) else {items[i-1]['u'] for i in w})
            top=[bank[i] for i in np.argsort(-sc[k-1])[:24]]
            yield dict(n=n,k=k,has=w is not None,good=good,top=top,line=s['t'].strip(),prev=sent[k-2]['t'].strip() if k>1 else '')
def sheet(top):
    g=Image.new('RGB',(1548,832),(90,90,90));d=ImageDraw.Draw(g)
    with cf.ThreadPoolExecutor(8) as ex: ims=list(ex.map(get,[e['url'] for e in top]))
    for i,im in enumerate(ims):
        x,y=(i%6)*258,(i//4 if False else i//6)*208
        d.rectangle((x,y,x+255,y+205),fill='black')
        if im:g.paste(im,(x,y))
        d.rectangle((x,y,x+46,y+40),fill='yellow');d.text((x+3,y+1),str(i+1),font=BIG,fill='black')
    b=io.BytesIO();g.save(b,'JPEG',quality=80);return b.getvalue()
def ask(text,jpg):
    body={'model':'qwen/qwen3.8-27b','temperature':0,'max_tokens':20,'reasoning_effort':'none','messages':[{'role':'user','content':[{'type':'text','text':text},{'type':'image_url','image_url':{'url':'data:image/jpeg;base64,'+base64.b64encode(jpg).decode()}}]}]}
    for t in range(12):
        try:
            r=urllib.request.urlopen(urllib.request.Request('https://api.groq.com/openai/v1/chat/completions',json.dumps(body).encode(),{'authorization':'Bearer x','content-type':'application/json','user-agent':'zupona-replay'}),timeout=90)
            j=json.load(r);return j['choices'][0]['message']['content'],j.get('usage'),dict(r.headers)
        except urllib.error.HTTPError as e:
            msg=e.read()[:300].decode()
            if e.code==429 and not re.search('per day|RPD|TPD',msg): time.sleep(min(65,float(e.headers.get('retry-after') or 10))+0.5);continue
            raise RuntimeError(f'{e.code} {msg}')
    raise RuntimeError('busy')
J=list(jobs())
print('lines',len(J),'with',sum(j['has'] for j in J),'good in top24',sum(any(e['url'] in j['good'] for e in j['top']) for j in J))
if sys.argv[1:]==['bound']: sys.exit()
res=[]
for j in J:
    titles='\n'.join(f"{i+1}. {(e.get('title') or '')[:90]}" for i,e in enumerate(j['top']))
    q=f"The sheet shows numbered archive pictures. Their titles:\n{titles}\n\nA documentary narrator says: \"{j['line']}\"\n(the sentence before: \"{j['prev']}\")\n\nWhich one picture truly shows what that sentence says, so a viewer sees the very thing spoken of? The same story is not enough. If none does, answer none. Answer with the number alone or the word none."
    try: ans,u,h=ask(q,sheet(j['top']))
    except RuntimeError as e: print('STOP',j['n'],j['k'],str(e)[:250]);break
    m=re.search(r'\d+',ans or '');p=int(m.group()) if m and 'none' not in ans.lower() else 0
    e=j['top'][p-1] if 0<p<=len(j['top']) else None
    res.append(dict(n=j['n'],k=j['k'],has=j['has'],pick=e and e.get('title'),url=e and e['url'],hit=bool(e and e['url'] in j['good']),tokens=u and u.get('total_tokens')))
    json.dump(res,open('eyeA.json','w'),indent=1)
    if len(res)==1: print(ans,u,{k:v for k,v in h.items() if 'ratelimit' in k.lower()})
h=[r for r in res if r['has']];m=[r for r in res if not r['has']]
print('done',len(res),'| of',len(h),'with a picture: found',sum(r['hit'] for r in h),'other pick',sum(bool(r['pick']) and not r['hit'] for r in h),'| of',len(m),'none lines: named one',sum(bool(r['pick']) for r in m))
