import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
W,H=1920,1080; O=(255,98,16); F='/home/user/ai.x.com/render/assets/fonts/Anton-Regular.ttf'
def box(a,r,ax):
    n=a.shape[ax]; pad=[(0,0)]*a.ndim; pad[ax]=(r+1,r); c=np.cumsum(np.pad(a,pad,mode='edge').astype(np.float64),axis=ax)
    return (np.take(c,np.arange(2*r+1,2*r+1+n),axis=ax)-np.take(c,np.arange(0,n),axis=ax))/(2*r+1)
def bl(a,r):
    r=max(1,int(round(r*.9)))
    for _ in range(3): a=box(box(a,r,0),r,1)
    return a.astype(np.float32)
def build(src,out,scale,ox,oy,lift,edge=.34,soft=.16,sky=1.0):
    p=Image.open(src).convert('RGB'); p=p.resize((int(p.width*scale),int(p.height*scale)),Image.LANCZOS)
    a=np.asarray(p).astype(np.float32)/255
    L=a.mean(2,keepdims=True); warm=np.clip((a[...,0:1]-a[...,2:3]-.12)*4,0,1); warm=bl(warm,4)
    # local contrast: steel and boats come out of the smoke
    base=bl(L,38); det=L-base; L2=np.clip(base**lift+det*1.75,0,1)
    fine=L-bl(L,3); L2=np.clip(L2+fine*.9,0,1)
    cold=L2*(.45+.55*a/np.maximum(L,.04)); cold*=np.array([.95,1.0,1.06])
    fire=np.clip((a-.5)*1.12+.53,0,1); fire=np.clip(fire.mean(2,keepdims=True)+(fire-fire.mean(2,keepdims=True))*1.28,0,1)
    a=np.clip(cold,0,1)*(1-warm)+fire*warm
    glow=bl(a*warm,45); a=1-(1-np.clip(a,0,1))*(1-np.clip(glow*.33,0,1))
    p=Image.fromarray((np.clip(a,0,1)*255).astype('uint8'))
    cv=Image.new('RGB',(W,H),(10,13,18))
    if ox>0:
        m=p.transpose(Image.FLIP_LEFT_RIGHT); cv.paste(m.crop((m.width-ox,0,m.width,m.height)).filter(ImageFilter.GaussianBlur(10)),(0,oy))
    cv.paste(p,(ox,oy)); b=np.asarray(cv).astype(np.float32)
    x=np.linspace(0,1,W); k=np.clip((x-edge)/soft,0,1); k=(k*k*(3-2*k))*.80+.20
    b=b*k[None,:,None]+np.array([8,11,16],np.float32)*(1-k[None,:,None]); yy=np.linspace(0,1,H)[:,None,None]; b*=(sky+(1-sky)*np.clip(yy/.35,0,1))
    cv=Image.fromarray(np.clip(b,0,255).astype('uint8')).convert('RGBA')
    h=Image.open('his.jpg').convert('RGB'); s=h.width/2000; c=h.crop([int(v*s) for v in (170,505,740,1125)])
    m=Image.new('L',(c.width*2,c.height*2),0); d=ImageDraw.Draw(m); t=lambda *v:[int(q*s*2) for q in v]; cx,cy,r=285.5,283.5,269
    d.ellipse(t(cx-r,cy-r,cx+r,cy+r),fill=255); d.rectangle(t(232,525,338,620),fill=255); m=m.resize(c.size,Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
    g=.95/s; sz=(int(c.width*g),int(c.height*g)); c=ImageEnhance.Contrast(c.resize(sz,Image.LANCZOS)).enhance(1.1); m=m.resize(sz,Image.LANCZOS); gx,gy=165,H-sz[1]
    sh=Image.new('RGBA',(W,H),(0,0,0,0)); sh.paste((0,0,0,210),(gx+10,gy+12),m); cv.alpha_composite(sh.filter(ImageFilter.GaussianBlur(24))); cv.paste(c,(gx,gy),m)
    y=56; rng=np.random.default_rng(4)
    for w,col in (('WARNING',(255,255,255)),('IGNORED',O)):
        f=ImageFont.truetype(F,400); l,t0,r0,b0=f.getbbox(w); im=Image.new('L',(r0-l,b0-t0),0); ImageDraw.Draw(im).text((-l,-t0),w,font=f,fill=255); im=im.resize((740,196),Image.LANCZOS)
        s2=Image.new('RGBA',(W,H),(0,0,0,0)); s2.paste((0,0,0,235),(88,y+9),im); cv.alpha_composite(s2.filter(ImageFilter.GaussianBlur(12))); cv.paste(col,(82,y),im); y+=216
    o=cv.convert('RGB').resize((1280,720),Image.LANCZOS); o.save(out+'.jpg',quality=94)
build('75dbb4ff8278160f.jpg','N1',.98,390,-225,.80)
