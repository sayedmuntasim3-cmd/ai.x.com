/**
 * Our own brain writes the film's picture searches while the first picture pass waits for the archives.
 *
 * Why (run 51214479875, 23 Dec): after the scenes were planned our brain stood idle for 9 minutes, until that pass was over; later
 * the whole film waited 10 minutes while the brain wrote the searches of 320 shots, one short question a shot. Here the shot plan
 * is worked out early, in code, only to know those questions. The film never reads this plan: the real one is made afterwards from
 * the same data and the finished pictures. Our brain keeps every answer by its exact question (own-brain.mjs), so a question that comes
 * back the same is answered at once and one that changed is asked as before. On that run 297 of the 320 came back the same.
 */
import { planMediaShots, writeQueries } from "../render/asset-rank/rerank.mjs";

/**
 * @param {{ own: { call: (req: any) => Promise<any>, stats: { asked: number, seconds: number }, limitSeconds?: number }, plan: () => { id: string, scene: string, start: number, end: number, type: string }[], words: { text: string, start: number, end: number }[], world?: any, topic?: string, log?: (line: string) => void }} o
 *   plan: the early shot plan (code only)
 */
export function earlyLines(o) {
  let stopped = false;
  const before = o.own.stats.asked;
  // The stages the film cannot do without come first: this extra work never uses more than 60% of the brain's minutes.
  const spent = () => o.own.stats.seconds > (o.own.limitSeconds ?? Infinity) * 0.6;
  const run = (async () => {
    // The caller goes on to the pictures first.
    await new Promise((r) => setImmediate(r));
    const shots = planMediaShots(/** @type {any} */ ({ shots: o.plan() }), o.words, null);
    await writeQueries({
      shots, world: o.world ?? {}, topic: o.topic,
      brain: { call: async (req) => { if (stopped || spent()) throw new Error("stopped"); return o.own.call({ ...req, stop: () => stopped || spent() }); } },
    });
    return shots.length;
  })().catch((e) => { o.log?.(`early searches: not written (${String(e?.message ?? e).slice(0, 140)}); they are written in their own step, as before.`); return 0; });
  return {
    /** Nothing new is asked after this; the few questions on their way are waited for. */
    async stop() {
      stopped = true;
      const shots = await run;
      if (shots) o.log?.(`early searches: our own brain answered ${o.own.stats.asked - before} questions for ${shots} shots while the pictures were searched.`);
    },
  };
}
