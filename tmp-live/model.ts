export async function ovh(input: { system: string; messages: { role: string; content: string }[] }) {
  if (process.env.FAKE_MODEL) return input.system.startsWith("You write German e-mails") ? JSON.stringify({ german: "Sehr geehrte Damen und Herren,\n[Kundennummer / клиентски номер]\nMit freundlichen Grüßen\n[Name]", bulgarian: "x", subject: "Test" }) : "За да напиша имейла:\n1. Номер\n2. Дата"
  const token = process.env.OVH_AI_ENDPOINTS_ACCESS_TOKEN
  if (!token) throw new Error("no key")
  for (let i = 0; i < 4; i++) {
    const r = await fetch("https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ model: "Qwen3.8-27B", temperature: 0.2, max_tokens: 6000, messages: [{ role: "system", content: input.system }, ...input.messages] }), signal: AbortSignal.timeout(90_000) }).catch(() => null)
    if (r?.ok) { const p = await r.json(); const t = p.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/gi, "").trim(); if (t) return t as string }
    else process.stdout.write(`ovh status ${r?.status ?? "network"}\n`)
    await new Promise((x) => setTimeout(x, 5000))
  }
  throw new Error("no answer")
}
