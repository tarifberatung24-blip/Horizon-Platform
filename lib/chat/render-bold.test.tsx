import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { renderBold } from "@/lib/chat/render-bold"

describe("renderBold", () => {
  it("turns **x** into bold and leaves other text alone", () => {
    const html = renderToStaticMarkup(<p>{renderBold("**Сума за плащане:** 87,40 EUR, срок **15.01.2027**")}</p>)
    expect(html).toBe("<p><strong>Сума за плащане:</strong> 87,40 EUR, срок <strong>15.01.2027</strong></p>")
    expect(renderToStaticMarkup(<p>{renderBold("2 * 3 = 6 и ** сам")}</p>)).toBe("<p>2 * 3 = 6 и ** сам</p>")
  })
})
