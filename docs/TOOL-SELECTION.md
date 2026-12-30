# Tool Selection & Editorial Rationale (December 2026)

Concepción’s directory was cut from 32 listings down to **18** after two independent adversarial audits against a strict late-2026 bar. This document records **why each listed tool earned its place** and **why popular alternatives were rejected**, with primary vendor sources checked on December 30, 2026.

## The Two Selection Rules

1. **Build it before you buy it.** Modern AI agents (Claude, ChatGPT, Codex, Antigravity, Crush, Hermes, OpenClaw) natively generate clean HTML/CSS/SVG, print layouts, flyers, QR codes, copy, simple forms, and deterministic scripts directly. Never tell a solo entrepreneur to pay a monthly subscription for something their AI can build from scratch.
2. **Tie your ship to boring companies built to last.** List an external company only when it provides something an agent genuinely cannot fake—moving credit-card money, printing and shipping physical goods, registering a domain, hosting on a global edge network, verifying a business identity on Maps, reaching an existing marketplace of buyers, or supplying a real human being. Favor long-established companies with staying power over hyped startups, unless a newer specialist tool genuinely pulls its own weight and has no boring equivalent.

---

## Why These 18 Tools Stayed

### 01 · Conceive
- **Hostile Customer** *(ElcanoTek, MIT)* — Plain Markdown Agent Skill (`SKILL.md`). Agents flatter by default; this forces a 10-second skeptical-buyer phone teardown and a brutal-simplicity pass before spending a dollar. Zero SaaS dependency, MIT licensed.
- **Playwright** *(Microsoft, Apache-2.0)* — Maintained by Microsoft; gives developer-mode agents real, repeatable browser verification of live checkout flows. Explicitly marked developer-only and not a starter requirement.

