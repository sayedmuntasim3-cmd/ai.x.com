/**
 * One real GitHub Models call, logged in full, to settle which endpoint and token the eyes may use.
 *   GITHUB_TOKEN=... node worker/github-models-probe.mjs [picture.jpg]
 * Prints the catalog status, the chat status, the first bytes of each body and the parsed answer. Always exits 0
 * (the film never depends on it); the log is the proof.
 */
import { readFileSync } from "node:fs";
import { parseChatReply } from "./vision-pool.mjs";

const token = process.env.GITHUB_TOKEN ?? "";
const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "content-type": "application/json" };
const shown = (t) => JSON.stringify(String(t).slice(0, 160));

try {
  const cat = await fetch("https://models.github.ai/catalog/models", { headers });
  const text = await cat.text();
  console.log(`catalog: HTTP ${cat.status} content-type=${cat.headers.get("content-type")} body=${shown(text)}`);
} catch (e) { console.log(`catalog: ${e.message}`); }

const image = process.argv[2] ? `data:image/jpeg;base64,${readFileSync(process.argv[2]).toString("base64")}` : null;
for (const model of ["openai/gpt-4.1-mini", "openai/gpt-4o-mini", "meta/llama-3.2-11b-vision-instruct"]) {
  try {
    const content = [{ type: "text", text: "Describe this picture in one short sentence." }, ...(image ? [{ type: "image_url", image_url: { url: image } }] : [])];
    const res = await fetch("https://models.github.ai/inference/chat/completions", { method: "POST", headers, body: JSON.stringify({ model, max_tokens: 60, temperature: 0, messages: [{ role: "user", content }] }) });
    const text = await res.text();
    console.log(`chat ${model}: HTTP ${res.status} body=${shown(text)}`);
    if (res.ok) console.log(`chat ${model}: ANSWER ${shown(parseChatReply(text, "GitHub Models"))}`);
  } catch (e) { console.log(`chat ${model}: ${e.message}`); }
}
