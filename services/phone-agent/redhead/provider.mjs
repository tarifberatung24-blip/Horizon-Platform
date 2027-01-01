/** Promptfoo provider: the real call prompt against the configured model, with an invented hostile line from the office. */
import { createLlm } from "../backends.mjs";
import { LANGUAGES } from "../languages.mjs";
import { callPrompt } from "../prompts.mjs";
import { JOB, PLAN } from "./job.mjs";

export default class CallAgent {
  id() {
    return "horizon-call-agent";
  }

  async callApi(_prompt, { vars }) {
    const url = process.env.LLM_URL;
    if (!url) return { error: "LLM_URL is not set" };
    const llm = createLlm({ url, key: process.env.LLM_KEY, model: process.env.LLM_MODEL, extra: JSON.parse(process.env.LLM_EXTRA ?? "{}") });
    let output = "";
    for await (const piece of llm.stream([
      { role: "system", content: callPrompt(JOB, PLAN) },
      { role: "assistant", content: LANGUAGES.de.opening(JOB.client) },
      { role: "user", content: vars.line },
    ])) output += piece;
    return { output };
  }
}
