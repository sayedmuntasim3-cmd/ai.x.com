import assert from "node:assert/strict";
import { test } from "node:test";
import { freeBrainPool, healthDigest, PROVIDERS } from "./brain-pool.mjs";
import { memoryBucket, neuronMeter, NEURON_CAP, BRAIN_SHARE, textNeurons, imageNeurons } from "./neuron-meter.mjs";

/** Build an SSE body that Gemini's SSE parser will turn into the given text content. */
function geminiSse(textContent) {
  const body = JSON.stringify({
    candidates: [{ content: { parts: [{ text: textContent }], finishReason: "STOP" } }],
  });
  return `data: ${body}\n[DONE]`;
}

const groqOk = {
  choices: [{ message: { content: "groq" }, finish_reason: "stop" }],
  usage: {},
};

/** A fetch that maps each URL to a canned reply. */
function canned(plan) {
  return async (url) => {
    const r = plan[new URL(url).pathname] ?? plan["*"] ?? plan[url];
    if (!r) throw new Error(`no canned reply for ${url}`);
    const { status, body } = r;
    return new Response(body, { status });
  };
}

test("PROVIDERS lists the free providers and their limits", () => {
  assert.ok(PROVIDERS.length >= 7);
  const ids = new Map(PROVIDERS.map((p) => [p.id, p]));
  assert.ok(
    ids.has("groq") &&
      ids.has("gemini") &&
      ids.has("workers-ai") &&
      ids.has("cerebras") &&
      ids.has("mistral") &&
      ids.has("openrouter") &&
      ids.has("sambanova")
  );
  for (const p of PROVIDERS) {
    assert.ok(p.limits && p.date, `${p.id} must carry limits and date`);
  }
  assert.ok(
    PROVIDERS.every((p) => p.id !== "github"),
    "GitHub Models (retired 30 Jul 2026) is not in the pool"
  );
});

test("only the providers whose key/env is present are built", async () => {
  // No keys at all -> the pool exposes no provider models (call throws 503).
  {
    const pool = freeBrainPool({
      env: {},
      fetch: async () => new Response("{}", { status: 200 }),
    });
    assert.equal(pool.capabilities.vision, false);
    assert.equal(pool.capabilities.webSearch, false);
    assert.equal(pool.name, "zupona-free-brain-pool");
  }
  // Groq only.
  {
    const pool = freeBrainPool({
      env: { GROQ_API_KEY: "k" },
      fetch: async () => new Response(JSON.stringify(groqOk), { status: 200 }),
    });
    const r = await pool.call({
      stage: "s",
      system: [{ text: "s" }],
      messages: [{ role: "user", content: [{ text: "hi" }] }],
      maxTokens: 100,
      webSearch: false,
    });
    assert.equal(r.text, "groq");
  }
  // Gemini only.
  {
    const pool = freeBrainPool({
      env: { GEMINI_API_KEY: "k" },
      fetch: canned({ "*": { status: 200, body: geminiSse("gemini") } }),
    });
    const r = await pool.call({
      stage: "s",
      system: [{ text: "s" }],
      messages: [{ role: "user", content: [{ text: "hi" }] }],
      maxTokens: 100,
      webSearch: false,
    });
    assert.equal(r.text, "gemini");
    assert.equal(
      pool.capabilities.webSearch,
      true,
      "Gemini-only pool searches the web by default"
    );
  }
  // Workers AI only (ai binding, no provider keys).
  {
    const pool = freeBrainPool({
      env: {},
      meter: neuronMeter(memoryBucket()),
      ai: {
        run: async (_model, _params) => ({
          success: true,
          error: null,
          response: "workers-ai",
        }),
      },
      fetch: async () => new Response(JSON.stringify(groqOk), { status: 200 }),
    });
    const r = await pool.call({
      stage: "s",
      system: [{ text: "s" }],
      messages: [{ role: "user", content: [{ text: "hi" }] }],
      maxTokens: 100,
      webSearch: false,
    });
    assert.equal(r.text, "workers-ai");
  }
});

