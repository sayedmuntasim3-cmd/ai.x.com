import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { freeModels, pickFreeModel, pickLiveFreeModel } from "../src/openrouter-models.mjs";

describe("openrouter-models", () => {
  it("freeModels keeps only zero-priced models", () => {
    const models = [
      { id: "a", pricing: { prompt: "0", completion: "0" } },
      { id: "b", pricing: { prompt: "0.001", completion: "0" } },
      { id: "c", pricing: { prompt: "0", completion: "0.002" } },
      { id: "d" },
    ];
    const free = freeModels(models);
    assert.equal(free.length, 1);
    assert.equal(free[0].id, "a");
  });

  it("pickFreeModel prefers a hint", () => {
    const models = [
      { id: "x/free-a", pricing: { prompt: "0", completion: "0" } },
      { id: "y/free-b", pricing: { prompt: "0", completion: "0" } },
    ];
    assert.equal(pickFreeModel(models, { prefer: ["b"] }), "y/free-b");
  });

  it("pickFreeModel returns null when no free model", () => {
    assert.equal(pickFreeModel([{ id: "a", pricing: { prompt: "0.001", completion: "0" } }]), null);
  });

  it("pickLiveFreeModel uses injected fetch", async () => {
    const fakeFetch = async () => ({
      ok: true,
      json: async () => ({ data: [{ id: "m1", pricing: { prompt: "0", completion: "0" } }] }),
    });
    const r = await pickLiveFreeModel({ fetch: fakeFetch });
    assert.equal(r.ok, true);
    assert.equal(r.slug, "m1");
    assert.equal(r.freeCount, 1);
  });

  it("pickLiveFreeModel reports HTTP failure", async () => {
    const fakeFetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
    const r = await pickLiveFreeModel({ fetch: fakeFetch });
    assert.equal(r.ok, false);
    assert.equal(r.slug, null);
  });
});
