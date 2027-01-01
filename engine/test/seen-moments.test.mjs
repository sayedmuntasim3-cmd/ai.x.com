import test from "node:test";
import assert from "node:assert/strict";
import { momentSources } from "../src/moments.mjs";

test("a press briefing does not take a film slot from the event's own footage", () => {
  const film = (title, width) => ({ title, url: `https://images-assets.nasa.gov/${encodeURIComponent(title)}.mp4`, kind: "video", width });
  const found = [film("Teton Dam press briefing", 1920), film("The Teton Dam collapsing", 640)];
  assert.equal(momentSources(found, { topic: "Teton Dam", films: 1 }).films[0]?.title, "The Teton Dam collapsing");
});