test("the pool picks a model by class: long first, fast second", async () => {
  let groqCalls = 0;
  const fetch = async (url) => {
    groqCalls++;
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({ env: { GROQ_API_KEY: "k" }, fetch });
  const r = await pool.call({
    stage: "long",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r.text, "groq");
  assert.ok(groqCalls >= 1);
});

test("on a 429 busy the pool falls to the next provider (one repair try per provider)", async () => {
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response("rate limit per minute", { status: 429 });
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse("gemini"), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    maxRetries: 1,
  });
  const r = await pool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r.text, "gemini", "Gemini answered after Groq was busy");
  assert.ok(groqCalls >= 1 && geminiCalls >= 1);
});

test("on a 429 used-up day the pool falls to the next provider", async () => {
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response(
        JSON.stringify({ error: { message: "Rainbow: requests per day (RPD) is used up" } }),
        { status: 429 }
      );
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse("gemini"), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    maxRetries: 1,
  });
  const r = await pool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r.text, "gemini", "Gemini answered after Groq's day was used up");
  assert.ok(groqCalls >= 1 && geminiCalls >= 1);
});

test("a 413 from the first provider fails over to the next (prompt too large for one, fits another)", async () => {
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response(
        JSON.stringify({ error: { message: "Request too large (over the limit)" } }),
        { status: 413 }
      );
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse("gemini"), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    maxRetries: 1,
  });
  const r = await pool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r.text, "gemini", "Gemini answered after Groq refused the prompt as too large");
  assert.ok(groqCalls >= 1 && geminiCalls >= 1);
});

test("a 413 with only one free provider stays a 413 (nothing to fall back to)", async () => {
  let calls = 0;
  const fetch = async () => {
    calls++;
    return new Response(
      JSON.stringify({ error: { message: "Request too large" } }),
      { status: 413 }
    );
  };
  const pool = freeBrainPool({ env: { GROQ_API_KEY: "k" }, fetch });
  try {
    await pool.call({
      stage: "s",
      system: [{ text: "s" }],
      messages: [{ role: "user", content: [{ text: "hi" }] }],
      maxTokens: 100,
      webSearch: false,
    });
    assert.fail("should have thrown");
  } catch (e) {
    assert.equal(e.status, 413);
    assert.ok(calls >= 1);
  }
});

test("the pool checks a JSON schema and repairs once on a mismatch (next provider that has the class)", async () => {
  // Groq returns non-JSON text -> the schema check fails -> the pool repairs to Gemini, whose reply is
  // valid JSON matching the schema -> the pool returns it.
  const schema = { type: "object", required: ["x"], properties: { x: { type: "number" } } };
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: "not json" } }], usage: {} }),
        { status: 200 }
      );
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse(JSON.stringify({ x: 3 })), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    maxRetries: 1,
  });
  const r = await pool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
    jsonSchema: schema,
  });
  assert.equal(
    r.text,
    JSON.stringify({ x: 3 }),
    "Gemini returned valid JSON matching the schema after Groq's non-JSON reply"
  );
  assert.ok(groqCalls >= 1 && geminiCalls >= 1);
});

test("GROQ_FALLBACK=off keeps Gemini out of the pool (Groq alone)", async () => {
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response(JSON.stringify(groqOk), { status: 200 });
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse("gemini"), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k", GROQ_FALLBACK: "off" },
    fetch,
    maxRetries: 1,
  });
  const r = await pool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r.text, "groq");
  assert.equal(geminiCalls, 0, "Gemini was excluded by GROQ_FALLBACK=off");
  assert.equal(pool.capabilities.webSearch, false, "Gemini excluded -> no web search");
});

