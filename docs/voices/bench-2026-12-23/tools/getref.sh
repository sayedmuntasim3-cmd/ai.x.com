# name|start|dur : stream only the audio of a public-domain USCSB video
cd /tmp/vb/ref
get(){ IFS='|' read -r tag id <<<"$1"; url=$(python3 - "$id" <<'P'
import json,sys,urllib.parse,urllib.request
d=json.load(urllib.request.urlopen('https://archive.org/metadata/uscsb-video-archive-september-2025'))
c=[f for f in d['files'] if '['+sys.argv[1]+']' in f['name'] and f['name'].endswith(('.webm','.mkv','.mp4'))]
c.sort(key=lambda f:int(f['size'])); print('https://archive.org/download/uscsb-video-archive-september-2025/'+urllib.parse.quote(c[0]['name']))
P
); curl -sL --retry 3 -o $tag.vid "$url" && ffmpeg -loglevel error -y -i $tag.vid -vn -ac 1 -ar 44100 -t 420 $tag.wav && rm $tag.vid; ls -la $tag.wav | awk '{print $5,$9}'; }
export -f get
printf '%s\n' 'csb_anatomy|XuJtdQOU_Z4' 'csb_westtexas|pdDuHxwD5R4' 'csb_oklahoma|1zDcsjHyxr8' 'csb_fillingblind|41QMaJqxqIo' 'csb_biolab|sqqIxWlCfd0' 'csb_t2runaway|C561PCq5E1g' 'csb_imperialsugar|Jg7mLSG-Yws' 'csb_deepwater|FCVCOWejlag' 'csb_wacker|CcMnf86n8_U' 'csb_lyondell|hxkRjkuFQBw' 'csb_watson|CFVUSDzHL8A' | xargs -P 6 -d '\n' -I{} bash -c 'get "{}"'
