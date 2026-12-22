import { test } from "node:test";
import assert from "node:assert/strict";
import { foreignEvent } from "../src/topic-lock.mjs";
import { packSlugForNarration } from "../src/topic-packs.mjs";

const SHOOTOUTS = [
  "https://upload.wikimedia.org/wikipedia/commons/6/6a/Shootout_Breaks_Out_Inside_Liquor_Store_Between_LAPD_Cops_And_Suspect.webm?utm_source=commons.wikimedia.org",
  "https://upload.wikimedia.org/wikipedia/commons/5/5c/Bodycam_Footage_Captures_Shootout_Between_Bakersfield_Police_Officers_And_Suspect.webm",
  "https://upload.wikimedia.org/wikipedia/commons/7/77/Wild_Shootout_Between_Police_And_Suspect_in_front_of_Southern_California_In-N-Out.webm",
  "https://upload.wikimedia.org/wikipedia/commons/5/56/Police_Pursuit_Leads_to_Shootout_Between_LAPD_Officers_and_Armed_Suspect.webm",
];

test("police shootout and bodycam videos never reach a dam film (Teton run 50664149817)", () => {
  const line = "An earth dam is a giant, carefully packed pile of dirt. Warnings spread by sheriff's deputies driving the roads.";
  for (const url of SHOOTOUTS) assert.equal(foreignEvent({ url }, `${line} Teton Dam`).foreign, true, url);
  assert.equal(foreignEvent({ title: "Teton Dam failure 1976", url: "https://x/Teton_Dam.webm" }, line).foreign, false);
  assert.equal(foreignEvent({ title: "Minecraft dam build gameplay" }, line).foreign, true);
  assert.equal(foreignEvent({ title: "Dashcam video of the I-35W bridge collapse" }, "the bridge fell").foreign, false);
});

test("a film that talks about the event keeps its footage", () => {
  assert.equal(foreignEvent({ url: SHOOTOUTS[0] }, "Police opened fire on the suspect inside the store.").foreign, false);
  assert.equal(foreignEvent({ title: "Airstrike on the dam, combat footage" }, "The army bombed the dam during the war.").foreign, false);
});

test("the topic pack a narration is about is found only when it clearly stands out", () => {
  const slugs = ["teton-dam", "johnstown-flood", "1975-banqiao-dam-failure", "st-francis-dam"];
  const teton = "The Teton Dam was built in Idaho. The Teton Dam failed on June 5, 1976. The Teton Dam was never rebuilt. Unlike the St Francis Dam, it gave warning.";
  assert.equal(packSlugForNarration(teton, slugs), "teton-dam");
  assert.equal(packSlugForNarration("A dam failed somewhere. Water came. The town flooded and people ran.", slugs), null);
  assert.equal(packSlugForNarration("The Teton Dam and the St Francis Dam, the St Francis Dam and the Teton Dam, the Teton Dam, the St Francis Dam.", slugs), null);
});
