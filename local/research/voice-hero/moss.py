#!/usr/bin/env python3
"""The contest's second designer: MOSS-VoiceGenerator (Apache-2.0), revisions pinned. Same personas and text as design.py.
  python3 moss.py <persona> <seeds, e.g. 100-109> <out folder>"""
import json, os, sys, time
from pathlib import Path
import soundfile as sf, torch
from huggingface_hub import snapshot_download
from transformers import AutoModel, AutoProcessor

torch.set_num_threads(os.cpu_count() or 4)
persona, seeds, out = sys.argv[1:4]
spec = json.loads(Path(__file__).with_name("personas.json").read_text())
a, b = map(int, seeds.split("-")); Path(out).mkdir(parents=True, exist_ok=True)
lm = snapshot_download("OpenMOSS-Team/MOSS-VoiceGenerator", revision="702ec467e43d4eb8c1ab48acc1de2f4c6455305c")
codec = snapshot_download("OpenMOSS-Team/MOSS-Audio-Tokenizer", revision="3cd226ba2947efa357ef453bcad111b6eafba782")
proc = AutoProcessor.from_pretrained(lm, trust_remote_code=True, normalize_inputs=True, codec_path=codec)
model = AutoModel.from_pretrained(lm, trust_remote_code=True, attn_implementation="sdpa", dtype=torch.bfloat16).eval()
n = b - a + 1
batch = proc([[proc.build_user_message(text=spec["text"], instruction=spec["personas"][persona] + spec["tail"])] for _ in range(n)], mode="generation")
torch.manual_seed(a); t = time.time()  # one batch: the random draws differ per row, so every row is its own voice
with torch.no_grad():
    o = model.generate(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"], max_new_tokens=450)
    print("generated", round(time.time() - t), "s", flush=True)
    for i, m in enumerate(proc.decode(o)):
        try:
            sf.write(f"{out}/{persona}-x{a + i}.wav", m.audio_codes_list[0].float().cpu().numpy().squeeze(), proc.model_config.sampling_rate)
        except Exception as e:
            print(persona, a + i, "FAILED", repr(e)[:300], flush=True)
print(persona, "done", round(time.time() - t), "s", flush=True)
