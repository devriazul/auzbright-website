/**
 * Website lead relay. The website's forms POST JSON here (lib/lead.ts); this Worker checks it and
 * forwards it to the Zoho CRM function, which creates the Lead.
 *
 * Why a relay: Zoho refuses API-key function calls that come from a browser (any request with an
 * Origin header), and it keeps the zapikey out of the website's public JavaScript.
 */

/** The keys the Zoho function reads. Anything else in the request is dropped. */
const FIELDS = [
  "fullname", "phonenumber", "emailid", "businessname", "address", "productenquiry",
  "years_of_age", "need_interpreter", "auzbright_question", "authorize",
  "postcode", "enquiry_type", "property_type", "message", "source", "page",
];
const MAX_BODY = 10_000; // bytes; a real lead is well under 2 KB
const MAX_FIELD = 2_000; // characters per field

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
    const cors = allowed.includes(origin)
      ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
      : {};
    const reply = (status, body) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });

    if (request.method === "OPTIONS") return new Response(null, { status: cors["Access-Control-Allow-Origin"] ? 204 : 403, headers: cors });
    if (request.method !== "POST") return reply(405, { status: "error", message: "POST only" });
    if (!cors["Access-Control-Allow-Origin"]) return reply(403, { status: "error", message: "Origin not allowed" });
    if (!env.ZOHO_LEAD_URL) return reply(500, { status: "error", message: "Relay not configured" });

    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413, { status: "error", message: "Too large" });
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return reply(400, { status: "error", message: "Invalid JSON" });
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) return reply(400, { status: "error", message: "Invalid JSON" });

    const lead = {};
    for (const key of FIELDS) {
      const v = input[key];
      lead[key] = v == null ? "" : String(Array.isArray(v) ? v.join(", ") : v).trim().slice(0, MAX_FIELD);
    }
    if (!lead.phonenumber && !lead.emailid) return reply(400, { status: "error", message: "Phone or email is required" });

    let zoho;
    try {
      zoho = await fetch(env.ZOHO_LEAD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
      });
    } catch {
      return reply(502, { status: "error", message: "Could not reach Zoho" });
    }
    const text = await zoho.text();
    let result = {};
    try {
      result = JSON.parse(text);
    } catch {
      /* not JSON: treat as an error below */
    }
    if (zoho.ok && result.status === "success") return reply(200, { status: "success" });
    console.log("Zoho rejected lead", zoho.status, text.slice(0, 500));
    return reply(502, { status: "error", message: "Lead not saved" });
  },
};