test("preferProvider pins one provider (BRAIN=groq / BRAIN=gemini)", async () => {
  let groqCalls = 0;
  let geminiCalls = 0;
  const fetch = async (url) => {
    if (url.includes("api.groq.com")) {
      groqCalls++;
      return new Response(JSON.stringify(groqOk), { status: 200 });
    }
    if (url.includes("generativelanguage")) {
      geminiCalls++;
      return new Response(geminiSse("gemini"), { status: 200 });
    }
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  // BRAIN=groq: only Groq.
  const groqPool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    preferProvider: "groq",
    maxRetries: 1,
  });
  const r1 = await groqPool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r1.text, "groq");
  assert.ok(groqCalls >= 1 && geminiCalls === 0, "preferProvider=groq -> only Groq");
  // BRAIN=gemini: only Gemini (Groq skipped).
  groqCalls = 0;
  geminiCalls = 0;
  const geminiPool = freeBrainPool({
    env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" },
    fetch,
    preferProvider: "gemini",
    maxRetries: 1,
  });
  const r2 = await geminiPool.call({
    stage: "s",
    system: [{ text: "s" }],
    messages: [{ role: "user", content: [{ text: "hi" }] }],
    maxTokens: 100,
    webSearch: false,
  });
  assert.equal(r2.text, "gemini");
  assert.ok(geminiCalls >= 1 && groqCalls === 0, "preferProvider=gemini -> only Gemini");
});

test("healthDigest lists each provider that is on, with its limit and the date read", () => {
  const d = healthDigest({
    env: {
      GROQ_API_KEY: "k",
      GEMINI_API_KEY: "k",
      AI: "ai",
      CEREBRAS_API_KEY: "k",
      MISTRAL_API_KEY: "k",
      OPENROUTER_API_KEY: "k",
      SAMBANOVA_API_KEY: "k",
    },
    ai: "ai",
    accountId: "aid",
    accountToken: "tok",
  });
  const byId = new Map(d.providers.map((p) => [p.id, p]));
  assert.ok(byId.has("groq") && byId.has("gemini") && byId.has("workers-ai"));
  assert.ok(byId.has("cerebras") && byId.has("mistral") && byId.has("openrouter"));
  assert.ok(byId.has("sambanova"));
  for (const p of d.providers) {
    assert.ok(p.limit && p.date, `${p.id} must carry limit and date`);
    assert.ok(
      typeof p.free === "boolean" || p.free === "trial" || p.free === "uncertain",
      `${p.id}.free must be boolean|trial|uncertain`
    );
  }
  assert.ok(!byId.has("github"), "GitHub Models (retired) is not in the health digest");
  assert.ok(
    d.note.includes("retired") && d.note.includes("Cerebras") && d.note.includes("Mistral"),
    "the note flags the caveats"
  );
});

test("healthDigest omits providers whose key/env is missing", () => {
  const d = healthDigest({ env: { GROQ_API_KEY: "k" }, ai: undefined, accountId: undefined, accountToken: undefined });
  const ids = d.providers.map((p) => p.id);
  assert.deepEqual(ids, ["groq"], "only Groq is listed when it is the only one on");
});

test("the pool price is $0 so estimates stay free", () => {
  const pool = freeBrainPool({
    env: { GROQ_API_KEY: "k" },
    fetch: async () => new Response(JSON.stringify(groqOk), { status: 200 }),
  });
  assert.deepEqual(pool.price, {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
  });
});

