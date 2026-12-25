import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { cvAiConfigured, polishCvWithAi } from "./cv-ai"
import { emptyCv, emptyJob, type CvData } from "./cv"

const input: CvData = {
  ...emptyCv(),
  name: "Ivan Petrov",
  email: "ivan@example.com",
  goal: "заварчик",
  jobs: [{ ...emptyJob(), role: "заварчик", employer: "Metal OOD", from: "2015", to: "2023", tasks: "MAG заваряване" }],
}

function answer(body: unknown) {
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }), { status: 200 })
}

describe("polishCvWithAi", () => {
  beforeEach(() => {
    vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "test-token")
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("is off without the OVH key", async () => {
    vi.stubEnv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "")
    expect(cvAiConfigured()).toBe(false)
    expect(await polishCvWithAi(input)).toBeNull()
  })

  it("keeps the person's facts and takes only wording from the AI", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      answer({
        ...input,
        name: "Hacked Name",
        email: "evil@example.com",
        goal: "Schweißer",
        jobs: [{ ...input.jobs[0], role: "Schweißer", employer: "Invented GmbH", from: "1999", tasks: "MAG-Schweißen" }],
      }),
    )
    const out = await polishCvWithAi(input)
    expect(out?.goal).toBe("Schweißer")
    expect(out?.jobs[0]).toMatchObject({ role: "Schweißer", tasks: "MAG-Schweißen", employer: "Metal OOD", from: "2015", to: "2023" })
    expect(out?.name).toBe("Ivan Petrov")
    expect(out?.email).toBe("ivan@example.com")
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain("ovh.net")
    expect(String((init as RequestInit).body)).toContain("Qwen3.8-27B")
  })

  it("returns null on an answer in the wrong shape and throws on a provider error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(answer({ nope: true }))
    expect(await polishCvWithAi(input)).toBeNull()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("x", { status: 500 }))
    await expect(polishCvWithAi(input)).rejects.toThrow("AI_FAILED_500")
  })

  it("asks once more when the answer still has Bulgarian free text, and takes the better answer", async () => {
    const withSchool: CvData = { ...input, schools: [{ school: "Техникум Пловдив", degree: "заварчик", year: "2014" }], extra: "работя в екип" }
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(answer({ ...withSchool, goal: "Schweißer", jobs: [{ ...withSchool.jobs[0], role: "Schweißer", tasks: "MAG заваряване" }], extra: "Teamarbeit" }))
      .mockResolvedValueOnce(answer({ ...withSchool, goal: "Schweißer", jobs: [{ ...withSchool.jobs[0], role: "Schweißer", tasks: "MAG-Schweißen" }], schools: [{ ...withSchool.schools[0], degree: "Schweißer" }], extra: "Teamarbeit" }))
    const out = await polishCvWithAi(withSchool)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String((fetchMock.mock.calls[1][1] as RequestInit).body)).toContain("still contained Cyrillic")
    expect(out?.jobs[0].tasks).toBe("MAG-Schweißen")
    expect(out?.schools[0]).toMatchObject({ school: "Техникум Пловдив", degree: "Schweißer" })
    expect(out?.extra).toBe("Teamarbeit")
  })

  it("does not ask twice when the first answer is already German", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(answer({ ...input, goal: "Schweißer", jobs: [{ ...input.jobs[0], role: "Schweißer", tasks: "MAG-Schweißen" }] }))
    await polishCvWithAi(input)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
