import json,os,io,glob,urllib.request,concurrent.futures as cf,re,textwrap,sys
from PIL import Image,ImageDraw,ImageFont
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12)
def real(a): return not a.get('aiGenerated') and a.get('source')!='owner-library'
def pool(run,topic):
    out={};P=glob.glob(f'{run}/prep/*/run')[0]
    for e in json.load(open(f'{P}/topic-bank.json')): out[e['url']]={'u':e['url'],'t':e['title'],'new':0}
    m=f'banks/{topic}/manifest.json'
    if os.path.exists(m):
        seen={u.split('/')[-1] for u in out}
        for a in json.load(open(m))['assets']:
            f=a.get('file','').split('/')[-1]
            if not real(a) or a.get('kind') not in ('photo','image',None) or f in seen: continue
            p=f'banks/{topic}/files/{f}'
            out[p]={'u':p if os.path.exists(p) else f'https://ai-x-com.sayedmuntasim3.workers.dev/api/banks/{topic}/files/{f}','t':a.get('title'),'new':1}
    return list(out.values())
def get(e):
    try:
        u=e['u']
        d=urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'zupona-replay'}),timeout=60).read() if u.startswith('http') else open(u,'rb').read()
        im=Image.open(io.BytesIO(d)).convert('RGB');im.thumbnail((256,170));return im
    except Exception as x: return None
def sheet(items,name):
    with cf.ThreadPoolExecutor(8) as ex: ims=list(ex.map(get,items))
    for p in range(0,len(items),42):
        g=Image.new('RGB',(1568,1421),'gray');d=ImageDraw.Draw(g)
        for k,(e,im) in enumerate(zip(items[p:p+42],ims[p:p+42])):
            x,y=(k%6)*262,(k//6)*204
            d.rectangle((x,y,x+258,y+200),fill='black')
            if im: g.paste(im,(x,y))
            for j,l in enumerate(textwrap.wrap(f"{p+k+1}{'*' if e['new'] else ''} {e['t']}",40)[:2]): d.text((x+2,y+172+j*14),l,font=F,fill='yellow')
        g.save(f'sheets/{name}-{p//42+1}.jpg',quality=80)
    json.dump(items,open(f'{name}.json','w'))
    print(name,len(items),sum(e['new'] for e in items))
sheet(pool('53096633338','hyatt-regency-walkway'),'phy')
sheet(pool('53096631216','champlain-towers'),'psu')
