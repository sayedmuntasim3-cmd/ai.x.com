# OpenCLIP eyes benchmark — 12 December 2026

## Result

Run: GitHub Actions run `48924668372`, job `150472107588`, workflow `.github/workflows/eyes-clip-bench.yml`.

| Measure | SmolVLM-500M baseline | OpenCLIP ViT-B/32 |
|---|---:|---:|
| Labelled pairs | 50 | 50 |
| Distinct pictures | 25 | 25 |
| Accuracy | 64% (32/50) | **92% (46/50)** |
| True-yes | 32% (8/25) | **88% (22/25)** |
| False-yes | 4% (1/25) | **4% (1/25)** |
| Precision of Yes | 88.9% (8/9) | **95.7% (22/23)** |
| Unread | 2 | 0 |
| Measurement time | 159 s (baseline log) | 14 s |

OpenCLIP was evaluated with **five-fold grouped cross-validation by image URL**. A picture's true and false phrase pairs always stayed in the same fold. Each fold selected its threshold only from the other four folds, with training false-yes capped at 5%, then evaluated on held-out images. The median selected threshold was **0.1802**.

## Interpretation

On this small labelled set, OpenCLIP improves true-yes by 56 percentage points while keeping false-yes at 4%. The 25 images each have a correct and an incorrect kind phrase; there are seven unique kind phrases across five documentary topic banks.

This is strong evidence to evaluate OpenCLIP as the production candidate, not proof that it is universally better. The set is small and narrow. The larger free local model comparison (SmolVLM2-2.2B or Qwen2-VL-2B) has **not** been run yet. The result also does not test historical identity or event-specific fact matching; it tests whether the picture fits a visual-kind phrase.

## Production decision

**No production eyes logic, threshold, release gate or picture rejection rule changed in this benchmark.** Keep the existing production path until:
1. a larger free local model is tested on the same grouped set (or a clearly documented CPU-memory limit is measured);
2. a second independent, held-out topic/image set confirms that false-yes stays at or below 5%;
3. the OpenCLIP threshold is reviewed against the real event-specific evidence and topic-bank rules.

The benchmark code and report are diagnostic only. The OpenCLIP score is not a substitute for source-page, licence, date, era or event-identity verification.
