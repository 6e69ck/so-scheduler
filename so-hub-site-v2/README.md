# Soaring Eagles Hub V2 — Web App (`so-hub-site-v2`)

Static Astro site with Tailwind 4 and React islands backed by `so-api-v2` (`PUBLIC_API_BASE_URL`).

## Features

- Bearer JWT login, member registration, approval/suspension gating, and offline recovery.
- **Home:** Active Show card (arrival time, show time, Google Maps link, client `tel:`/`mailto:`, staffing badge), info/event feed with Markdown rendering, R2 signed media reads & YouTube embeds, attendee avatar stacks, optimistic Going/No RSVPs, and Admin post create/edit/delete.
- **Shows:** Collapsible month calendar, past show history + month filter, show details modal with Going/Not going/Pending roster, clickable member profiles, and Admin Show Editor, Re-notify, Transactions, and Invoices.
- **Notifications:** Unread badges, mark-as-read, jump to linked event/post.
- **Receipts / Accounting:** Member receipt & reimbursement list; Admin pending totals, signed receipt image inspection, and audited amendments.
- **Management, Profile & Hub Settings:** User/access management (with legacy approval grouping), editable profile + canvas square avatar resize, and Admin-only Hub Settings for MCP OAuth 2.1, scoped tokens, and audit logs.

## Run & Build

From the monorepo root:
```bash
pnpm dev:v2:site          # dev server at http://localhost:4321
pnpm --dir so-hub-site-v2 check
pnpm --dir so-hub-site-v2 build
```

Set `PUBLIC_API_BASE_URL=https://<your-v2-api-domain>` in root `.env` before running `build` for staging/production.
