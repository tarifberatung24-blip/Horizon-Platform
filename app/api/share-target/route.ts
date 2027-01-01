/**
 * "Share" → HORIZON is handled on the device by `public/sw.js`, which never lets
 * the request leave the phone. This route is only reached when that worker is not
 * running yet: nothing of the body is read or kept, the chat says to try again.
 */
export function POST() {
  return new Response(null, { status: 303, headers: { Location: "/dashboard?share=failed" } })
}
