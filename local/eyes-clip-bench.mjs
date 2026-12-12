#!/usr/bin/env node
/**
 * Compare OpenCLIP image/text similarity on the same labelled image-kind pairs used by Box 2.
 *
 * The split is grouped by image URL: both the correct and incorrect phrase for an image always live in
 * the same fold. Each fold learns a threshold on the other images, constrained to <=5% false-yes, then
 * evaluates only on unseen images. This avoids leaking the same image into both threshold selection
 * and evaluation.
 *
 *   node local/eyes-clip-bench.mjs [--pairs docs/research/data/eyes-pairs.json]
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const pct = (n, d) => d ? Math.round((1000 * n) / d) / 10 : null;

/** The strongest threshold whose training false-yes rate stays under the supplied cap. */
export function fitThreshold(rows, maxFalseRate = 0.05) {
  const valid = rows.filter((r) => Number.isFinite(r.score));
  const positives = valid.filter((r) => r.truth === true);
  const negatives = valid.filter((r) => r.truth === false);
  if (!valid.length || !negatives.length) return { threshold: null, train: measure(rows, () => false), allowedFalse: 0 };

  const allowedFalse = Math.floor(negatives.length * maxFalseRate + 1e-9);
  const values = [...new Set(valid.map((r) => Number(r.score)))].sort((a, b) => a - b);
  const candidates = [...values, values[values.length - 1] + 1e-6];
  let best = null;
  for (const threshold of candidates) {
    const tp = positives.filter((r) => r.score >= threshold).length;
    const fp = negatives.filter((r) => r.score >= threshold).length;
    if (fp > allowedFalse) continue;
    if (!best || tp > best.tp || (tp === best.tp && fp < best.fp) || (tp === best.tp && fp === best.fp && threshold > best.threshold)) {
      best = { threshold, tp, fp };
    }
  }
  const chosen = best ?? { threshold: values[values.length - 1] + 1e-6, tp: 0, fp: 0 };
  return {
    threshold: chosen.threshold,
    allowedFalse,
    train: measure(valid, (r) => r.score >= chosen.threshold),
  };
}

/** Percentages count unread images conservatively as not accepted, and report them separately. */
export function measure(rows, predict) {
  const positives = rows.filter((r) => r.truth === true);
  const negatives = rows.filter((r) => r.truth === false);
  const accepted = rows.filter((r) => predict(r));
  const tp = accepted.filter((r) => r.truth === true).length;
  const fp = accepted.filter((r) => r.truth === false).length;
  // A negative pair is a true negative only when its image was actually embedded and scored.
  // Unread pairs are conservatively incorrect for accuracy, matching the original SmolVLM bench.
  const tn = negatives.filter((r) => Number.isFinite(r.score) && !predict(r)).length;
  const fn = positives.length - tp;
  return {
    pairs: rows.length,
    positives: positives.length,
    negatives: negatives.length,
    unread: rows.filter((r) => !Number.isFinite(r.score)).length,
    accuracyPct: pct(tp + tn, rows.length),
    trueYesPct: pct(tp, positives.length),
    falseYesPct: pct(fp, negatives.length),
    precisionPct: pct(tp, tp + fp),
    trueYes: tp,
    falseYes: fp,
  };
}

/** Assign every pair for one picture to the same deterministic fold. */
export function assignImageFolds(rows, folds = 5) {
  const urls = [...new Set(rows.map((r) => String(r.imageUrl ?? "")))].sort();
  if (urls.some((u) => !u) || urls.length < folds) throw new Error(`Need at least ${folds} distinct, non-empty image URLs.`);
  const assignment = new Map(urls.map((url, i) => [url, i % folds]));
  return rows.map((r) => ({ ...r, fold: assignment.get(String(r.imageUrl)) }));
}

/** Grouped out-of-fold predictions: no image is used to choose the threshold that judges itself. */
export function crossValidate(rows, { folds = 5, maxFalseRate = 0.05 } = {}) {
  const assigned = assignImageFolds(rows, folds);
  const outOfFold = [];
  const foldReports = [];
  for (let fold = 0; fold < folds; fold += 1) {
    const train = assigned.filter((r) => r.fold !== fold);
    const test = assigned.filter((r) => r.fold === fold);
    const selected = fitThreshold(train, maxFalseRate);
    const tested = test.map((r) => ({
      ...r,
      threshold: selected.threshold,
      predictedYes: Number.isFinite(r.score) && Number.isFinite(selected.threshold) && r.score >= selected.threshold,
    }));
    outOfFold.push(...tested);
    foldReports.push({
      fold,
      trainPairs: train.length,
      testPairs: test.length,
      threshold: selected.threshold,
      train: selected.train,
      test: measure(tested, (r) => r.predictedYes),
    });
  }
  const thresholds = foldReports.map((r) => r.threshold).filter(Number.isFinite).sort((a, b) => a - b);
  const proposedThreshold = thresholds.length ? thresholds[Math.floor(thresholds.length / 2)] : null;
  return {
    folds,
    groupedBy: "imageUrl",
    maxFalseRatePct: Math.round(maxFalseRate * 1000) / 10,
    outOfFold: measure(outOfFold, (r) => r.predictedYes),
    proposedThresholdMedian: proposedThreshold,
    foldReports,
    rows: outOfFold,
  };
}

