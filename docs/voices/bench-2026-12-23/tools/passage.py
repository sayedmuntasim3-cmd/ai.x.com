import re,sys
t=[p.strip() for p in re.split(r"\n\s*\n",open('/home/user/ai.x.com/docs/voices/v2/11-johnstown-flood-v2.txt').read()) if p.strip()][:4]
open(sys.argv[1],'w').write("\n\n".join(t))
