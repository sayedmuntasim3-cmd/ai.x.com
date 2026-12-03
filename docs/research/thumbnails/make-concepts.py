"""Layout mocks for the "Seam" thumbnail system (Deepwater Horizon concepts).
The scene is a SYNTHETIC stand-in drawn here; production uses a real US Coast
Guard / DVIDS / NOAA frame (public domain) on the left of the seam.
Run: python3 -I make-concepts.py <out_dir> [niche_thumb_dir]
"""
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageOps
W, H = 1280, 720
NAVY=(11,18,32); PAPER=(247,243,234); CYAN=(53,224,210); ORANGE=(255,106,26)
F="/usr/share/fonts/opentype/inter/Inter-Black.otf"; M="/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"

def lum(c):
    f=lambda v:(v/255/12.92) if v/255<=.03928 else ((v/255+.055)/1.055)**2.4
    r,g,b=map(f,c); return .2126*r+.7152*g+.0722*b
def contrast(a,b):
    x,y=sorted((lum(a),lum(b)),reverse=True); return (x+.05)/(y+.05)

def scene(seed, rig_x=640, fire=True):
    random.seed(seed)
    im=Image.new("RGB",(W,H)); d=ImageDraw.Draw(im)
    for y in range(H):  # dusk sky -> sea
        t=y/H
        c=(int(18+60*(1-t)**2),int(24+30*(1-t)**2),int(40+35*(1-t)))
        d.line([(0,y),(W,y)],fill=c)
    hor=470
    for y in range(hor,H):
        t=(y-hor)/(H-hor); d.line([(0,y),(W,y)],fill=(int(10+14*(1-t)),int(26+22*(1-t)),int(46+20*(1-t))))
    x=rig_x  # semi-submersible silhouette
    col=(14,16,24)
    d.polygon([(x-300,hor-20),(x+300,hor-20),(x+330,hor-90),(x-330,hor-90)],fill=col)       # hull/deck
    for dx in(-240,-80,80,240): d.rectangle([x+dx-26,hor-20,x+dx+26,hor+30],fill=col)       # columns
    d.rectangle([x-330,hor+22,x+330,hor+44],fill=col)                                        # pontoon
    d.rectangle([x-250,hor-150,x-120,hor-90],fill=col); d.rectangle([x+110,hor-170,x+230,hor-90],fill=col)
    for k in range(9):                                                                       # derrick lattice
        y0=hor-90-k*28; w=70-k*5
        d.line([(x-w/2,y0),(x+w/2,y0-28)],fill=col,width=4); d.line([(x+w/2,y0),(x-w/2,y0-28)],fill=col,width=4)
    d.line([(x-38,hor-90),(x-8,hor-90-9*28)],fill=col,width=6); d.line([(x+38,hor-90),(x+8,hor-90-9*28)],fill=col,width=6)
    if fire:
        gl=Image.new("RGB",(W,H),(0,0,0)); g=ImageDraw.Draw(gl)
        fx,fy=x+10,hor-120
        for i in range(70):
            r=random.randint(25,90)*(1+(fy-(fy-i*5))/600); yy=fy-i*7-random.randint(0,20); xx=fx+random.randint(-30,30)+i*0.8
            c=(255,int(150-i*1.3),int(max(0,50-i)))
            g.ellipse([xx-r,yy-r,xx+r,yy+r],fill=c)
        gl=gl.filter(ImageFilter.GaussianBlur(22))
        im=ImageChops.add(im,gl.point(lambda v:int(v*0.8))); im=ImageChops.add(im,gl.filter(ImageFilter.GaussianBlur(60)).point(lambda v:int(v*0.35)))
        refl=Image.new("RGB",(W,H)); rd=ImageDraw.Draw(refl)
        for i in range(30): rd.ellipse([fx-120+i*3,hor+10+i*8,fx+120-i*3,hor+22+i*8],fill=(70,28,6))
        im=ImageChops.add(im,refl.filter(ImageFilter.GaussianBlur(10)))
    return im

def blueprint(im):
    g=im.convert("L"); hp=ImageChops.difference(g.filter(ImageFilter.GaussianBlur(1)),g.filter(ImageFilter.GaussianBlur(7)))
    e=hp.point(lambda v:255 if v>3 else 0)
    bp=Image.new("RGB",(W,H),NAVY); d=ImageDraw.Draw(bp)
    for gx in range(0,W,64): d.line([(gx,0),(gx,H)],fill=(20,34,54),width=1)
    for gy in range(0,H,64): d.line([(0,gy),(W,gy)],fill=(20,34,54),width=1)
    return Image.composite(Image.new("RGB",(W,H),CYAN),bp,e)

def seam_mask(x_top,x_bot):
    m=Image.new("L",(W,H),0); ImageDraw.Draw(m).polygon([(0,0),(x_top,0),(x_bot,H),(0,H)],fill=255); return m