/** @param {string[]} argv */
export async function main(argv = process.argv.slice(2)) {
  const arg = (key, fallback) => {
    const i = argv.indexOf(key);
    return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : fallback;
  };
  const pairsPath = arg("--pairs", "docs/research/data/eyes-pairs.json");
  const outPath = arg("--out", "run/eyes-clip-bench.json");
  const python = arg("--python", process.env.ZUPONA_RANK_PYTHON ?? "python3");
  const cache = arg("--cache", join(homedir(), ".cache/zupona/asset-rank"));
  const budgetSeconds = Number(arg("--budget-seconds", "1200"));
  const fetchBudgetSeconds = Number(arg("--fetch-budget-seconds", "240"));
  const folds = Number(arg("--folds", "5"));
  const maxFalseRate = Number(arg("--max-false-rate", "0.05"));

  const pairs = JSON.parse(await readFile(pairsPath, "utf8"));
  if (!Array.isArray(pairs) || !pairs.length) throw new Error("The labelled-pair file is empty or not an array.");
  for (const [i, p] of pairs.entries()) {
    if (!p.imageUrl || typeof p.kindPhrase !== "string" || typeof p.truth !== "boolean") throw new Error(`Pair ${i} is missing imageUrl, kindPhrase or boolean truth.`);
  }
  const urls = [...new Set(pairs.map((p) => p.imageUrl))].sort();
  const texts = [...new Set(pairs.map((p) => p.kindPhrase))];
  const imageIds = new Map(urls.map((url, i) => [url, `image-${i}`]));
  const textIds = new Map(texts.map((phrase, i) => [phrase, i]));

  const dir = await mkdtemp(join(tmpdir(), "zupona-eyes-clip-"));
  try {
    const requestPath = join(dir, "request.json");
    const answerPath = join(dir, "answer.json");
    const rankScript = fileURLToPath(new URL("../render/asset-rank/rank.py", import.meta.url));
    const request = {
      texts,
      images: urls.map((url) => ({ id: imageIds.get(url), url })),
      cache,
      fetch_workers: 12,
      fetch_budget_seconds: fetchBudgetSeconds,
      budget_seconds: budgetSeconds,
      embed_batch: 32,
    };
    await writeFile(requestPath, JSON.stringify(request));
    console.log(`OpenCLIP: ${pairs.length} labelled pairs, ${urls.length} distinct pictures, ${texts.length} unique kind phrases.`);
    const started = Date.now();
    await run(python, [rankScript, "score", requestPath, answerPath], {
      timeout: (budgetSeconds + fetchBudgetSeconds + 240) * 1000,
      maxBuffer: 1 << 26,
    });
    const answer = JSON.parse(await readFile(answerPath, "utf8"));
    const rows = pairs.map((p, i) => {
      const imageId = imageIds.get(p.imageUrl);
      const textIndex = textIds.get(p.kindPhrase);
      const ok = answer.images?.[imageId]?.ok === true;
      const score = ok && Number.isFinite(answer.sim?.[imageId]?.[textIndex]) ? answer.sim[imageId][textIndex] : null;
      return { id: `pair-${i}`, imageUrl: p.imageUrl, kindPhrase: p.kindPhrase, truth: p.truth, score };
    });
    const cv = crossValidate(rows, { folds, maxFalseRate });
    const result = {
      model: answer.model,
      seconds: Math.round((Date.now() - started) / 1000),
      images: urls.length,
      texts: texts.length,
      clip: {
        ...cv.outOfFold,
        thresholdSelection: "5-fold grouped cross-validation; training false-yes capped at the configured maximum",
        folds: cv.foldReports,
        proposedThresholdMedian: cv.proposedThresholdMedian,
      },
      rows: cv.rows,
      rankTimings: answer.timings ?? null,
    };
    await mkdir(dirname(resolve(outPath)), { recursive: true });
    await writeFile(outPath, JSON.stringify(result, null, 1));
    for (const row of result.rows) {
      console.log(`${row.predictedYes ? "YES " : "NO  "} truth=${row.truth} score=${row.score ?? "unread"} threshold=${row.threshold ?? "n/a"} | ${row.kindPhrase} | ${row.imageUrl.split("/").slice(-3).join("/")}`);
    }
    console.log(`OpenCLIP grouped CV: accuracy ${cv.outOfFold.accuracyPct}%, true-yes ${cv.outOfFold.trueYesPct}%, false-yes ${cv.outOfFold.falseYesPct}%, precision ${cv.outOfFold.precisionPct}%, unread ${cv.outOfFold.unread}; median threshold ${cv.proposedThresholdMedian}; ${result.seconds}s.`);
    return result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
