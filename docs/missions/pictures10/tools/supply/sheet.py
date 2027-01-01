import json,subprocess,sys,os,re,textwrap
from PIL import Image,ImageDraw,ImageFont
from io import BytesIO
names={'53097949687':'dwh','53096633338':'hyatt','53096631216':'surf'}
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14)
for run,n in names.items():
    t=json.load(open(f'{run}/film/film.timeline.json'))
    S=[];cur=None
    for c in t['captions']:
        if cur is None: cur={'s':c['start'],'t':''}
        cur['t']+=' '+c['text'];cur['e']=c['end']
        if re.search(r'[.?!]["”]?$',c['text'].strip()): S.append(cur);cur=None
    if cur:S.append(cur)
    for i,s in enumerate(S,1):
        s['n']=i
        sh=[v for v in t['video'] if min(v['end'],s['e'])-max(v['start'],s['s'])>0.4]
        s['shots']=[{'id':v['id'],'type':v['type'],'url':v['url'],'title':v.get('sourceTitle'),'start':v['start'],'end':v['end']} for v in sh]
    json.dump(S,open(f'{n}-lines.json','w'))
    cells=[]
    for s in S:
        best=max(s['shots'],key=lambda v:min(v['end'],s['e'])-max(v['start'],s['s']),default=None)
        mid=(max(best['start'],s['s'])+min(best['end'],s['e']))/2 if best else s['s']
        png=subprocess.run(['ffmpeg','-v','error','-ss',str(mid),'-i',f'{run}/film/film.mp4','-frames:v','1','-vf','scale=400:225','-f','image2pipe','-vcodec','png','-'],capture_output=True).stdout
        im=Image.new('RGB',(400,285),'black');im.paste(Image.open(BytesIO(png)),(0,0))
        d=ImageDraw.Draw(im)
        for k,l in enumerate(textwrap.wrap(f"{s['n']}. [{best['type'] if best else '-'}]{s['t']}",52)[:3]): d.text((4,228+k*18),l,font=F,fill='yellow')
        cells.append(im)
    for p in range(0,len(cells),16):
        g=Image.new('RGB',(1620,1155),'gray')
        for k,c in enumerate(cells[p:p+16]): g.paste(c,((k%4)*405,(k//4)*290))
        g.save(f'sheets/{n}-{p//16+1}.jpg',quality=80)
    print(n,len(S))
