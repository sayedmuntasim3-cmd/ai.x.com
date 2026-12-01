#!/usr/bin/env python3
"""How many words a listener (a speech-to-text model) would mishear in a narrator sample.

The objective half of the blind test: a voice that sounds warm but loses a word is not a documentary
narrator. faster-whisper small.en hears the sample back and its words are compared with the script;
the score is the word error rate (substitutions + deletions + insertions over the words written).
Text is normalised the way a captioner writes it (lower case, no punctuation, numbers spelled as the
script spells them), and every differing word is listed, so a high score can be read, not trusted.

  python3 render/narrator-hear.py <audio> <script.txt|--text "words"> [--model small.en]
prints one JSON line: {"wer": 0.043, "words": 92, "errors": 4, "diff": [["said", "gone"], ...]}
"""
import json
import re
import subprocess
import sys
import tempfile


def samples(audio):
    """The sample as a 16 kHz mono float array: ffmpeg decodes whatever the file is, so the scorer
    never depends on a media library's version (a PyAV mismatch is a scoring-machine problem, not a
    narrator problem)."""
    import numpy as np
    import soundfile as sf
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav = tmp.name
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", audio, "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], check=True)
    data, _ = sf.read(wav, dtype="float32")
    return np.asarray(data, dtype="float32")


def words(text):
    """The words a captioner writes, normalised the way the script speaks them: a figure is a word
    ("1979" and "nineteen seventy nine" are the same reading), a clock time is two figures, and a
    thousands comma is not a word. Without this, every numeral counted as a misheard word and the
    score measured formatting instead of the voice."""
    text = re.sub(r"(\d{1,2}):(\d{2})", lambda m: f" {spoken(int(m.group(1)))} {spoken(int(m.group(2)))} ", text)
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text)
    text = re.sub(r"\d+", lambda m: f" {spoken(int(m.group(0)))} ", text)
    return re.findall(r"[a-z0-9']+", text.lower())


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def spoken(n):
    """An integer as a narrator says it (up to millions), so digits and words compare as one reading."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f" {ONES[n % 10]}" if n % 10 else "")
    if n < 1000:
        return f"{ONES[n // 100]} hundred" + (f" {spoken(n % 100)}" if n % 100 else "")
    if n < 1000000:
        return f"{spoken(n // 1000)} thousand" + (f" {spoken(n % 1000)}" if n % 1000 else "")
    return f"{spoken(n // 1000000)} million" + (f" {spoken(n % 1000000)}" if n % 1000000 else "")


def edit_distance(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, y in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y))
        prev = cur
    return prev[-1]


def align(a, b):
    """Word-level differences, as [heard, written] pairs, for the words that do not line up."""
    diff, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            i, j = i + 1, j + 1
        elif i + 1 < len(a) and a[i + 1] == b[j]:
            diff.append([a[i], ""]); i += 1
        elif j + 1 < len(b) and a[i] == b[j + 1]:
            diff.append(["", b[j]]); j += 1
        else:
            diff.append([a[i], b[j]]); i, j = i + 1, j + 1
    diff += [[a[k], ""] for k in range(i, len(a))] + [["", b[k]] for k in range(j, len(b))]
    return diff


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    audio = sys.argv[1]
    script = sys.argv[3] if sys.argv[2] == "--text" else open(sys.argv[2], encoding="utf-8").read()
    model = sys.argv[sys.argv.index("--model") + 1] if "--model" in sys.argv else "small.en"
    from faster_whisper import WhisperModel
    got = WhisperModel(model, device="cpu", compute_type="int8").transcribe(samples(audio), language="en", beam_size=5)[0]
    heard = words(" ".join(seg.text for seg in got))
    written = words(script)
    errors = edit_distance(heard, written)
    print(json.dumps({"wer": round(errors / max(1, len(written)), 4), "words": len(written), "errors": errors, "heard": " ".join(heard[:400]), "diff": align(heard, written)}))


if __name__ == "__main__":
    main()
