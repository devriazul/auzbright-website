/**
 * Sends website leads to one URL, set at build time with NEXT_PUBLIC_LEAD_ENDPOINT (see .env.example).
 * Until our own CRM is live this is the Cloudflare Worker in ../lead-relay, which passes the lead to
 * the Zoho CRM function "Website Lead - Contact Form" (shared with the WordPress contact form).
 * Empty: nothing is sent and each form falls back to its demo/offline behaviour.
 *
 * Every form (eligibility check, enquiry form, quick quote, chat) goes through sendLead, so the
 * payload shape lives only here. main.js reaches it as window.auzLead (set in SiteScript).
 */
export const LEAD_ENDPOINT = process.env.NEXT_PUBLIC_LEAD_ENDPOINT || "";

export interface LeadFields {
  /** Which form sent it, e.g. "Contact page" */
  source: string;
  name?: string;
  phone?: string;
  email?: string;
  postcode?: string;
  /** "Derrimut VIC", when the visitor picked a suburb from the postcode suggestions */
  suburb?: string;
  product?: string;
  enquiryType?: string;
  propertyType?: string;
  message?: string;
}

/**
 * The Zoho Product_List picklist uses the WordPress form's product names. Website names that have
 * a match are sent with the WordPress name; anything else is sent as typed and only goes into the
 * Lead description.
 */
const ZOHO_PRODUCTS: [RegExp, string][] = [
  [/^(residential )?heat pump$/i, "Heat Pump Water Heater"],
  [/^air ?con(ditioner)?$/i, "Air Conditioner"],
  [/^solar (&|and|\+) battery$/i, "Solar + Battery Package"],
  [/^battery$/i, "Battery"],
  [/^solar$/i, "Solar"],
  [/^ev charger$/i, "EV Charger"],
];
const zohoProduct = (p = "") => ZOHO_PRODUCTS.find(([re]) => re.test(p.trim()))?.[1] ?? p.trim();

/**
 * The first ten keys match the WordPress Contact Form 7 webhook, so the same Zoho function can
 * take both sites. The website forms don't ask for the consent and age questions, so those are
 * sent empty; the rest are website-only fields the function writes into the Lead description.
 * A chosen suburb goes in `address` ("Derrimut VIC 3026"), which Zoho saves as the Lead's street.
 */
export function toZohoLead(f: LeadFields) {
  const postcode = f.postcode?.trim() ?? "";
  return {
    fullname: f.name?.trim() ?? "",
    phonenumber: f.phone?.trim() ?? "",
    emailid: f.email?.trim() ?? "",
    businessname: "",
    address: f.suburb ? `${f.suburb} ${postcode}`.trim() : "",
    productenquiry: zohoProduct(f.product),
    years_of_age: "",
    need_interpreter: "",
    auzbright_question: "",
    authorize: "",
    postcode,
    enquiry_type: f.enquiryType ?? "",
    property_type: f.propertyType ?? "",
    message: f.message?.trim() ?? "",
    source: f.source,
    page: typeof window === "undefined" ? "" : window.location.href,
  };
}

/** POSTs the lead. Resolves once the server answers OK; rejects otherwise. Call only when LEAD_ENDPOINT is set. */
export async function sendLead(f: LeadFields): Promise<void> {
  const res = await fetch(LEAD_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toZohoLead(f)),
  });
  if (!res.ok) throw new Error(`Lead not saved: HTTP ${res.status}`);
}