### 02 · Make & Source
- **Printful** *(operating since 2013; merged with Printify under parent group FYUL while remaining an independent vertically integrated platform)* — Prints and ships individual physical items on demand so beginners do not stack inventory in their hallway. Sources: [Printful merger announcement](https://www.printful.com/news/merger), [FYUL rebrand](https://members.asicentral.com/news/industry-news/december-2025/print-on-demand-platform-printfulprintify-rebrands-as-fyul/).
- **Lulu** *(founded 2002)* — Prints, binds, and mails one custom physical book at a time without minimum order quantities.
- **Thomasnet** *(industrial supplier directory with roots in 1898; owned by publicly traded Xometry since 2021)* — Real-world US manufacturer and supplier discovery. Source: [Xometry acquisition of Thomas](https://www.sme.org/technologies/articles/2021/december/xometry-acquires-thomas/).
- **Maker Ops** *(ElcanoTek, MIT)* — Plain Markdown Agent Skill covering real-world mistakes that cost money: supplier RFQs, fixed-scope briefs for hiring human helpers, and fulfilling orders 1–10 by hand. Zero SaaS dependency.

### 03 · Ship the Site
- **Cloudflare** — One boring, rock-solid infrastructure roof: domains at wholesale cost ([Registrar](https://developers.cloudflare.com/registrar/)), free unlimited static asset hosting (Cloudflare recommends [Workers with Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) for new sites while continuing to support [Pages](https://developers.cloudflare.com/pages/)), free inbound [Email Routing](https://developers.cloudflare.com/email-routing/), privacy-first [Web Analytics](https://developers.cloudflare.com/web-analytics/), and an official hosted MCP server ([`https://mcp.cloudflare.com/mcp`](https://github.com/cloudflare/mcp)).
- **Shopify** — Twenty-year commerce bedrock once a physical shop outgrows a simple payment link and needs real inventory, variants, shipping labels, and taxes. Supports official AI connectors and [`@shopify/dev-mcp`](https://github.com/Shopify/shopify-ai-toolkit).
- **Etsy** *(founded 2005)* — Built-in buyer demand for handmade, vintage, and personalized products (`https://www.etsy.com/sell`). Note: Etsy’s MCP server is developer-focused rather than a beginner shop connector, so beginners work directly on the seller site.
- **GitHub** *(Microsoft)* — Durable version history, undo, and issue tracking for agent-built sites and skills, with an official MCP server (`https://github.com/github/github-mcp-server`).

### 04 · Take Money
- **Stripe** — Consolidates Payment Links, Invoicing, Checkout, and **Stripe Managed Payments** (Stripe’s native Merchant of Record, built after acquiring Lemon Squeezy, handling global sales tax/VAT/GST across 80+ countries for eligible digital goods at +3.5% on top of standard processing — 6.4% + $0.30 US domestic). Official hosted MCP at [`https://mcp.stripe.com`](https://docs.stripe.com/mcp). Sources: [Stripe Managed Payments docs](https://docs.stripe.com/payments/managed-payments), [Eligibility](https://docs.stripe.com/payments/managed-payments/eligibility), [Pricing](https://stripe.com/managed-payments/pricing).

### 05 · Run & Delegate
- **Google Workspace** — Gmail, Google Forms (real storage and spam protection when a static page isn't enough), and Google Calendar booking pages (one booking page included free on personal accounts; custom-domain email $7/user/mo annual Starter). Listed as `assisted` because Google’s official raw MCP servers ([docs](https://developers.google.com/workspace/guides/configure-mcp-servers)) require Google Cloud OAuth 2.1 setup, while Claude’s native Google connectors ([help](https://support.claude.com/en/articles/10166901-use-google-workspace-connectors)) work directly with human send-approval kept on. Sources: [Google Workspace pricing](https://workspace.google.com/pricing), [Calendar booking pages](https://support.google.com/calendar/answer/16287038).
- **Upwork** *(publicly traded; lineage back to Elance 1999 / oDesk 2003)* — Access to real human specialists (product photographers, typesetters, legal/tax reviewers) with an official MCP server ([`https://mcp.upwork.com/mcp`](https://www.upwork.com/ai/mcp)).
- **RentAHuman** *(specialist exception)* — A young marketplace explicitly labeled as such; kept because it covers a genuinely new physical-world frontier (an agent hiring a local human for an in-person errand or check) that traditional freelance boards do not cover cleanly.
- **AgentMail** *(specialist exception)* — Explicitly framed as a dedicated inbox **between you and your agent** (so you do not hand an agent access to your personal Gmail), and **not** for emailing customers (use Google Workspace for customer email).

### 06 · Reach & Grow
- **Google Business Profile** — Free Google Maps, Search, and customer reviews for local and in-person businesses (explicitly ineligible for online-only shops). Source: [Eligibility guidelines](https://support.google.com/business/answer/13763036).
- **Mailchimp** *(founded 2001, owned by Intuit)* — Boring, long-established newsletter and subscriber-list bedrock with a free hosted official MCP server ([`https://mcp.mailchimp.com/mcp`](https://mailchimp.com/developer/mcp/guides/connect)) that works on the Free tier (up to 250 contacts) with write/send actions disabled by default. Source: [Mailchimp MCP launch](https://mailchimp.com/newsroom/mailchimp-launches-mcp-server-marketing-email/), [Pricing](https://mailchimp.com/pricing/marketing/).
- **First Ad** *(ElcanoTek, MIT)* — Plain Markdown Agent Skill + zero-dependency calculator that helps beginners decide *whether* to run ads yet, pick one channel (Google Search, Meta, Reddit, Pinterest, TikTok, or Etsy Ads), turn off money-burning platform defaults, and run a capped $50–$200 test with a hard stop-loss.

---

## Why 16 Alternatives Were Rejected or Merged

| Cut / Merged Tool | Why It Was Cut | What Replaces It |
|---|---|---|
| **Figma** | Solo sellers do not need a design-file SaaS between an idea and a finished webpage or SVG. | Your AI builds HTML/CSS/SVG directly. |
| **Canva** | Covers, flyers, QR codes, mockups, and layouts are native agent work (still order a physical proof for print!). | Your AI generates the asset directly. |
| **Firecrawl** | Modern agents browse and read pages natively; industrial crawling is overkill for solo validation. | Built-in agent browsing/fetch (or paste text when a site blocks bots). |
| **Tally** | Another form SaaS account when simple forms can be built natively or collected in Google Forms. | Google Forms (under Google Workspace). |
| **Anthropic Skills** | Generic document/spreadsheet/PDF generation is now built into modern agents themselves. | Native agent capabilities. |
| **Polar** | Young merchant-of-record startup doing a job Stripe now covers natively via Managed Payments (after acquiring Lemon Squeezy, which announced shutdown for March 31, 2027). | Stripe (Payment Links + Managed Payments). |
| **Stripe Managed Payments** *(separate card)* | It is a setting inside Stripe, not a second vendor to sign up for. | Folded into the single Stripe card. |
| **Mercury** | Beginners do not need a fintech bank account just to connect an AI before making their first sale. | Use a bank you already trust. |
| **Shopkeeper** *(ElcanoTek MIT)* | Local stdio MCP cannot run in Claude/ChatGPT web apps, and coding agents that can run it can already compute the math directly. Repo stays open on GitHub, omitted from the beginner directory. | Maker Ops + First Ad + native agent scripts. |
| **Resend** | Young developer transactional-email startup; first-time sellers do not need an email API. | Stripe receipts + Google Workspace (or AWS SES later for developers). |
| **Cal.com** | Dedicated scheduling SaaS when Google Calendar already includes a free booking page. | Google Calendar (under Google Workspace). |
| **Buffer** | Unnecessary extra subscription when starting out; draft posts with your AI and publish by hand. | Agent drafts, human posts directly. |
| **MailerLite** | Solid product, but fails the 10-year longevity tiebreaker against Intuit-owned Mailchimp (which also has a free official MCP). | Mailchimp. |
| **PostHog** | Enterprise product analytics is overkill for a page with 40 visitors. | Cloudflare Web Analytics + Stripe order numbers. |
| **Marketing Skills** | Generic copywriting prompt packs are redundant with modern agents plus Hostile Customer. | Native agent + Hostile Customer. |
| **Faire** | Wholesale marketplace requires inventory, wholesale margins, and approval—premature for validating a first product. | Pitch ten local shops directly first. |
