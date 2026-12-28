# pace.sh <dir> <words> -> joins takes with 0.55 s gaps like the film and prints overall wpm
d=$1; w=$2; sr=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 $d/P001.wav)
ffmpeg -v error -y -f lavfi -i anullsrc=r=$sr:cl=mono -t 0.55 $d/gap.wav; : > $d/l.txt
for f in $(ls $d/P*.wav | grep -v master); do echo "file '$PWD/$f'" >> $d/l.txt; echo "file '$PWD/$d/gap.wav'" >> $d/l.txt; done
ffmpeg -v error -y -f concat -safe 0 -i $d/l.txt -af silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse $d/all.wav
s=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $d/all.wav); python3 -c "print(round($w*60/$s,1))"
