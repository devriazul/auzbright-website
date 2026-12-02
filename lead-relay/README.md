# Lead relay

A Cloudflare Worker that takes leads from the website's forms and passes them to Zoho CRM. It is temporary: when our own CRM is live, the website sends leads there instead and this can be deleted.

**Live URL:** https://auzbright-lead-relay.auzbright-lead-relay.workers.dev

## Why it exists

The website is static, so its forms send leads from the visitor's browser. Zoho refuses API-key function calls that come from a browser (any request with an `Origin` header), so the browser can't call Zoho directly. This Worker receives the lead and calls Zoho from the server. It also keeps the Zoho key out of the website's public JavaScript.

## What it does

1. Accepts `POST` with a JSON body, only from the sites in `ALLOWED_ORIGINS` (`wrangler.toml`). Other sites get `403`.
2. Keeps only the fields the Zoho function reads (see `FIELDS` in `src/index.js`) and trims each to 2,000 characters. Bodies over 10 KB are refused.
3. Requires a phone number or an email address (`400` otherwise).
4. Sends the lead to the Zoho CRM function "Website Lead - Contact Form" (`ZOHO_LEAD_URL`, a secret). That function creates the Lead and is also used by the WordPress contact form.
5. Answers `200 {"status":"success"}` when Zoho saved the lead, and `502` otherwise. The website shows its thank-you message only on `200`.

## Commands

Wrangler needs Node.js 22 or later. The scripts run it with Node 22 through `npx`, so the machine's Node version doesn't matter.

```sh
npm install
npm run deploy    # publish changes
npm run logs      # live logs (Zoho rejections are logged here)
npm run dev       # run locally on http://localhost:8787
```

To run it locally without creating real leads, put a dummy URL in `.dev.vars` (ignored by git): `ZOHO_LEAD_URL=http://127.0.0.1:9/`.

## Settings

| Setting | Where | What |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `wrangler.toml` | Sites allowed to send leads, comma-separated. Add the live domain here if it changes. |
| `ZOHO_LEAD_URL` | Cloudflare secret | The REST API (API key) URL of the Zoho function. Change it with `npx -y -p node@22 -- node node_modules/wrangler/bin/wrangler.js secret put ZOHO_LEAD_URL`. |

If the Zoho key is regenerated, update the secret. Nothing on the website needs to change.
