import re
M={'johnstown':'24-johnstown-flood','stfrancis':'25-st-francis-dam','teton':'23-teton-dam','oldriver':'22-old-river-control','deepwater':'26-deepwater-horizon'}
import subprocess
n=lambda s:re.sub(r'[^a-z0-9]+',' ',s.lower()).strip()
for k,v in M.items():
    t=n(subprocess.run(['git','-C','/home/user/ai.x.com','show',f'origin/main:docs/voices/v5/{v}-v5.txt'],capture_output=True,text=True).stdout)
    sec='';c={}
    for i,l in enumerate(open(k+'.txt')):
        l=l.strip()
        if l.startswith('#'): sec=l;c[sec]=0;continue
        c[sec]+=1;q,s=l.split(' :: ',1)
        if n(q) not in t: print(k,i+1,sec,q)
        if sec=='#CLIP' and s.count('|')!=2: print('beats',k,i+1)
    print(k,c)
