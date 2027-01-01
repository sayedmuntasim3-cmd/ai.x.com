import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
W,H=1920,1080
ph=Image.open('75dbb4ff8278160f.jpg').convert('RGB')
def build(words,colors,out,scale=1.06,ox=250,oy=-262,gauge=True):
    p=ph.resize((int(ph.width*scale),int(ph.height*scale)),Image.LANCZOS)
    a=np.asarray(p).astype(np.float32)/255
    # grade: blue sea and sky quieter and darker, fire kept bright
    mx,mn=a.max(2),a.min(2); warm=np.clip((a[...,0]-a[...,2])*3,0,1)
    warm=np.asarray(Image.fromarray((warm*255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)[...,None]/255
    g=a.mean(2,keepdims=True)
    cold=(g*.62+a*.38); cold=np.clip(cold,0,1)**1.22*.98*np.array([.93,.99,1.07])
    fire=np.clip(g+(a-g)*1.2,0,1); fire=np.clip((fire-.5)*1.08+.52,0,1)
    a=cold*(1-warm)+fire*warm
    p=Image.fromarray((np.clip(a,0,1)*255).astype('uint8')).filter(ImageFilter.UnsharpMask(2,70,2))
    # left gap: the photo's own smoke edge, mirrored, blurred, dark
    cv=Image.new('RGB',(W,H),(10,13,18)); m=p.transpose(Image.FLIP_LEFT_RIGHT)
    cv.paste(m.crop((m.width-ox,0,m.width,m.height)).filter(ImageFilter.GaussianBlur(14)),(0,oy)); cv.paste(p,(ox,oy))
    b=np.asarray(cv).astype(np.float32); x=np.linspace(0,1,W)
    k=np.clip((x-.33)/.22,0,1); k=(k*k*(3-2*k))*.90+.10
    dark=np.array([9,12,17],np.float32); b=b*k[None,:,None]+dark*(1-k[None,:,None])
    yy=np.linspace(0,1,H)[:,None,None]; b*=1-.28*np.clip((yy-.82)/.18,0,1)
    cv=Image.fromarray(np.clip(b,0,255).astype('uint8')).convert('RGBA')
    if gauge:
        h=Image.open('his.jpg').convert('RGB'); s=h.width/2000
        box=[int(v*s) for v in (170,505,740,1125)]; c=h.crop(box)
        m=Image.new('L',(c.width*2,c.height*2),0); d=ImageDraw.Draw(m); t=lambda *v:[int(q*s*2) for q in v]
        cx,cy,r=455.5-170,788.5-505,269
        d.ellipse(t(cx-r,cy-r,cx+r,cy+r),fill=255); d.rectangle(t(402-170,1030-505,508-170,1125-505),fill=255)
        m=m.resize(c.size,Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
        gs=.93/s; sz=(int(c.width*gs),int(c.height*gs)); c=c.resize(sz,Image.LANCZOS); m=m.resize(sz,Image.LANCZOS)
        gx,gy=180,H-sz[1]
        sh=Image.new('RGBA',(W,H),(0,0,0,0)); sh.paste((0,0,0,200),(gx+10,gy+12),m); cv.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
        c=ImageEnhance.Contrast(c).enhance(1.1); cv.paste(c,(gx,gy),m)
    y=52; TW=800
    for w,col in zip(words,colors):
        f=ImageFont.truetype('/home/user/ai.x.com/render/assets/fonts/Anton-Regular.ttf',400); l,t0,r0,b0=f.getbbox(w)
        hh=212; im=Image.new('L',(r0-l,b0-t0),0); ImageDraw.Draw(im).text((-l,-t0),w,font=f,fill=255); im=im.resize((TW,hh),Image.LANCZOS)
        s=Image.new('RGBA',(W,H),(0,0,0,0)); s.paste((0,0,0,230),(84,y+8),im); cv.alpha_composite(s.filter(ImageFilter.GaussianBlur(12)))
        cv.paste(col,(78,y),im); y+=hh+20
    o=cv.convert('RGB'); o.save(out+'-big.png'); o.resize((1280,720),Image.LANCZOS).save(out+'.jpg',quality=93)
O=(255,98,16)
build(['WARNING','IGNORED'],[(255,255,255),O],'W1')
