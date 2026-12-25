#!/usr/bin/env python3
"""Hears the documentary voice's takes back (faster-whisper) and scores each against its text.

Reads a JSON list of {"wav", "text"} and prints a JSON list of {"wer", "wrong"}: the word error rate and the number of wrong words. Number words and figures are left out on both
sides: "nineteen seventy-six" and "1976" are the same reading, and a formatting difference must not cost a new take.
  python3 render/documentary-voice-hear.py takes.json
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("hear", Path(__file__).with_name("narrator-hear.py"))
hear = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hear)
NUMBERS = set(hear.ONES) | set(hear.TENS) | {"hundred", "thousand", "million", "billion", "oh", "o'clock", "first", "second", "third", "fifth", "eighth", "ninth", "twelfth", "twentieth", "thirtieth"}


def compared(text):
    return [w for w in re.findall(r"[a-z']+", text.lower().replace("’", "'").replace("-", " ").replace("percent", "")) if w not in NUMBERS and not re.fullmatch(r"(st|nd|rd|th|\w+teenth)", w)]


def wrong(said, text):
    """How many words were heard wrong, missing or extra."""
    return hear.edit_distance(compared(said), compared(text))


def rate(said, text):
    return round(wrong(said, text) / max(1, len(compared(text))), 3)


if __name__ == "__main__":
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=4)
    out = []
    for t in json.load(open(sys.argv[1], encoding="utf-8")):
        segments, _ = model.transcribe(hear.samples(t["wav"]), language="en", beam_size=5)
        said = " ".join(s.text for s in segments)
        out.append({"wer": rate(said, t["text"]), "wrong": wrong(said, t["text"]), "heard": said.strip()})
    print(json.dumps(out))