def text_fit(d,txt,font_path,max_w,start):
    s=start
    while s>20:
        f=ImageFont.truetype(font_path,s)
        if d.textlength(txt,font=f)<=max_w: return f
        s-=4
    return ImageFont.truetype(font_path,20)

def make(out,seed,words,tag,ring,seam=(700,520),rig_x=560,extra=None):
    real=scene(seed,rig_x); real=Image.eval(real,lambda v:min(255,int(v*1.08)))
    bp=blueprint(real)
    m=seam_mask(*seam); im=Image.composite(real,bp,m)
    # darken lower-left for text legibility
    sh=Image.new("L",(W,H),0); sd=ImageDraw.Draw(sh)
    for i in range(300): sd.rectangle([0,H-300+i,W,H-300+i+1],fill=int(215*(i/300)**1.4))
    im=Image.composite(Image.new("RGB",(W,H),NAVY),im,sh)
    d=ImageDraw.Draw(im,"RGBA")
    # seam line
    d.line([(seam[0],0),(seam[1],H)],fill=PAPER,width=5)
    # failure ring on the seam
    t=ring[1]; cx=seam[0]+(seam[1]-seam[0])*t/H; cy=t; r=ring[0]
    d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=ORANGE,width=11)
    d.ellipse([cx-r-14,cy-r-14,cx+r+14,cy+r+14],outline=(255,106,26,90),width=4)
    # words (<=4), huge, on solid plate, bottom-left
    lines=words.split("|")
    fs=[text_fit(d,l,F,640,168 if len(lines)==2 else 150) for l in lines]
    th=sum(f.size for f in fs)*0.98; top=H-60-th
    d.rectangle([0,top-26,max(d.textlength(l,font=f) for l,f in zip(lines,fs))+90,H-34],fill=(11,18,32,235))
    d.rectangle([0,top-26,16,H-34],fill=ORANGE)
    y=top
    for l,f in zip(lines,fs):
        d.text((46,y-f.size*0.12),l,font=f,fill=PAPER); y+=f.size*0.98
    # measured-data tag, top-right (mono)
    ft=ImageFont.truetype(M,40); tw=d.textlength(tag,font=ft)
    d.rectangle([W-tw-84,28,W-28,98],fill=(11,18,32,245),outline=CYAN,width=3)
    d.text((W-tw-56,40),tag,font=ft,fill=CYAN)
    if extra: extra(im,d)
    im.save(out,"PNG")
    return im

def gauges(im,d):  # concept C: two gauge read-outs drawn on the blueprint half
    fb=ImageFont.truetype(F,120); fs=ImageFont.truetype(M,34)
    for (x,y,num,lab,c) in ((760,170,"1,400","DRILL PIPE  psi",ORANGE),(760,380,"0","KILL LINE  psi",CYAN)):
        d.rectangle([x-20,y-10,x+470,y+170],fill=(11,18,32,225),outline=c,width=4)
        d.text((x,y-4),num,font=fb,fill=c); d.text((x+4,y+128),lab,font=fs,fill=PAPER)

if __name__=="__main__":
    out=sys.argv[1]; nd=sys.argv[2] if len(sys.argv)>2 else None
    A=make(f"{out}/dwh-A-test-said-safe.png",1,"THE TEST|SAID “SAFE”","11 LOST · 20 APR 2010",(86,300),(720,540),800)
    B=make(f"{out}/dwh-B-5000-ft-down.png",2,"5,000 FT|DOWN","9:49 PM · 20 APR 2010",(70,215),(640,470),640)
    C=make(f"{out}/dwh-C-1400-vs-0.png",3,"1,400 vs 0","NEGATIVE-PRESSURE TEST",(70,250),(690,560),560,extra=gauges)
    print("contrast PAPER/NAVY %.1f CYAN/NAVY %.1f ORANGE/NAVY %.1f"%(contrast(PAPER,NAVY),contrast(CYAN,NAVY),contrast(ORANGE,NAVY)))
    # phone-size comparison: 168x94 of ours next to niche references (indices in nd)
    if nd:
        import os
        refs=[f for f in sorted(os.listdir(nd)) if f.endswith(".jpg")]
        sheet=Image.new("RGB",(168*3+40,94*2+30),(20,20,20)); dd=ImageDraw.Draw(sheet)
        ff=ImageFont.truetype(M,11)
        for i,(im,n) in enumerate(((A,"A"),(B,"B"),(C,"C"))):
            sheet.paste(im.resize((168,94),Image.LANCZOS),(10+i*(168+10),10)); dd.text((12+i*178,106-1),"ours "+n,font=ff,fill=PAPER) if False else None
        for i,f in enumerate(refs[:3]):
            sheet.paste(Image.open(f"{nd}/{f}").convert("RGB").resize((168,94),Image.LANCZOS),(10+i*(168+10),10+94+20))
        sheet.save(f"{out}/phone-preview-168x94.png")
