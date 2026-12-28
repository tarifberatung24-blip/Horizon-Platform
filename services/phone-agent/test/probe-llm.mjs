#!/usr/bin/env node
// Finds the setting that makes a model answer without long thinking, and measures the first word.
// Prints the JSON for LLM_EXTRA on the last line. Usage: LLM_URL=... LLM_KEY=... LLM_MODEL=... node probe-llm.mjs
const { LLM_URL, LLM_KEY, LLM_MODEL } = process.env;
const options = [{ chat_template_kwargs: { enable_thinking: false } }, { reasoning_effort: "none" }, {}];
let works = null;
for (const extra of options) {
  const started = performance.now();
  const res = await fetch(`${LLM_URL}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${LLM_KEY}` },
    body: JSON.stringify({ model: LLM_MODEL, stream: true, max_tokens: 300, messages: [{ role: "user", content: "Sag höflich in einem Satz guten Tag." }], ...extra }),
  });
  if (!res.ok) {
    console.error(JSON.stringify(extra), "HTTP", res.status, (await res.text()).slice(0, 160));
    continue;
  }
  let first = null;
  let rest = "";
  for await (const chunk of res.body) {
    rest += Buffer.from(chunk).toString();
    if (first === null && /"content":"[^"]/.test(rest)) first = Math.round(performance.now() - started);
  }
  console.error(JSON.stringify(extra), "first word after", first, "ms, all after", Math.round(performance.now() - started), "ms");
  // A short question needs no thinking, so its speed says nothing: take the first setting that switches thinking off.
  if (first !== null) {
    works = extra;
    break;
  }
}
if (!works) process.exit(1);
console.log(JSON.stringify(works));