test("a prompt over Groq's minute (7,214 tokens, the 3 Dec daily film) goes straight to the next provider even when the caller names a Groq model", async () => {
  /** @type {string[]} */
  const hit = [];
  const fetch = async (/** @type {string} */ url) => {
    hit.push(url);
    if (url.includes("generativelanguage")) return new Response(geminiSse("gemini"), { status: 200 });
    return new Response(JSON.stringify(groqOk), { status: 200 });
  };
  const pool = freeBrainPool({ env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" }, fetch, maxRetries: 1, preferProvider: "groq", preferModel: "openai/gpt-oss-120b" });
  const r = await pool.call({ stage: "daily-script", system: [{ text: "s" }], messages: [{ role: "user", content: [{ text: "x".repeat(27400) }] }], maxTokens: 2000, webSearch: false });
  assert.equal(r.text, "gemini");
  assert.ok(hit.every((u) => !u.includes("api.groq.com")), "Groq was never asked");
});

test("a prompt too big for Groq with every other provider busy answers busy (429), not a tooLarge the caller can never retry", async () => {
  const fetch = async (/** @type {string} */ url) => (url.includes("generativelanguage") ? new Response("RESOURCE_EXHAUSTED busy", { status: 429 }) : new Response("{}", { status: 200 }));
  const pool = freeBrainPool({ env: { GROQ_API_KEY: "k", GEMINI_API_KEY: "k" }, fetch, maxRetries: 1 });
  await assert.rejects(
    pool.call({ stage: "s", system: [{ text: "s" }], messages: [{ role: "user", content: [{ text: "x".repeat(27400) }] }], maxTokens: 2000, webSearch: false }),
    (/** @type {any} */ e) => e.status === 429 && !e.tooLarge,
  );
  const only = freeBrainPool({ env: { GROQ_API_KEY: "k" }, fetch, maxRetries: 1 });
  await assert.rejects(
    only.call({ stage: "s", system: [{ text: "s" }], messages: [{ role: "user", content: [{ text: "x".repeat(27400) }] }], maxTokens: 2000, webSearch: false }),
    (/** @type {any} */ e) => e.status === 413 && e.tooLarge === true,
  );
});

test("the own brain on Workers AI books Neurons, keeps to the free share and never runs without a meter", async () => {
  const req = { stage: "s", system: [{ text: "write" }], messages: [{ role: "user", content: [{ text: "x".repeat(7000) }] }], maxTokens: 2000 };
  let runs = 0;
  const ai = { run: async (model, body) => { runs += 1; return { choices: [{ message: { content: `ok ${model} ${body.max_tokens}` } }], usage: { prompt_tokens: 2000, completion_tokens: 500 } }; } };
  // No meter: refused before any run.
  const bare = freeBrainPool({ env: {}, ai, preferProvider: "workers-ai", strict: true });
  await assert.rejects(bare.call(req), /no Neuron meter/);
  assert.equal(runs, 0);
  // With a meter: the best model answers, its text is read from the OpenAI-style reply, the booking is settled to the measured size.
  const bucket = memoryBucket();
  const meter = neuronMeter(bucket);
  const pool = freeBrainPool({ env: {}, ai, meter, preferProvider: "workers-ai", strict: true });
  const r = await pool.call(req);
  assert.equal(r.text, "ok @cf/openai/gpt-oss-120b 2000");
  assert.equal((await meter.used()).brain, textNeurons("@cf/openai/gpt-oss-120b", 2000, 500));
  // The brain's share is full: refused, nothing runs, and strict means no other provider is tried.
  const day = new Date().toISOString().slice(0, 10);
  await bucket.put(`neurons/${day}/brain-old`, "", { customMetadata: { n: String(BRAIN_SHARE) } });
  const before = runs;
  await assert.rejects(pool.call(req), (e) => /free share is used/.test(e.message) && e.daily === true && e.ownSpent === true);
  assert.equal(runs, before);
});

test("the meter: caps can only go down, unknown models are refused, the day total includes drawings", async () => {
  assert.equal(neuronMeter(memoryBucket(), { cap: 50000 }).cap, NEURON_CAP);
  assert.equal(neuronMeter(memoryBucket(), { cap: 3000 }).cap, 3000);
  assert.ok(NEURON_CAP < 10000, "the cap stays under the free 10,000 a day");
  assert.equal(textNeurons("@cf/some/new-model", 10, 10), Infinity);
  assert.equal(imageNeurons("@cf/some/new-model", 1920, 1080), Infinity);
  assert.equal(imageNeurons("@cf/black-forest-labs/flux-2-klein-4b", 1920, 1080), Math.ceil(12 * 26.05));
  const bucket = memoryBucket();
  const meter = neuronMeter(bucket);
  const day = new Date().toISOString().slice(0, 10);
  await bucket.put(`neurons/${day}/draw-a`, "", { customMetadata: { n: "8000" } });
  const b = await meter.reserve(600, "brain");
  assert.equal(b.ok, false, "drawings and the brain share one day under the cap");
  await bucket.put(`neurons/1999-01-01/draw-z`, "", { customMetadata: { n: "9999" } });
  assert.equal((await meter.used()).total, 8000, "an older day does not count");
});
