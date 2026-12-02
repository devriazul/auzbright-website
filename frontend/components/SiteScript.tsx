"use client";

import { useEffect } from "react";
import { BASE } from "@/lib/site";
import { LEAD_ENDPOINT, sendLead } from "@/lib/lead";

/**
 * Loads public/assets/js/main.js (sliders, menus, forms, reveal animations) once React has
 * hydrated the page, so the script's DOM changes never clash with hydration.
 * Pages link to each other with plain <a> tags (full page loads), so it runs once per page.
 */
export default function SiteScript() {
  useEffect(() => {
    if (document.querySelector("script[data-site-main]")) return;
    // The eligibility check and enquiry form in main.js send leads through this.
    (window as unknown as { auzLead: object }).auzLead = { enabled: Boolean(LEAD_ENDPOINT), send: sendLead };
    const s = document.createElement("script");
    s.src = `${BASE}/assets/js/main.js`;
    s.dataset.siteMain = "";
    document.body.appendChild(s);
  }, []);
  return null;
}
