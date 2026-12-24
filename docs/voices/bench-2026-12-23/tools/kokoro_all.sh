export S=/tmp/vb R=/home/user/ai.x.com OMP_NUM_THREADS=1; cd $R
node render/text-voice.mjs --in $S/bench/passage.txt --out $S/bench/script.json
one(){ id=$1; st=$2; n=$id${st:+_$st}; d=$S/bench/k/$n; mkdir -p $d; node $R/render/daily-voice.mjs --run $d --script $S/bench/script.json --out $d/n.mp3 --narrator zupona-narrator-$id ${st:+--style $st} --python $S/venv/bin/python --models $S/models/kokoro --workers 1 > $d/log 2>&1 && ffmpeg -nostdin -loglevel error -y -i $d/n.mp3 -af loudnorm=I=-16:TP=-1.5:LRA=11 -ac 1 -ar 44100 $S/bench/k_$n.wav; echo $n $(tail -1 $d/log); }
export -f one
printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'one $(echo {} | tr , " ")'
