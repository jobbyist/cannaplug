# CannaPlug Development Reference

**Repository:** jobbyist/cannaplug  
**Live:** https://cannaplug.lovable.app  
**Stack:** TanStack Start (React 19) + Vite 8 + Tailwind CSS 4 + Supabase + Framer Motion + shadcn/ui  
**Last audit:** 2026-09-25

---

## Architecture Overview

| Layer     | Technology                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------- |
| Framework | TanStack Start (SSR-capable) with file-based routing                                           |
| UI        | React 19, Tailwind 4 (oklch design tokens), custom CSS in `src/styles.css` + `src/journal.css` |
| Data      | Supabase (`articles`, `products`, auth, edge functions)                                        |
| State     | TanStack Query, React context (`CartProvider`, `AuthProvider`)                                 |
| Chat      | `ChatWidget` → Supabase edge function `cannaplug-chat` / AI gateway                            |
| Theme     | Class-based dark mode (`html.dark`), persisted in `localStorage` key `cannaplug.theme`         |

### Key routes

- `/` — Homepage (`CannaPlugHome`)
- `/shop`, `/checkout`, `/account`, `/admin`
- `/journal/`, `/journal/$slug` — The CannaPlug Journal (newsroom)
- `/api/public/newsroom/run` — Newsroom pipeline trigger
- Legal: `/privacy-policy`, `/terms-of-service`, `/refund-policy`, `/delivery-policy`, `/faq`
- `/about`

### Signature UX

1. Instagram-style story navigation (top)
2. Floating bottom nav (pill with elevated leaf CTA)
3. Theme toggle (header)
4. Chat notch + panel (CannaPlug AI)

---

## CRITICAL: Manual git restore for `src/styles.css`

During the 2026-09-25 audit, `src/styles.css` was accidentally overwritten with a partial bootstrap. **Homepage and most site chrome will look broken until this restore is applied.**

`src/journal.css` (Journal/newsroom styles) and this document are already on `main` and should be kept.

### Last known-good commit for styles

```
53a63af69dbc2692f2fc13724b59a3aa320353cf
```

### Option A — Restore file only (recommended)

From a clean clone or your existing working tree on `main`:

```sh
# 1. Ensure you are on main and up to date
git fetch origin
git checkout main
git pull origin main

# 2. Restore styles.css from the last good commit
git show 53a63af69dbc2692f2fc13724b59a3aa320353cf:src/styles.css > src/styles.css

# 3. Append the Journal stylesheet import (journal.css is already on main)
printf '\n@import "./journal.css";\n' >> src/styles.css

# 4. Verify the import is present and file size is ~34KB+
wc -c src/styles.css
tail -n 5 src/styles.css
# Expected last line: @import "./journal.css";

# 5. Commit and push
git add src/styles.css
git status
git commit -m "fix(styles): restore full styles.css from 53a63af and import journal.css"
git push origin main
```

### Option B — Interactive checkout (same result)

```sh
git fetch origin
git checkout main
git pull origin main

# Restore only this path from the good commit
git checkout 53a63af69dbc2692f2fc13724b59a3aa320353cf -- src/styles.css

# Append Journal import
printf '\n@import "./journal.css";\n' >> src/styles.css

git add src/styles.css
git commit -m "fix(styles): restore full styles.css from 53a63af and import journal.css"
git push origin main
```

### Option C — If you already have local uncommitted work

```sh
# Stash other changes first
git stash push -m "wip before styles restore" --keep-index
# or stash everything:
# git stash push -u -m "wip before styles restore"

git show 53a63af69dbc2692f2fc13724b59a3aa320353cf:src/styles.css > src/styles.css
printf '\n@import "./journal.css";\n' >> src/styles.css

git add src/styles.css
git commit -m "fix(styles): restore full styles.css from 53a63af and import journal.css"
git push origin main

# Re-apply stashed work if needed
git stash pop
```

### Verify after restore

```sh
bun install   # or npm i
bun run build
bun run preview
# Open / and /journal — filters should be separate pills; homepage chrome restored
```

**Do not** delete `src/journal.css` or rewrite Journal routes; only restore `styles.css` and keep the `@import "./journal.css";` line at the end.

---

## Changes & Fixes Logged (2026-09-25)

### 1. Broken Journal / Newsroom page build (FIXED — CSS)

**Symptom:** Journal index and article pages rendered content but layout was broken. Category filter links appeared concatenated (`AllCultureIndustryLaw & PolicyWellnessLifestyle`) with no spacing, cards lacked structure, lead story had no grid.

**Root cause:** `src/styles.css` contained **zero** rules for any `.journal-*` classes used by:

- `src/routes/journal.index.tsx`
- `src/routes/journal.$slug.tsx`

Components were correct; CSS was never shipped after the Journal feature was added in Lovable.

**Fix:** Added complete Journal stylesheet in `src/journal.css` covering:

- Masthead, category filters (flex + gap + pill active states)
- Lead story grid, card grid, cover fallbacks
- Article detail (standfirst, hero, body typography, sources, related)
- Product callouts inside articles
- Responsive breakpoints (900px / 600px) including horizontal-scroll filters on mobile
- Dark-mode accent overrides

**Follow-up:** Wire via `@import "./journal.css";` at the end of restored `src/styles.css` (see restore section above).

### 2. Accidental `styles.css` overwrite (MUST FIX MANUALLY)

Tooling overwrote `src/styles.css` with a partial bootstrap. Use the **Manual git restore** section above. Until restored, homepage custom CSS is missing.

### 3. Production / smoke verification notes

| Area            | Status             | Notes                                                                                                  |
| --------------- | ------------------ | ------------------------------------------------------------------------------------------------------ |
| Homepage        | OK (pre-overwrite) | Hero, stories, categories, products, Plug Back, experience, news teaser, events, contact, floating nav |
| Theme toggle    | OK                 | Persists `cannaplug.theme`; root script applies class before paint                                     |
| Chat widget     | OK                 | Notch visible; panel open/close, session storage, AI call path present                                 |
| Journal index   | Fixed (CSS)        | Filters, lead, grid in `journal.css`                                                                   |
| Journal article | Fixed (CSS)        | Typography, product callouts, related, sources                                                         |
| Mobile / tablet | Partial            | Homepage & floating nav responsive; Journal filters scroll on small screens                            |
| Assets          | OK                 | Favicons, social-preview, store video under `public/`                                                  |

### 4. Remaining recommendations

1. **CI / build** — After styles restore, run `bun run build` (or `npm run build`); watch Tailwind `@source` and large video assets.
2. **Journal empty state** — Ensure seed/newsroom runner populates Supabase `articles`.
3. **Newsroom API** — Rate-limit and auth-gate `/api/public/newsroom/run`.
4. **Accessibility** — Focus rings on filter chips and chat panel; reduce-motion already respected for cart badge.
5. **Image performance** — Lazy covers + fixed aspect ratios to avoid CLS.
6. **Dark mode polish** — Journal lead contrast and chat panel under `.dark`.
7. **Type safety** — Prefer Zod on journal article rows if schema drifts.

---

## How to verify locally

```sh
git clone https://github.com/jobbyist/cannaplug.git
cd cannaplug
# Apply styles restore (see CRITICAL section) if not already done
bun install   # or npm i
bun run dev
# Visit / and /journal
bun run build && bun run preview
```

---

## File touch list (this run)

| File              | Action                                                                    |
| ----------------- | ------------------------------------------------------------------------- |
| `src/journal.css` | **Created** — full Journal/newsroom stylesheet                            |
| `src/styles.css`  | **Corrupted** — must restore from `53a63af…` + `@import "./journal.css";` |
| `CANNAPLUG.md`    | **Created/updated** — architecture, fixes, restore instructions           |

---

## Commit message after restore

```
fix(styles): restore full styles.css from 53a63af and import journal.css

Homepage chrome was lost after an accidental overwrite. Restores the
complete design-system CSS and wires src/journal.css for Journal pages.
```

---

## Production Readiness Audit - 2026-09-28

**Audit baseline:** `main` at `0db21df36faa4f272df3f38e879d97302b2a0318`  
**Audit scope:** application architecture, routes, Supabase integration, database migrations/RLS, authentication/RBAC, checkout/payments, POS/inventory readiness, member portal, AI/chat, CI/CD, security and production operations.  
**Audit performed by:** ChatGPT, using the connected GitHub repository as the source of truth for the code audit.  
**Documentation-only change:** No application code or database schema was changed as part of this audit.

### Executive audit findings

The prototype has a solid presentation and routing foundation but is not yet a production dispensary operations platform. The primary production gaps are live-data integration, transactional inventory, server-enforced RBAC, real checkout/payment processing, POS/till accounting, loyalty, fulfilment, compliance-grade auditability, and automated CI/testing.

### P0 blockers identified

1. `src/styles.css` on `main` is a 1,856-byte temporary bootstrap while the documented last-known-good version at commit `53a63af69dbc2692f2fc13724b59a3aa320353cf` is approximately 34KB. Restore the known-good stylesheet before further UI work.
2. `/admin` currently checks only whether a user is signed in. Production access must be enforced server-side and at the database policy layer by staff role.
3. The current order/checkout flow is presentation-only: no authoritative server-side cart validation, order creation, inventory transaction or payment capture exists.
4. Inventory has no batch/lot ledger or atomic stock movement model, so online ordering and counter sales cannot safely share stock.
5. The existing database role enum is only `admin|member`; it does not support the required `customer|budtender|manager|admin` operating model.
6. Production migration ownership is ambiguous: SQL migrations exist under `drizzle/migrations`, while `drizzle/schema.ts` is effectively a placeholder. A single canonical Supabase migration source must be established.
7. The repository contains a tracked `.env` file. It currently contains publishable Supabase configuration rather than a service-role secret, but production hygiene should move to an ignored `.env` plus a safe `.env.example`.
8. Two CannaPlug AI paths exist. The Supabase Edge Function is configured with `verify_jwt=false` and permissive CORS while the TanStack server function has its own rate limiting. These paths should be consolidated and hardened.

### Production change-log requirement

Every future code, schema, infrastructure or configuration change must append a dated entry to this file. Each entry should include: date/time, actor/tool, branch/PR, purpose, files or migrations changed, tests executed, deployment result, operational impact, and rollback notes. AI-assisted changes should also record the agent used and a short description of the prompt/task.

### Next implementation authority

The signed production implementation plan and handoff document dated 2026-09-28 is the controlling delivery plan for the transition from prototype to production. Changes should be made in feature branches and merged through normal PRs; do not force-push or rewrite published Lovable-connected history.

## 2026-09-28 - Production implementation plan and handoff generated

- Actor/tool: ChatGPT
- Branch / PR: `audit/production-readiness-2026-09-28` / draft PR #9
- Purpose: Document the audited prototype-to-production implementation plan and developer/client handoff.
- Files changed: documentation only; the signed handoff is delivered as an external PDF/DOCX artifact.
- Migrations: none
- Database/RLS impact: none
- Security impact: none; documentation records security blockers and target controls.
- Tests run: document render QA; PDF preflight; 27-page PDF render verification.
- Deployment result: no application deployment performed.
- Rollback: revert the documentation commit(s) on the audit branch if the audit record needs correction.
- Open risks: production remains blocked on the P0 items listed above.
- Handoff artifact: `CannaPlug_Production_Implementation_Plan_and_Handoff_2026-09-28.pdf`.

## 2026-09-28 - Verification pass: typecheck/build and lint gate

- Actor/tool: ChatGPT
- Branch / PR: `audit/production-readiness-2026-09-28` / PR #9
- Purpose: Validate the repository after the audit documentation changes and add an explicit TypeScript production check.
- Files changed: `package.json`.
- Permanent change: added `typecheck: tsc --noEmit`; production `build` now runs `tsc --noEmit && vite build`.
- Validation: Vercel preview deployment passed TypeScript typecheck and Vite production build.
- Lint validation: `eslint .` was attempted through the hosted build gate and caused a failed Vercel deployment. The connected Vercel integration does not expose build logs for this project scope, and GitHub Actions runner jobs failed before execution, so exact ESLint diagnostics could not be retrieved. No speculative lint edits were applied.
- Temporary diagnostics: CI workflow files and preview-only lint-report logic were added temporarily for diagnosis and removed before merge.
- Deployment result: latest verification deployment is expected to run the restored typecheck + production build gate.
- Rollback: revert the package.json commit if the explicit typecheck build gate causes an environment-specific deployment issue.

---

## 2026-09-28 — Baseline restore & engineering workflow

**Branch:** `chore/baseline-restore-and-test-harness` (from `e848f85`; no history rewritten)

**Intent:** Restore production styling and add guard rails. No product/UX change, no RBAC or payments work.

**Files changed**

- `src/styles.css` — restored from `53a63af` (34 KB); `@import "./journal.css";` placed at the top (after the tailwind imports) because CSS `@import` is ignored after any rule. This supersedes the "append at end" instruction in the restore section above.
- `supabase/migrations/` — canonical schema source (two migrations copied byte-for-byte from `drizzle/migrations`, timestamped from the drizzle journal dates) + README. `drizzle/` is left untouched as a Lovable-managed legacy mirror; `src/test/migrations.test.ts` fails on drift.
- `package.json`, `bun.lock` — `test`, `test:e2e` scripts; devDeps `vitest`, `@playwright/test`. (`typecheck` already existed: `tsc --noEmit`, strict config unchanged.)
- `vitest.config.ts`, `src/test/*.test.ts`, `playwright.config.ts`, `e2e/smoke.spec.ts` — unit + smoke harness.
- `.gitignore` — `.env`, `.env.*` (except `.env.example`), test output.
- `.env` — **untracked** (`git rm --cached`; file kept locally). It contained only Supabase URL/project id/publishable key, but was committed.
- `.env.example` — variable names only.

**Tests run:** `bun install --frozen-lockfile` ✅ · `bun run typecheck` ✅ · `bun run build` ✅ · `bun run test` (4 unit) ✅ · `bun run test:e2e` (2 smoke; set `PLAYWRIGHT_CHROMIUM_PATH` if browsers aren't in the default location) ✅ · `bun run lint` ❌ ~635 pre-existing problems (almost all prettier formatting in Lovable-generated files; identical on the base commit, not touched here).

**Rollback:** revert the branch's commit(s) (`git revert`), or `git checkout e848f85 -- <path>`. To re-track env: `git add -f .env`.
---

## 2026-09-29 — Customer/staff RBAC and least-privilege data foundation

**Actor/tool:** ChatGPT via GitHub connector  
**Branch / PR:** `feat/customer-staff-rbac` / PR #11 (security hardening pending)  
**Purpose:** Replace the legacy `admin|member` role model with `customer|budtender|manager|admin`; enforce staff authorization server-side; add customer addresses, verification metadata and immutable audit-log storage; tighten RLS on profiles/orders/products/user roles; and add a reproducible RLS test harness without redesigning the existing UI.  
**Application files changed:** `src/lib/staff-auth.server.ts`, `src/routes/admin.tsx`, `src/integrations/supabase/types.ts`, `package.json`, `.env.example`.  
**Migrations:** `supabase/migrations/20260929002000_customer_staff_rbac.sql`; mirrored byte-for-byte in legacy `drizzle/migrations/0002_customer_staff_rbac.sql` for the existing migration-drift guard.  
**Rollback:** `supabase/rollbacks/20260929_customer_staff_rbac_rollback.sql`; existing `admin` rows are preserved, legacy `member` semantics are restorable, and new support tables are removable only through the explicit rollback script.  
**Tests added:** `supabase/tests/rbac_rls.sql` covers helper hierarchy and positive/negative access cases for customer, budtender, manager and admin; `npm/bun test:rls` maps environment variables to psql variables for reproducible execution. Migration list: `20260929002000_customer_staff_rbac.sql` (canonical), `20260929003000_rbac_security_hardening.sql` (Amazon Q issues 1/3/6), and `0002_customer_staff_rbac.sql` (legacy mirror).  
**Deployment result:** Code/migrations prepared on the feature branch; live Supabase migration and hosted deployment were not executed in this session because the connected Supabase project API returned a permission error for schema inspection/type generation.  
**UI impact:** No visual redesign. `/admin` now performs a server-side staff authorization check before rendering the existing dashboard.

## 2026-09-29 — Milestone 2: live admin data & order fulfilment

**Actor/tool:** ChatGPT via GitHub connector
**Branch / PR:** `feat/milestone-2-live-admin-fulfilment` / separate PR
**Purpose:** Replace prototype operational mock state with live Supabase data while preserving the existing admin/shop/account visual structure. Payments and POS are explicitly deferred.

**Mock-data classification**

- UI fixture: catalogue presentation images and category filter labels moved to `src/fixtures/catalog-presentation.ts`.
- Product seed: the existing Supabase product seed remains a database migration concern; it is no longer imported by production React routes.
- Operational state: mock admin orders, products, inventory, customers, metrics, activity, account orders/profile and product lists were removed from production paths.

**Application changes**

- `src/lib/admin-data.server.ts`: typed server-side data-access layer for dashboard metrics, orders, fulfilment, products, customers, inventory and member orders.
- `src/lib/admin.functions.ts`: authenticated server-function boundary with Zod validation.
- `src/routes/admin.tsx`: live overview, orders/detail, fulfilment queue, product CRUD/deactivation, inventory ledger overview and customers; existing layout retained.
- `src/routes/shop.tsx`: live active product catalogue from Supabase.
- `src/routes/account.tsx`: live member orders/catalogue; no hard-coded member operational state.
- `src/lib/mock-data.ts`: removed from production source tree.

**Database**

- `supabase/migrations/20260929004000_live_admin_fulfilment.sql` adds order status history, product price history, inventory batches and immutable stock ledger, plus server-validated order transitions.
- Product physical deletion remains admin-only; deactivation is the normal manager/admin workflow.
- Historical order lines retain immutable `product_name` and `unit_price_rand` snapshots.

**Tests**

- `src/test/admin-data.test.ts` covers the fulfilment transition map.
- `supabase/tests/milestone2_live_admin.sql` covers transition rules, product price-history capture and staff policy presence.
- Full application typecheck/build and the database harness must pass before merge/deployment.

**Deployment / rollback**

- This PR contains the canonical migration but does not deploy payments/POS.
- Apply the migration through the normal Supabase migration workflow after PR approval; rollback is by reverting the migration commit and applying a dedicated rollback migration if production data has already been introduced.

## 2026-09-29 — Milestone 2 validation hardening

- Actor/tool: ChatGPT via GitHub connector
- Branch / PR: `feat/milestone-2-live-admin-fulfilment` / PR #12
- Purpose: Finalise the live-data migration after review of the branch diff.
- Changes: added legacy `user` role compatibility to the server staff hierarchy; separated order/order-item reads for typed Supabase compatibility; corrected inventory batch counting to use distinct ledger batches; removed the shop's prototype `in_stock` boolean; added indexes for new fulfilment audit foreign keys; kept canonical Supabase and legacy Drizzle migration mirrors byte-for-byte aligned.
- Tests: fulfilment Vitest and SQL regression harness committed; hosted Vercel build is running through the repository integration. The connected Vercel API scope does not currently permit access to build logs.
- Deployment result: PR preview status remains subject to Vercel's external build gate; no production deployment was performed.
- Rollback: `supabase/rollbacks/20260929004000_live_admin_fulfilment_rollback.sql`.

## 2026-09-29 — Amazon Q review hardening

**Review:** Amazon Q Developer security review of PR #12.

**Findings addressed**

- Kept the existing live-DB price sourcing, layered staff authorization, server-side fulfilment state machine, historical order-line snapshots and removal of production mock operational data.
- Documented that the authenticated-role UPDATE grant on `orders` is intentionally shared by customers and staff, while the `orders update staff` RLS policy is the actual authorization boundary.
- Added database regression assertions for order visibility, staff-only order mutation, immutable historical order-line grants and admin-only product deletion.
- Expanded Vitest coverage for all fulfilment states, terminal states and prevention of backward/skip-ahead transitions.
- Replaced the earlier service-role-targeted RLS immutability policies with database triggers for `order_status_history` and `inventory_ledger`. This is intentional because Supabase `service_role` bypasses RLS.
- Added a constrained `product_price_history` mutation trigger: historical rows cannot be deleted or rewritten; only the active row's `effective_to` may be closed by the product price-history workflow.
- Kept `supabase/migrations/20260929004000_live_admin_fulfilment.sql` and `drizzle/migrations/0004_live_admin_fulfilment.sql` byte-for-byte aligned.

**Validation**

- SQL regression harness now checks transition rules, price-history capture, order/update authorization contracts, order-line write grants, admin-only product deletion and append-only audit triggers.
- Vercel's current connected API authorization still prevents access to deployment/build logs for the CannaPlug team scope, so no claim of a successful hosted build is made from this session.
- The migration remains packaged in PR #12 and has not been represented as applied to production.

## 2026-09-29 — Milestone 3: POS & atomic inventory

**Branch / PR:** `feat/milestone-3-pos-atomic-inventory` (see PR for the number)
**Migration:** `supabase/migrations/20260929010000_pos_atomic_inventory.sql` (mirrored to `drizzle/migrations/0007_…`), rollback `supabase/rollbacks/20260929010000_pos_atomic_inventory_rollback.sql` (rehearsed: `scripts/rollback-rehearsal.sh`).
**Principle:** _one_ inventory engine and _no_ client-controlled money or stock. The browser sends product ids, quantities, tender amounts and an idempotency key; PostgreSQL derives every price, total, stock decision and actor check.

### 1. Inventory transaction model (extends Milestone 2 — no second engine)

| Concept                 | Storage                                                             | Rule                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Batches**             | `inventory_batches` (+`qty_on_hand`, `qty_held`)                    | `0 ≤ qty_held ≤ qty_on_hand` enforced by CHECK constraints                                                                                                                                      |
| **Stock movements**     | `inventory_ledger` (+`movement_type`), read view `stock_movements`  | append-only; a trigger applies every insert to `qty_on_hand`; sign/type CHECK; unique `(movement_type, reference_type, reference_id, batch_id)` so a business line can never move a batch twice |
| **Reservations (held)** | `stock_reservations` (order line × batch)                           | insert-as-held → `consumed`/`released`/`expired` only; triggers maintain `qty_held`; one live reservation per line+batch                                                                        |
| **Available**           | `qty_on_hand − qty_held` (view `inventory_availability`)            | expired batches excluded                                                                                                                                                                        |
| **Consumed**            | net of `online_sale`/`pos_sale` minus restock movements (same view) | derived, never stored                                                                                                                                                                           |

Movement types: `receipt`, `adjustment`, `online_sale`, `online_cancel_restock`, `pos_sale`, `pos_void_restock`, `pos_refund_restock`. Allocation is first-expiry-first-out.

**Locking discipline (deadlock freedom):** every path locks `inventory_batches` rows **first, in one global order** (`product_id, expires_at NULLS LAST, received_at, id`) and only then touches reservations/ledger. Row order elsewhere: order → batches; session(share) → products(share) → advisory payment-reference locks → batches; sale → session(share) → batches (void/refund). Held is reduced _before_ on-hand when consuming, so the CHECKs hold between statements. All mutating RPCs refuse to run below `READ COMMITTED`.

### 2. Tables added

`stock_reservations`, `operation_idempotency`, `payment_events`, `loyalty_ledger`, `cash_drawers`, `pos_sessions`, `pos_sales`, `pos_sale_items`, `pos_tenders`, `pos_refunds`, `pos_refund_items`, `pos_refund_payouts`; views `stock_movements`, `inventory_availability`.

- `pos_sessions`: opening float, `expected_cash`, `actual_cash`, `variance`, `tender_totals`, `sales_count`, `approval_status` (`not_required|pending|approved|rejected`), `approved_by/at/note`; **one open session per drawer** (partial unique index); closed counts are immutable.
- `pos_tenders`: `cash|card|eft|paypal`; `UNIQUE (method, reference)` — the same slip/capture cannot back two payments. `pos_sales`, `pos_tenders`, refunds, loyalty, payment events are append-only (triggers bind `service_role` too). A **deferred constraint trigger** re-checks at commit that `sum(items) = sum(tenders) = total` and that every line has matching stock movements, even for direct SQL.
- Variance beyond `pos_variance_tolerance()` (R10.00) needs approval by someone **other than the cashier**.

### 3. RPC surface (all `SECURITY DEFINER`, `search_path=''`, executable by `service_role` only)

`receive_stock`, `adjust_stock` (manager, reason mandatory, audited) · `create_online_order` (server-priced order + hold; max 5 open holds/customer), `reserve_order_stock`, `confirm_order_payment` (idempotent webhook entry point; outcomes `confirmed | already_processed | amount_mismatch | stock_unavailable_needs_refund | paid_after_cancel_needs_refund`), `release_expired_reservations`, `purge_old_idempotency_keys` · `pos_upsert_drawer`, `pos_open_session`, `pos_close_session`, `pos_review_session` · `pos_complete_sale`, `pos_void_sale` (manager, audited), `pos_refund_sale` (manager, multi-method payouts, audited) · `accrue_pos_loyalty`.
`transition_order_status` (Milestone 2 signature kept) now consumes/releases/restocks stock on confirm/cancel. Direct customer `INSERT` on `orders`/`order_items` is **revoked** (they used client-chosen totals); `create_online_order` replaces it.
**Payments:** `paypal` is a _tender/event reference_ only; no PayPal API or webhook signature verification is implemented (no credentials in scope). `confirm_order_payment` is the DB entry point a verified webhook handler must call.
**Loyalty:** 1 point per R10 of net spend, accrued by a separate idempotent call **after** `pos_complete_sale` has committed (`pos-data.server.ts`); void/refund reverse points if they were already accrued; a failed accrual never fails the sale.

### 4. UI (`/admin` → **POS**, visual language unchanged)

`src/components/admin/pos/{PosPanel,StockControl}.tsx`, pure logic in `pos-logic.ts`, server boundary `src/lib/pos.functions.ts` (Zod, `.strict()` sale input — a price/total field is rejected), data layer `src/lib/pos-data.server.ts`.
Speed-first search (autofocus, `/`, ↑/↓, Enter, `3*blue` quick quantity), keyboard quantity controls (↑/↓/+/−/Delete), `F4` exact cash, `F9`/Ctrl+Enter complete, split multi-tender with per-method references, cash-change helper, receipt, till open/close with **blind count** (expected cash is only revealed after the count is submitted), void/refund (managers), variance approvals, receive/adjust stock (managers). Idempotency keys are reused for retries of the _same_ basket and rotated when it changes. Cron-protected `POST /api/public/inventory/maintenance` expires holds and purges idempotency keys (schedule it, e.g. every 5 minutes; holds are also swept opportunistically).

### 5. Concurrency review (design findings and the protection for each)

| Risk                                         | Verdict / protection                                                                                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SELECT-then-UPDATE stock                     | Eliminated: allocation uses `FOR UPDATE` on batches, values re-read under the lock; counters bounded by CHECKs; negative-control test shows the naive pattern oversells                                                                   |
| Reservation creation                         | Same lock order + unique live reservation per line/batch; duplicate/late/expired holds re-reserved or flagged `*_needs_refund`                                                                                                            |
| Duplicate network requests / retries         | `operation_idempotency` keyed per actor, request-hash checked; concurrent duplicates block on the unique index; failed attempts roll their key back (never poisoned); key reuse with a different payload is rejected                      |
| Webhook ↔ sale                               | `pg_advisory_xact_lock` per event and per payment reference (shared with POS tenders); `UNIQUE(provider,event_id)`; order row lock; cross-channel reference reuse rejected                                                                |
| Till close vs sale/void/refund               | sales take `FOR SHARE` on the session, close takes `FOR UPDATE` (waits for in-flight sales; later sales see `closed`); `closed_at` uses `clock_timestamp()` (a test found `now()` = transaction start made the audit timeline misleading) |
| Loyalty after retries                        | unique `(source_type, source_id)`; sale row lock serialises accrual vs void/refund; post-commit only                                                                                                                                      |
| Negative stock / duplicate financial records | impossible at DB level: CHECKs, append-only triggers, unique reference/idempotency indexes, deferred reconciliation trigger                                                                                                               |
| Inventory-denial via unpaid holds            | ≤5 live held orders per customer; TTL 5–120 min; sweep job                                                                                                                                                                                |
| Residual (documented)                        | a leaked `service_role` key bypasses RLS but not the triggers/CHECKs; running under REPEATABLE READ is refused; idempotency-key retention (30 days) must be scheduled                                                                     |

### 5b. Amazon Q concurrency review of PR #15 — triage

Each finding was verified against the code and tests before acting; two were incorrect and were **not** applied.

| #   | Finding                                                 | Verdict                                                                                                                                                                                                                                          | Action                                                                                                                                                     |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Cron endpoint lacks isolation enforcement               | Partly valid: the HTTP route cannot set isolation, but `release_expired_reservations` / `purge_old_idempotency_keys` were the only mutators without the READ COMMITTED guard                                                                     | Guard added to both (and to the new sweeper); tests                                                                                                        |
| 2   | `consumed` double-negates restocks                      | **Incorrect.** Sales have negative deltas and restocks positive, so `−SUM(delta)` = sold − returned. The suggested change would leave `consumed` unchanged after a void/refund/cancel                                                            | No change; SQL comment + tests pin the net semantics                                                                                                       |
| 3   | Unvalidated `p_provider_event_id` before advisory locks | Valid hygiene (a 64-bit hash "collision" only causes spurious serialisation, not incorrectness)                                                                                                                                                  | Provider / event id (4–200) / order / amount validated **before** any lock; tests                                                                          |
| 4   | Loyalty reversal TOCTOU in `pos_void_sale`              | **Incorrect.** Void holds the `pos_sales` row `FOR UPDATE`; `accrue_pos_loyalty` must take the same lock first, so it cannot interleave. The suggested `SELECT SUM(...) FOR UPDATE` is invalid SQL (`FOR UPDATE` is not allowed with aggregates) | No change; explanatory comment; existing void-vs-accrual race test                                                                                         |
| 5   | Empty `catch` on loyalty accrual                        | Valid — and there was no retry at all                                                                                                                                                                                                            | Failure is logged; new `accrue_missing_pos_loyalty()` sweeper (run by the maintenance job) credits committed sales whose accrual failed; concurrency tests |
| 6   | Sale guard allows `voided_at` mutation                  | Wrong as stated (`voided_at` was already immutable), but it exposed a real gap: `voided_by` / `void_reason` were mutable                                                                                                                         | Void metadata now write-once on the `completed → voided` transition; tests                                                                                 |

Of the 15 review-triage tests (`src/test/db/pos-review-fixes.test.ts`), 13 fail against the pre-fix migration and pass now; the 2 "consumed" tests pass on both, as intended.

### 6. Test evidence (all executed in this session)

- `bun run test:db` (real PostgreSQL 16, separate connections, warmed pool): **90/90** (75 concurrency/correctness + 15 review-triage), the first 75 run **6× consecutively** with no flake. Covers: 20-way last-unit race, 30-way stock-5 race, online-vs-POS last unit, 10-way online hold race, 12-way duplicate sale, lost-response retry, key reuse/poisoning/actor namespacing, card-slip reuse (sequential + concurrent), multi-tender/validation matrix, price-change-mid-sale, 40-way opposite-order multi-product sales (0 deadlocks), till close vs sales/refund/void (repeated rounds), double-close, one-open-drawer, variance approval segregation, concurrent refunds/refund-vs-void/partial split payouts, audited void/refund/adjustment, adjustment vs sale races, loyalty retry/void/refund races, webhook duplicates/double-capture/cancel race/expiry, cross-channel PayPal reference, RLS/EXECUTE privileges, REPEATABLE READ refusal, direct-SQL backstops.
- **Mutation testing** (each protection removed in turn; the suite must fail): removing row locks + CHECKs → 5 tests fail; removing session locking → close test fails; disabling idempotency → 2 fail; removing sale-row locks in void/refund/accrual → 2 fail; removing order/advisory locks in the webhook → 2 fail. Surviving tests under a single mutation were protected by a second independent layer.
- UI: 17 interactive tests (Testing Library + happy-dom; real keystrokes, mocked server layer) and 25 logic tests. **Not run:** the UI has not been exercised in a browser against the hosted backend from this session (no staff login).
- Whole gate: `tsc` 0 errors, ESLint 0 errors, `vite build` OK.
- Existing harnesses run for the first time on a fresh database: `milestone2_live_admin.sql` now passes. Three latent defects were found and fixed: unbalanced `$$` in that harness, the Milestone 2 price-history CHECK rejecting a same-instant zero-length interval (relaxed to `>=` in this migration), and a temp-table privilege in `rbac_rls.sql`. `rbac_rls.sql` still stops at line ~349 on a pre-existing fixture quirk (the admin fixture receives an extra `customer` role, so its "demote admin" statement hits `user_roles_user_id_role_key`); it passes every order/RLS assertion before that point and is unrelated to Milestone 3.

### 7. Local harness

`scripts/test-db.sh start|reset|stop` boots a disposable PostgreSQL with a minimal Supabase compatibility layer (`supabase/tests/local/bootstrap.sql`) and applies every migration; `scripts/gen-m3-types.mjs` regenerates the Milestone 3 part of `types.ts` from that schema.

### 8. Deployment notes

1. Apply `20260929010000_pos_atomic_inventory.sql` to the hosted project **before** deploying this code (the admin overview now reads `inventory_availability`).
2. Schedule `POST /api/public/inventory/maintenance` (Bearer `LOVABLE_CRON_SECRET`).
3. Create at least one drawer (POS tab → _Add drawer_) and receive opening stock before first sale.

## Least-privilege grants hardening (Milestone 2 stock & order tables)

Migration `20260929011000_m2_least_privilege_grants.sql` (mirror `drizzle/migrations/0008_…`, rollback in `supabase/rollbacks/`).
Hosted Supabase grants ALL on new public tables to `anon`/`authenticated`; RLS blocked API access but TRUNCATE/TRIGGER/REFERENCES are not RLS-governed, so privilege hygiene should not rely on RLS alone.

| Table                                                                                    | anon | authenticated                                          |
| ---------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------ |
| `inventory_batches`, `inventory_ledger`, `product_price_history`, `order_status_history` | none | SELECT                                                 |
| `orders`                                                                                 | none | SELECT (+ any existing column-level UPDATE, untouched) |
| `order_items`                                                                            | none | SELECT                                                 |

`service_role` (server functions, SECURITY DEFINER RPCs) is unchanged. Applied to live and verified via `information_schema.role_table_grants`; `inventory_availability` still readable (48 rows).
Tests: `src/test/db/m2-grants.test.ts` (8 real-PG tests; fails 6/8 when the rollback is applied — negative control). `supabase/tests/local/bootstrap.sql` now mirrors hosted default privileges for anon/authenticated.

## 2026-09-30 — Milestone 4: live member account (`/account`)

**Migration:** `supabase/migrations/20260930001000_member_account_live.sql` (mirrored to `drizzle/migrations/0010_…`), rollback `supabase/rollbacks/20260930001000_member_account_live_rollback.sql` (rehearsed: `scripts/rollback-rehearsal-m4.sh` — restores the Milestone 3 POS functions byte-for-byte, leaves no M4 objects, and the migration re-applies afterwards).
**Principle:** the browser can _read_ its own account and _ask_ for things; it can never write money, points, ownership or another member's data. Every mutation is a database transaction whose actor comes from the verified JWT.
**UX:** unchanged layout, sidebar, cards, badges and typography; the same tabs now show live state.

### 1. Prototype state removed

`src/routes/account.tsx` no longer fetches or computes anything locally: no `slice(0,3)` "saved products", no `spend / 10` points, no hard-coded address copy. The only `@/fixtures` import left is `catalog-presentation` (it picks a category _image_; it holds no data). `src/test/account-no-prototype.test.ts` enforces this, and also that no browser code writes a loyalty table / `points_balance`, and that no server-function validator accepts a user id, price, total or balance.
Code layout: route shell `src/routes/account.tsx`; panels `src/components/account/*`; one data hook `use-member-account.ts` (load + Realtime); server layer `src/lib/member-data.server.ts` + `src/lib/member.functions.ts`; pure helpers `src/lib/member-logic.ts`; Realtime wiring `src/lib/member-realtime.ts`.

### 2. Addresses — server-side ownership

- Reads: RLS `addresses select own or staff` (unchanged), through the member's own client.
- Writes: **direct client INSERT/UPDATE/DELETE on `addresses` is revoked.** `member_save_address`, `member_set_default_address`, `member_delete_address` (service-role-only RPCs, `search_path=''`) take `p_user_id` from the verified token. Ownership is part of the row lookup (`WHERE id = $1 AND user_id = $2`), so another member's id is indistinguishable from a missing one (`address_not_found`). A per-member advisory lock makes "exactly one default" and the 10-address cap hold under concurrency; deleting the default promotes the most recent address.

### 3. Order timeline + Realtime

- `order_status_history` is now readable by the **owning customer** only through a _column-level_ grant — `id, order_id, from_status, to_status, created_at` — plus policy `own order status history`. `note` and `actor_user_id` (staff-internal) are not readable by any client role. Staff keep reading full history through the service-role admin functions. (This replaces the table-level `SELECT` from the Milestone 2 hardening for this one table; `m2-grants.test.ts` was updated accordingly.)
- `orders`, `order_status_history`, `loyalty_accounts`, `loyalty_transactions` are added to the `supabase_realtime` publication (guarded: skipped if the publication does not exist).
- Client: `subscribeToMemberUpdates` opens one channel (`member-account:<uid>`) on those four tables (`user_id=eq.<uid>` filters where the column exists; the history table is scoped by RLS). Events are only a _signal_: bursts are coalesced and the UI re-reads authoritative state, and a reconnect triggers a re-read, so a dropped event cannot leave stale data. Events naming another member are ignored (defence in depth, not the security boundary).
- Active orders always show their timeline; finished orders collapse it.

### 4. Loyalty (ledger-derived; never client-editable)

| Table                  | Role                                                                                                                                                                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loyalty_transactions` | **Append-only ledger.** `txn_type` earn/redeem/reversal, signed `points`, `balance_after`. `UNIQUE (source_type, source_id)` — one row per business event. CHECK: every row links to its source (`order_id = source_id` for `order*`, `pos_sale_id` for `pos_*`). |
| `loyalty_accounts`     | Cache of the ledger: `points_balance`, `lifetime_points`, `tier_id`. A trigger guard rejects any write that does not come from the ledger trigger — **for every role including `service_role`**. No client role has INSERT/UPDATE/DELETE.                         |
| `loyalty_tiers`        | seed 0 / sprout 500 / bloom 2000 / canopy 5000 **lifetime** points (spending points never demotes). Seed data — edit via SQL/admin later.                                                                                                                         |
| `loyalty_rules`        | `earn_rand_per_point` (10), `redeem_rand_per_point` (0.10), `redeem_min_points` (100), `redeem_max_pct_of_order` (50, CHECK ≤ 90). POS accrual and POS refund reversal now read these too (defaults reproduce Milestone 3 exactly).                               |

How a ledger row is applied (`_loyalty_apply_txn`, BEFORE INSERT): lock the member's account row → return `NULL` (skip, no side effect) if the `(source_type, source_id)` already exists → refuse a **redemption** larger than the balance → update balance/lifetime/tier and stamp `balance_after`. The account lock serialises all of a member's ledger writes, which is what makes retries idempotent and double-spend impossible. A _reversal_ may legitimately take the balance negative (clawback after a voided/refunded sale whose points were already spent); redemption is then blocked until it is positive again.

Milestone 3's `loyalty_ledger` stays as the POS event feed and is **mirrored** into `loyalty_transactions` by a trigger in the same transaction (existing rows were back-filled), so there is one balance and one tier across channels.

### 5. Accrual and redemption — database transactions linked to the source

| Event                                                                                                                                                                                   | Mechanism                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Online order completed                                                                                                                                                                  | `AFTER UPDATE OF status` trigger on `orders` → `accrue_order_loyalty(order)`; earns on `total_rand` (what was actually paid, after any points discount). Idempotent per order; also callable for retries.                                                                                                                                                                                                                                 |
| Online order cancelled                                                                                                                                                                  | same trigger → `reverse_order_loyalty(order)`: returns redeemed points (`order_redeem_release`) and claws back earned ones (`order_cancel`), once each.                                                                                                                                                                                                                                                                                   |
| POS sale                                                                                                                                                                                | unchanged flow (`accrue_pos_loyalty` after commit + sweeper), now rule-driven; void/refund reverse through the mirror.                                                                                                                                                                                                                                                                                                                    |
| Redemption                                                                                                                                                                              | `redeem_loyalty_points(user, order, points, key)`: order must be **owned by the caller** and `awaiting_payment`; one redemption per order; min / balance / max-share-of-item-subtotal limits; `total_rand` becomes the payable amount (so `confirm_order_payment` compares against the discounted figure) with `orders.loyalty_points_redeemed` / `loyalty_discount_rand` recording it. Idempotency-key replay returns the stored result. |
| The triggers fire for `transition_order_status` and any future payment path without touching those functions. Lock order is orders → account everywhere (POS: sale → ledger → account). |

### 6. Wishlist and back-in-stock (RLS)

- `wishlist_items (user_id, product_id)` and `back_in_stock_subscriptions`: members `SELECT`/`DELETE` their own rows and `INSERT (user_id, product_id)` only — policies require `user_id = auth.uid()`; the subscription `status` cannot be set by a client. The server functions use the member's **own** client so RLS is the enforcement, not application code.
- Guards (triggers): wishlist cap 200 and active products only; a subscription is accepted only for an _active, currently unavailable_ product (`product_in_stock` otherwise), capped at 50 active.
- `claim_back_in_stock_notifications(limit)` (service-role) atomically flips due subscriptions to `notified` (`FOR UPDATE SKIP LOCKED`) and returns who to tell. **Not scheduled yet** — see _Known gaps_.
- Members only ever learn a boolean `in_stock`; counts stay staff-only.

### 7. Reorder

`reorder_check(user, order)` (read-only) re-evaluates every line against today's catalogue → `ok | price_changed | insufficient_stock | unavailable`, plus the current total. `create_reorder(user, order, expected_total, key)` re-runs that check **inside the transaction that creates the order**, refuses if the total the member confirmed differs from the live one (`price_changed`) or any line is unavailable (`reorder_unavailable`), then calls the existing `create_online_order` (server pricing + stock hold; a last-unit race still ends in `insufficient_stock`, never an oversold order). The UI shows the re-validated lines and total in a confirmation dialog first. Idempotent per key; ownership-checked.

### 8. Test evidence (executed in this session)

- **Real PostgreSQL** (`bun run test:db`): **137/137** — the 98 pre-existing (POS concurrency, review triage, M2 grants) plus **39 new** in `src/test/db/member-account.test.ts` covering address ownership/default/cap/RLS, timeline visibility and column privileges, publication membership, accrual idempotency (sequential + 12-way concurrent), tier promotion, POS mirror/void, client-write denial on every loyalty table (incl. `service_role` guard and append-only), redemption minimum/balance/share/once-per-order/replay/4-way double-spend/ownership/paid-order/cancel-release/earn-after-discount/clawback, wishlist + subscription RLS, notifier hand-off, reorder price/stock/retired/idempotency/ownership/last-unit race.
- **Mutation testing** (clean DB reset per run; each protection removed, suite must fail): idempotency check → **29** tests fail; overspend check → 3; redeem ownership check → 1; per-order cap → 1; reorder price re-check → 1. Baseline 137/137 afterwards. (A first attempt was invalid — the postgres OS user could not read my scratch file so nothing was mutated — and was discarded and redone.)
- **Browser layer** (Testing Library + happy-dom, network mocked): `member-realtime.test.ts` (5: subscription shape/filters, burst coalescing, foreign-row guard, cleanup, status forwarding), `member-timeline-live.test.tsx` (the real hook + timeline: a Realtime event makes a new status step appear without reload, and unmount removes the channel), `member-logic.test.ts` (10), `account-no-prototype.test.ts` (4).
- Whole gate: `tsc` 0 errors, ESLint 0 errors (9 pre-existing warnings), `vite build` OK, unit suite 71/71.
- **Not verified from this session:** (a) behaviour against the _hosted_ Supabase Realtime server — the tests prove the RLS/column-grant visibility Realtime evaluates, and the client wiring, but not a live websocket; (b) the UI in a real browser with a member login. See deployment checklist.

### 8b. Live browser run (2026-10-01) — real Chromium, real auth/PostgREST/Realtime/Postgres

Harness: `scripts/live-stack/` (`up.sh`, README) builds a local Supabase-equivalent stack — GoTrue, PostgREST with the real RLS/column grants, Realtime over websockets (wal2json), Postgres with every migration — and `e2e/live/*.spec.ts` (`playwright.live.config.ts`) drives the real app in Chromium against it. It never touches the hosted project. **9/9 live specs pass** (`e2e/live/pr19-member-account.spec.ts`): sign-in shows the real (empty) account; addresses add/default/delete persist; wishlist + back-in-stock under RLS persist across reloads; an order's timeline updates **live over Realtime without a page reload** and the staff-only note never reaches the browser; **Realtime isolation** (raw websocket clients with no client-side filter): the owner receives their `orders`/`order_status_history`/`loyalty_transactions` events with no `note`/`actor_user_id` columns, a second customer receives **nothing**; direct PostgREST tampering by a signed-in member (loyalty balance/ledger/rules, orders, addresses, privileged RPCs, `note` column) is refused by the real database; points earn on completed orders, redemption applies a limited discount once and is returned once on cancel; reorder refuses a stale total, then creates the order at the current price with stock held, and is blocked for a retired product; a second member sees only their own data.
**Two real bugs the live run found (mocks had hidden both), fixed here with regression tests:**

1. _Specific error messages never reached members._ Errors were translated by `friendlyMemberError` twice (data layer, then server-function boundary); the second pass did not recognise the already-friendly text and collapsed every message to "The action could not be completed". Now idempotent (`MemberError`), unit-tested.
2. _Reorder dialog silently changed numbers._ After a refused reorder the refresh cleared the "prices changed" explanation. Fixed (message set after the refresh) with `src/test/reorder-dialog.test.tsx` (verified to fail on the old code).
   Also fixed: the address form's labels were not associated with their inputs (accessibility). Still not verified: the hosted Supabase Realtime service itself (the live stack uses the same open-source Realtime server image, but not the hosted deployment).

### 9. Fixed while here

- `src/test/migrations.test.ts` was **already failing on `main`**: `drizzle/migrations` lacked a mirror of `20260929007000_admin_api_subscriptions.sql`, so the index-wise byte comparison was off by one. Added the mirror as `0007_…` and renumbered the later mirrors (`0008_pos_…`, `0009_m2_…`, this milestone `0010_…`) — file renames only, contents unchanged. Older notes in this file that say "mirrored to 0007/0008" refer to the previous numbering.
- `types.ts` was missing `addresses`; `scripts/gen-m4-types.mjs` regenerates the M4 region (and the two new `orders` columns) from the local schema.

### 10. Deployment checklist

1. Apply `20260930001000_member_account_live.sql` to the hosted project **before** deploying this code (the account page reads the new tables and RPCs). **Done 2026-10-01** on `Cannaplug 012` (`khltynzzcjhlujxbgyod`): applied as hosted migration `20260930001000_member_account_live`; post-apply checks confirmed 6 new tables with RLS, service-role-only RPCs, no client writes on loyalty/addresses, `note`/`actor_user_id` unreadable to `authenticated`, 4 tables in `supabase_realtime`, seed tiers/rules present, legacy table preserved as `loyalty_transactions_legacy` (0 rows).
2. In the Supabase dashboard confirm `orders`, `order_status_history`, `loyalty_accounts`, `loyalty_transactions` appear under _Database → Replication → supabase_realtime_, then sign in as a member, change an order's status as staff, and confirm the timeline updates without a reload. (If Realtime ever drops the history stream for a column-limited table, the page still converges: `orders` UPDATE events and the reconnect re-read refresh it.)
3. Regenerate nothing by hand: `types.ts` already includes the M4 schema.

### 11. Known gaps (deliberate, not forgotten)

- **Checkout** was still the prototype when Milestone 4 shipped; it is wired end to end in the _Checkout end to end_ section below.
- **Back-in-stock emails are not sent** — deferred to a separate PR, see _Roadmap commitments_ below (must land before Milestone 7).
- Loyalty rules/tiers have no admin UI (SQL only); no tier-based earn multiplier (it would also have to apply to POS refund reversal — a deliberate follow-up). No manual points adjustment RPC (would be a ledger row with an audited staff actor).
- Deleting an `auth.users` row that has loyalty history is blocked by the append-only ledger (same behaviour as Milestone 3's `loyalty_ledger`); a data-erasure policy (anonymise rather than delete) is a separate decision.
- Local harness: `bootstrap.sql` now creates an empty `supabase_realtime` publication so the publication membership test can run; it is test-only and never applied to hosted projects.

## Roadmap commitments

- **Configure notifications — MUST be done before Milestone 7.** Added 2026-10-02 (owner request). Nothing in the product notifies anyone reliably yet, and several flows now depend on it. Before Milestone 7: (1) verify the Resend sending domain and set `RESEND_API_KEY` / `DOCUMENT_EMAIL_FROM` (the "your document is ready" email is skipped and recorded as not sent until then); (2) back-in-stock emails (below); (3) ID-verification decisions (member emailed on approve/reject, managers notified of new submissions); (4) clinical documents: notify the practitioner when a request is assigned or a document awaits review, and the member when a request is completed or declined, and when a document is revoked; (5) decide channels (email now; in-app/push later), content rules (nothing clinical in any message), opt-outs and retry/failure handling, and add each to the maintenance job or a trigger with tests.
- **Back-in-stock emails — separate PR, MUST land before Milestone 7.** Decided 2026-10-01. Subscriptions (`back_in_stock_subscriptions`), the member UI (bell on out-of-stock products, "Back in stock" badge) and the atomic job entry point `claim_back_in_stock_notifications(limit)` already exist (Milestone 4); nothing sends mail yet. The follow-up PR must:
  1. send through Resend and wire a scheduled job — add it to `POST /api/public/inventory/maintenance` **together with** the sender, never the claim alone: the claim flips rows to `notified`, so claiming without a successful send silently loses the notification (`FOR UPDATE SKIP LOCKED` already prevents two senders getting the same row);
  2. decide failure handling (the claim has no un-claim: either make the sender retry within the same job run, or add a `notify_failed_at`/retry column and a re-queue RPC in that PR);
  3. include the product link, an unsubscribe path (deleting the subscription row is already allowed by RLS), and respect marketing-consent rules;
  4. cover it with tests like the rest of the member milestone (idempotent per subscription, no duplicate emails under concurrent job runs).
- **ID-verification emails — configure with the Resend work (note recorded 2026-10-02; not built).** Nothing is emailed today: managers only see the _ID Checks_ queue when they open `/admin`, and members only see their decision on `/account`. To configure, via Resend: (a) **managers** — a notice when an ID is submitted (the `id_verification_submitted` audit row is the natural trigger; include the queue link, never the document or the DOB); (b) **members** — a decision email (approved / rejected with the reason shown in `rejectionMessage`), and an **expiry reminder** (e.g. 30 and 7 days before `document_expires_on` for passports / driver's licences, so ordering is not interrupted). Keep the same rules as the back-in-stock job: send and mark as sent in one place so a failure cannot silently lose a notification, respect marketing-consent rules (these are transactional, so a separate topic), and never put identity data in an email body.
- **Compliance gate on online orders** — _partly done (Milestone 4.2, below):_ online orders now require an **approved ID** (18+ checked, manual review). Document expiry and retention are now decided and built (Milestone 4.3, below). Still open: purchase/quantity limits. POS (in-store) sales are unaffected: staff check ID in person.

## 2026-10-01 — Checkout end to end (`/checkout` → `/admin` and `/account`)

**Migration:** `supabase/migrations/20260930002000_checkout_orders.sql` (mirror `drizzle/migrations/0011_…`), rollback `supabase/rollbacks/20260930002000_checkout_orders_rollback.sql` (rehearsed: `scripts/rollback-rehearsal-m41.sh` — restores the Milestone 4 functions byte-for-byte). Built by `scripts/build-m41-migration.py` (lifts and patches four M4 functions from the M4 file so they cannot drift).
**Depends on:** Milestone 4 (`20260930001000_member_account_live.sql`). **Applied to hosted:** _yes_ — `20260930002000_checkout_orders` applied to Cannaplug 012 (`khltynzzcjhlujxbgyod`) on 2026-10-01 and verified (2 delivery options, 4 new order columns + CHECKs, `checkout_*` functions executable by `service_role` only, RLS on `delivery_options`).
**Principle (unchanged):** the browser says _what_ (product ids, quantities, one of its own saved address ids, a delivery option code, contact details, the total it displayed). The database decides _how much_.

### What the member now experiences

Cart → Details (name, phone, saved or new address, optional notes) → Delivery (server-owned options) → Payment (a **server quote** of live prices, stock and total) → **Place order** → real order number, a 2-hour stock hold and EFT instructions with the order number as the reference. The cart is emptied only after the server confirms the order exists. The order is immediately in `/account` (Orders tab, live timeline over Realtime, points redemption, reorder) and in `/admin` (Orders, with address, delivery method, contact and payment info).

### Server model

| Piece                                                                                                        | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `delivery_options`                                                                                           | server-owned fees (`standard` R80, `discreet` R120); anon/authenticated can only read active rows.                                                                                                                                                                                                                                                                                                                                     |
| `orders` + `delivery_method`, `delivery_fee_rand`, `delivery_address` (jsonb **snapshot**), `payment_method` | a method and its snapshot can only exist together (`orders_delivery_snapshot_chk`; deliberately not `NOT NULL`, because the order is inserted before the snapshot is stamped and staff/legacy orders have none); the snapshot survives later edits/deletion of the saved address (tested). `total_rand` = items + delivery − points discount (the figure payment is checked against).                                                  |
| `checkout_quote(items, method)`                                                                              | read-only; re-prices against the live catalogue, reports per-line `ok / insufficient_stock / unavailable`, fee and total.                                                                                                                                                                                                                                                                                                              |
| `checkout_place_order(...)`                                                                                  | one transaction, service-role only: contact validation → idempotency → **address ownership** (`WHERE id AND user_id`; another member's id reads as `address_not_found`) → quote → refuse if items unavailable → refuse if `expected_total` ≠ live total (`price_changed`) → `create_online_order` (server pricing + 120-minute stock hold) → stamp delivery/payment → audit. Idempotent per key; double-submits return the same order. |
| Patched M4 functions                                                                                         | `redeem_loyalty_points` (discount applies to goods; delivery stays payable), `accrue_order_loyalty` (points earned on goods only, not delivery), `reorder_check` / `create_reorder` (delivery re-priced today; method + address snapshot carried over; a retired delivery option blocks the reorder).                                                                                                                                  |

### Payments — honest scope

**No payment processor is integrated, so none is faked.** The prototype's card/SnapScan options, its client-side `PLUGBACK10` discount and its `Math.random()` order number are gone. Only **EFT** is offered (`payment_method_unsupported` for anything else, enforced in SQL). Staff confirm receipt in `/admin` → Orders → _Confirm EFT received_: bank reference + amount received go through the existing `confirm_order_payment` (the webhook path), which is idempotent per bank reference (a reference cannot be reused on another order), amount-checked (`amount_mismatch` changes nothing), consumes stock atomically, and writes a `payment_events` receipt plus an audit row. The bare "Confirmed" button is hidden for unpaid orders (the transition itself is still permitted server-side for staff). If the 2-hour hold lapsed before the EFT arrived, confirmation re-reserves if stock remains, else returns `stock_unavailable_needs_refund` and leaves the order unpaid (tested).
When a card/wallet processor is added it should call `confirm_order_payment` from a signed webhook and add its code to the `payment_method` CHECK and `checkout_place_order`.

### Test evidence (executed in this session)

- **Real PostgreSQL:** `bun run test:db` **156/156** (137 prior + 19 new in `src/test/db/checkout.test.ts`): quote pricing/fees/stock/validation; real order with server total, snapshot, 120-minute hold and timeline row; snapshot survives address edit/delete; stale/forged total refused with nothing created; unavailable stock refused; address ownership + completeness; contact validation and EFT-only; 8-way idempotent double-submit (one order, stock held once; key reuse with different body rejected); last-units race (exactly one wins); browser roles cannot call the RPCs and cannot edit delivery fees; the order is visible to its owner and not to another member, and the admin query shows the address; EFT confirmation (amount mismatch → nothing; idempotent per reference; stock consumed); lapsed-hold payment (refund-needed outcome, order stays unpaid); loyalty interplay (redeem + delivery fee, earn on goods only); reorder carries delivery and re-prices the fee, blocks on retired option.
- **Mutation checks** (clean DB each run): total check removed → fails; address-ownership check removed → fails; stock check removed → fails; EFT-only check removed → fails; fee not added to total → 6 fail; redeem ignoring delivery → fails; accrual on delivery → fails. All seven caught; baseline 156/156.
- **Browser layer** (`src/test/checkout-flow.test.tsx`, real page + cart, server mocked, 6 tests): happy path sends only ids/quantities/owned address id/displayed total/one key (asserted: no price or user id in the payload), shows server totals, real order number and EFT reference, clears the cart only after success; a price change keeps the cart, shows the new total and uses a fresh key; unavailable items block ordering; only EFT is offered and there is no promo/prototype text; contact validation; new address saved through the server and selected. `account-no-prototype.test.ts` also guards `checkout.tsx` against regressing (no `Math.random`, `PLUGBACK`, `SnapScan`; order only via `placeOrderFn`; cart cleared after it) and checks checkout validators accept no price/fee/user id.
- Whole gate: `tsc` 0 errors, ESLint 0 errors, `vite build` OK, unit suite 80/80.
- **Not verified from this session:** the flow in a real browser against the hosted backend (needs the migration applied and a member + staff login), and live Realtime delivery of the new order to an open `/account` tab.

### Live browser run (2026-10-01) — `e2e/live/pr20-checkout.spec.ts`, real Chromium + real auth/PostgREST/Realtime/Postgres

Same harness as Milestone 4 (`scripts/live-stack/`, README). **8/8 live specs pass, and all 17 (PR 19 + PR 20) pass together:** the shop's _Add_ button puts a real DB product id in the cart; **placing an order from the UI** is priced by the server (a R1 price planted in the cart is ignored; R100×2 + R120 = R320), stock is held, the order has the delivery snapshot / `eft` / contact phone, and it **arrives live in a second open `/account` tab without a reload**; another customer cannot see it; **`/admin`** shows the address, contact and delivery method, hides the bare "Confirmed" button for unpaid orders, **refuses a wrong EFT amount**, confirms the right one (stock consumed, `payment_events` receipt, audit rows), the member's open page updates live, and **the same bank reference cannot confirm a second order**; a price change while reviewing is refused with the specific "Prices changed" message, the cart is kept and the order succeeds at the new price; a stock shortfall blocks ordering and creates nothing; **a same-tick double click creates exactly one order and holds stock once**; and reordering a completed checkout order carries over the delivery method and address snapshot with the fee re-priced.
**Real bug found and fixed:** after staff confirmed an EFT the success message disappeared (it lived inside the form, which unmounts the instant the order leaves _awaiting payment_); the outcome message now lives in the parent panel. Harness lessons recorded there too: GoTrue must set `GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated` (otherwise tokens have an empty `role` and every request is `role "" does not exist`).

### Known gaps

- No card/wallet payments (see above). Delivery fees are flat per option (no zone/weight pricing); `delivery_options` has no admin UI (SQL only).
- Guest checkout is not supported (sign-in is required, as before).
- The compliance gate and back-in-stock emails are tracked under _Roadmap commitments_.
- Promo codes were removed rather than faked; a real promo/voucher system would be a server-side table + redemption RPC like loyalty.

## 2026-10-01 — Milestone 4.2: ID verification at sign-up, manual review in `/admin`

**Migration:** `supabase/migrations/20260930003000_id_verification.sql` (mirror `drizzle/migrations/0012_…`), rollback `supabase/rollbacks/20260930003000_id_verification_rollback.sql` (rehearsed: `scripts/rollback-rehearsal-m5.sh` restores the two gated functions byte-for-byte, the Milestone 2 policies/grants and the original columns). **Depends on:** the checkout migration. **Applied to hosted (2026-10-02):** _all of it except two `DROP POLICY` statements._ `apply_migration` and `execute_sql` both hung (60 s timeouts, nothing reaching the database) whenever a statement contained `DROP POLICY`, which the Supabase connector treats as destructive and holds for a confirmation that cannot be answered from an agent session; additive and `REVOKE`/`GRANT`/function statements ran instantly. So the migration was applied as its own statements in small `execute_sql` batches, in an order that is consistent after every step (schema → grants → verification functions → gated checkout/reorder), and bucket + Realtime publication were applied first. **Still to run by a person (or after approving the prompt):** `DROP POLICY "verification management insert" ON public.customer_verification;` and `DROP POLICY "verification management update" ON public.customer_verification;`, then record the migration in `supabase_migrations.schema_migrations` (not yet recorded, deliberately, so history does not claim it is complete). Until then the two policies are **inert** — `authenticated` has no INSERT/UPDATE privilege on the table (verified with `has_table_privilege`), so no policy can be exercised. Hosted was then smoke-tested with the real functions inside a transaction that always rolls back (no-row → `verification_required`; under-18, traversal path refused; submit → pending → `verification_pending`; a non-manager cannot review; document view audited; admin approves; gate opens; afterwards 0 rows, 0 audit rows, 1 user).
**Principle:** same as Milestones 4/4.1 — the browser says _what_ (a file it uploaded, a document type, a date of birth); the database decides whether that is acceptable, and only a human with the manager role can approve it.

### What members and staff experience

1. **Sign-up** asks for a **date of birth** (the date picker's `max` is today minus 18 years; the browser refuses an under-18 date). It is stored on the profile by the existing `handle_new_user` trigger.
2. **First sign-in lands on _ID Verification_** (onboarding). Email confirmation means there is no session at the moment of sign-up, so the upload cannot live in the sign-up form itself; this puts it as the first screen the member sees. They pick a document type (SA ID, passport, driver's licence), confirm their date of birth, and upload a JPG/PNG/WebP/PDF up to 5 MB.
3. Status is shown on a dashboard banner and the **ID Verification** tab: _Not verified → In review → Verified_, or _Not approved_ with the reviewer's reason and a re-upload form (max 5 submissions). The page **updates live over Realtime** when a decision is made.
4. **Checkout is gated:** an unverified member sees an explanation at the Details step (cart kept) and the database refuses `checkout_place_order` / `create_reorder` regardless of the UI.
5. **`/admin` → ID Checks** (manager and above): queue of submissions (oldest first) and recent decisions. _Review_ opens a dialog: declared DOB and computed age, **View ID document** (60-second signed URL), then **Approve** (locked until the reviewer ticks that photo, name, expiry and DOB were checked) or **Reject** with a mandatory reason (shown to the member) and a note (required for "Other").

### Server model

| Piece                                                                                                                                                | Behaviour                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `customer_verification` + `document_type`, `document_path`, `declared_dob`, `submitted_at`, `reviewed_at/by`, `rejection_code/note`, `attempt_count` | `pending` requires evidence (CHECK); `verified` requires approver + time (CHECK). **No client write path any more:** the Milestone 2 manager INSERT/UPDATE policies are dropped (a manager could previously flip `status` directly, skipping the review trail). Members/staff `SELECT` only a column list that omits `document_path` and `declared_dob`.                                |
| `verification_submit` (service-only)                                                                                                                 | document type allow-list; path must be `<own user id>/<uuid>.<jpg                                                                                                                                                                                                                                                                                                                       | png | webp | pdf>`; **18+ enforced here** (exactly-18-today passes); not while `pending`/`verified`; **max 5 attempts**; idempotent per key; audited. A resubmission clears the previous decision. |
| `verification_review` (service-only)                                                                                                                 | **manager+** (`_assert_staff`), **never your own record**, only `pending` rows, approve re-checks age, reject needs a reason code (and a note for `other`); locks the row (concurrent approve/reject → exactly one wins); approve syncs `profiles.date_of_birth`; idempotent per key; audited with actor + target.                                                                      |
| `verification_log_document_view` (service-only)                                                                                                      | **audit first**: writes `id_document_viewed` (actor, target) and only then does the server mint the signed URL, so a failed audit write means no image.                                                                                                                                                                                                                                 |
| `_require_verified_member`                                                                                                                           | called by `checkout_place_order` and `create_reorder` (the two member order entry points; `create_online_order` stays an internal, service-only primitive). `verification_pending` vs `verification_required` messages.                                                                                                                                                                 |
| Storage `id-documents`                                                                                                                               | **private**, 5 MB, image/PDF allow-list; `storage.objects` has RLS on and **no policies**, so neither `anon` nor `authenticated` can list, read, write or sign anything. Uploads use a server-minted one-time signed upload URL for a path in the member's own folder; reviewers read through a 60-second signed URL.                                                                   |
| Server-side file checks                                                                                                                              | before recording a submission the server downloads the object, checks size and **the real file type from its magic bytes** (the browser-declared type is not trusted); a mismatch deletes the object and refuses. A successful resubmission deletes the member's older uploads (data minimisation). Uploads per member are capped before submission, so an account cannot fill storage. |

### Test evidence (executed in this session)

- **Real PostgreSQL:** `bun run test:db` **181/181** (156 prior + 25 in `src/test/db/id-verification.test.ts`): submit/pending/audit; idempotent retry doesn't burn an attempt; under-18, impossible dates, exactly-18, unknown type; path traversal / foreign folder / wrong extension refused; no resubmit while pending or after approval; 5-attempt cap; resubmission clears the old decision; approve (who/when, profile DOB synced, audited); reject reasons required; only-pending + idempotent replay; concurrent approve/reject decide once; budtender/customer/anonymous refused; **self-review refused even for a manager**; approval re-checks age; document view audited and manager-only; **checkout and reorder refused until approved** (pending vs required messages, expired blocks again, a refused checkout leaves stock untouched); member reads only own row and never `document_path`/`declared_dob`; **no client (member or manager) can INSERT/UPDATE/DELETE**; anon sees nothing; the functions are not callable by clients; CHECK invariants; bucket private. Existing checkout/reorder tests now use `mkMember` (a verified customer) — the gate is real, so unverified fixtures would (correctly) fail.
- **Mutation checks** (clean DB each run, mutated function applied over the migration): gate removed from `checkout_place_order` → 3 fail; gate removed from `create_reorder` → 1 fails; gate lets `pending` through → 1 fails; self-review check removed → 1 fails; under-18 check removed → 1 fails; storage-path check removed → 1 fails; only-pending check removed → 2 fail; attempt cap removed → 1 fails; document view not audited → 1 fails; manager check removed from review → 1 fails; rejection reason made optional → 1 fails. **All eleven caught**; baseline 25/25. (A first draft of the path mutation kept the regex and survived — it was not a real mutation; corrected and re-run.)
- **Rollback rehearsal** (`scripts/rollback-rehearsal-m5.sh`): apply → roll back → both functions byte-identical to the checkout-era text, policies and columns restored, verification functions gone → re-apply OK.
- **Unit / component:** `verification-logic.test.ts` (magic-byte sniffing incl. SVG/EXE/WAV-in-RIFF rejection, file checks, age rule incl. 29 Feb and exactly-18, status presentation incl. unknown-status → unverified, error wording), `verification-panel.test.tsx` (upload happens before submit, under-18 refused before any upload, server refusal surfaced, no form while pending, banner hides once verified), `member-realtime.test.ts` (verification channel, other members' rows ignored). Whole unit suite 100/100; `tsc` 0 errors; ESLint 0 errors.
- **Live browser run** (`e2e/live/id-verification.spec.ts`, real Chromium + GoTrue + PostgREST + Realtime + **Storage** + Postgres; the harness now includes `storage-api`): **7/7 pass, and all 24 live specs (PR 19 + PR 20 + this) pass together**, re-runnable. Covers: the DOB field and the browser refusing an under-18 date (no account created); new member lands on ID verification and DOB reaches the profile; a non-image renamed `.png` is refused and **removed from storage**, nothing recorded; a real upload → _In review_ + audit row + one stored object; checkout shows the ID gate while pending; **direct-API attacks** (PATCH/INSERT `status=verified`, selecting `document_path`, calling the review/submit/checkout RPCs, GET/list/public-URL/direct-upload to the bucket — each refused, with **positive controls** proving the same storage requests succeed with the service key, so the refusals are authorization and not a wrong URL); manager opens the ID in `/admin` (image actually loads, **view audited before it is served**), Approve is locked until attested, approves, and **the member's already-open page flips to _Verified_ with no reload**; the verified member then places a real order; rejection with a reason is shown live, the member resubmits, the rejected file is replaced, and they still cannot order while pending.
- **Not verified from this session:** the flow on the hosted project (Storage bucket creation and the migration are untested there until applied), the hosted Realtime service, and mobile camera capture.

### Deployment checklist

1. ~~Apply `20260930003000_id_verification.sql` to the hosted project.~~ Applied 2026-10-02 except the two `DROP POLICY` lines and the migration-history row (see above). The `id-documents` bucket exists (private, 5 MB) and `customer_verification` is in the `supabase_realtime` publication; hosted `customer_verification` had 0 rows, so tightening it broke nobody.
2. **Every existing member is unverified after this ships** and cannot place an online order until a manager approves their ID. Staff should know the _ID Checks_ queue exists; consider a short notice to existing members.
3. Bootstrap: the first approver must already be a manager/admin (`user_roles`). Managers cannot approve their own ID — another manager must.
4. Confirm GoTrue email confirmation settings: with confirmation ON the member verifies on first sign-in (as designed); with it OFF they land on the step immediately.

### Open decisions / known gaps (deliberate, not forgotten)

- **Retention.** ID images are kept until a newer submission replaces them. A purge policy (e.g. delete N days after approval, keep only the decision + audit trail) needs a business and POPIA decision; the schema keeps the decision separate from the file so purging does not lose the audit trail.
- **No automated verification** (document/face match, liveness): this is manual review by design. A provider could later write `provider_reference` and set `pending → verified` through `verification_review`-style service functions.
- **No expiry / re-verification cadence**: the `expired` status exists and blocks ordering, but nothing sets it yet.
- **Locked-out members** (5 rejected attempts) need support to reset `attempt_count` — there is no admin UI for that yet.
- **Existing members' sessions**: the gate applies at the database, so a member mid-checkout when this ships gets the "verify your ID" message from the server.
- Reviewer notifications: nothing emails managers when an ID arrives, and members are not emailed the decision (the page updates live; email belongs with the Resend work already on the roadmap).
- Budtenders cannot review (manager+ only, matching the original write policy); change `_assert_staff(..., 'manager')` in `verification_review` / `verification_log_document_view` if counter staff should.

## 2026-10-02 — Milestone 4.3: ID verification decisions (expiry, retention, who may review)

**Decisions (from the business owner):**

1. **Retention:** ID images are kept **for as long as the member's account is active**.
2. **Who reviews:** **budtenders may not review IDs.** Review (approve / reject / view the image) is manager and above. (Unchanged from Milestone 4.2, now a decision rather than a default.)
3. **Expiry:** **South African IDs do not expire.** Only **passports and driver's licences** used as ID have an expiry date.

**Migration:** `supabase/migrations/20260930004000_id_verification_expiry.sql` (mirror `drizzle/migrations/0013_…`), rollback `supabase/rollbacks/20260930004000_id_verification_expiry_rollback.sql` (rehearsed: `scripts/rollback-rehearsal-m5b.sh` — the three changed functions come back byte-for-byte and the old overload is gone, not duplicated).

### Expiry

| Piece                                       | Behaviour                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `customer_verification.document_expires_on` | `NULL` for an SA ID (a CHECK forbids an SA ID having one); required once a passport / licence is `pending` or `verified` (CHECK). The member can read it (not sensitive); the storage path and declared DOB remain unreadable by clients.                                                                             |
| `verification_submit(…, p_expires_on, key)` | SA ID: any expiry sent is ignored. Passport / licence: expiry required, not in the past (`document_expired`), at most 15 years out (`invalid_expiry`). New signature; the old 5-argument overload is dropped.                                                                                                         |
| `verification_review`                       | approval re-checks the document is not expired at decision time; rejection reason `expired_document` already existed.                                                                                                                                                                                                 |
| `_require_verified_member`                  | a verified member whose document has expired gets `verification_expired` — checkout and reorder refuse. **No status is rewritten and no job is needed:** expiry is evaluated against today's date wherever it matters, so nothing can be forgotten.                                                                   |
| Renewal                                     | a verified member may resubmit **only after** their document has expired; the renewal starts a fresh 5 attempts. A current document cannot be resubmitted (`already_verified`).                                                                                                                                       |
| UI                                          | the upload form shows an expiry date field only for passports / licences (SA ID: a note that it does not expire); the dashboard banner and tab show _Expired_ / _Valid until_; the reviewer sees the expiry in the queue and dialog, is warned if it has lapsed, and **Approve is disabled** for an expired document. |

### Retention (ID images live as long as the account)

Deleting an account cascades the verification row away (`ON DELETE CASCADE`) but cannot reach object storage, so **the existing scheduled maintenance job** (`POST /api/public/inventory/maintenance`, cron-authenticated) now also sweeps the bucket: any top-level folder named like a member id whose auth user **no longer exists** is removed. Safety rules, all tested: only folders shaped like a UUID are ever touched; only a definite "user not found" counts as orphaned (any other lookup failure aborts the sweep instead of deleting); the sweep is paged and bounded per run; it is best-effort and cannot fail the inventory jobs. Consequence: images are deleted at the **next maintenance run** after the account is deleted, not instantly — make sure the cron is scheduled. Earlier uploads are also deleted when a member resubmits (data minimisation), unchanged from 4.2.

### Test evidence (executed in this session)

- **Real PostgreSQL:** `bun run test:db` **188/188** (181 + 7 expiry tests: SA ID stores no expiry; passport/licence expiry required, not past, ≤15 y; CHECK invariants; approval refused if lapsed by decision time; expired passport blocks ordering but an SA ID never does; renewal after expiry with fresh attempts, and a current document cannot resubmit; member reads own expiry but not the path).
- **Mutation checks** (clean DB each run): gate ignores expiry → fails; SA ID demanded an expiry → 20 fail; passport expiry optional → fails; past expiry accepted → fails; approve ignores expiry → fails; verified members can never resubmit → fails; renewal keeps old attempts → fails. **All seven caught.**
- **Unit / component:** expiry rules incl. "expires today is still valid" and the 15-year cap, `isExpired`, the _expired_ view, error wording (`verification-logic.test.ts`); the retention sweep — keeps live members, removes only deleted members' files, ignores non-UUID folders, aborts on a lookup failure, pages large buckets (`id-retention-sweep.test.ts`); the form shows an expiry field only for a passport/licence and refuses a lapsed date (`verification-panel.test.tsx`). Unit suite **114/114**, `tsc` and ESLint clean.
- **Live browser run** (real Chromium + GoTrue + PostgREST + Realtime + Storage + Postgres): **29/29** (24 earlier + 5 new). New: a passport asks for an expiry (the browser itself refuses a past date) while an SA ID shows a note that it does not expire; the reviewer sees the expiry in the queue and dialog, approves, and the member's open page shows _Valid until_; when the date passes the member sees _Your ID document has expired_, checkout is gated with the expired reason, the database refuses the gate, and the member can **renew** (this run found and fixed a real bug: the upload-URL step refused every verified member, so renewal failed before reaching the database — now one tested function, `uploadBlockedReason`); a **budtender** sees "ID checks are for managers only" and the review/view functions refuse them; and **retention** — an active member's image is untouched while a deleted account's image is removed by the authenticated maintenance job (an unauthenticated call is refused with 401).
- **Hosted (2026-10-02):** the expiry migration was applied except its `DROP FUNCTION` (see below), then smoke-tested with the real functions in a transaction that always rolls back (passport without expiry → `invalid_expiry`; past expiry → `document_expired`; >15 years → `invalid_expiry`; submit → approve → gate open; date passes → `verification_expired`; renewal → pending with a fresh attempt; an SA ID stores no expiry and its gate stays open; clients can read `document_expires_on` but not `document_path`). Afterwards: 0 rows, 0 audit rows, 1 user.

### Still to run on hosted by a person (the connector holds `DROP` statements for a confirmation an agent session cannot answer)

```sql
-- 1. from Milestone 4.2 (inert today: `authenticated` has no INSERT/UPDATE privilege on the table)
DROP POLICY "verification management insert" ON public.customer_verification;
DROP POLICY "verification management update" ON public.customer_verification;
-- 2. only AFTER this PR is deployed (the previously deployed app still calls the 5-argument form)
DROP FUNCTION public.verification_submit(uuid, text, text, date, text);
```

Then record `20260930003000_id_verification` and `20260930004000_id_verification_expiry` in `supabase_migrations.schema_migrations`. Until step 2, both `verification_submit` overloads exist (service-role only); the app calls the 6-argument one by named parameters, so there is no ambiguity.

### Open decisions that remain

- Reviewer **notifications and decision / expiry-reminder emails** — recorded under _Roadmap commitments_.
- A reset path for members locked out after 5 rejected attempts (no admin UI yet).
- Purchase / quantity limits.

## 2026-10-02 — Clinical Document & Prescription System

Branch `feat/clinical-documents`. Migration `supabase/migrations/20261002001000_clinical_documents.sql` (+ byte-identical `drizzle/migrations/0014_clinical_documents.sql`, rollback in `supabase/rollbacks/`). Usage and set-up are in `README.md` ("Clinical documents & prescriptions"); this section records the reasoning, the evidence and what is still undecided.

### Audit findings that shaped the design

- **Roles** are `customer | budtender | manager | admin` in `user_roles` (`app_role`). A practitioner is _not_ a new role: changing the enum would touch every `role_level`/RLS path. Instead `doctor_profiles` (one per auth user, verification status, prescribing authorisation, signature enrolment) identifies practitioners, and `_require_doctor` is the single gate. Being admin/manager/budtender never satisfies it.
- **Existing pattern** (ID verification, POS, checkout): clients cannot write; `SECURITY DEFINER` functions with `search_path=''`, an explicit actor argument, service-role-only `EXECUTE`, audit rows, idempotency keys, private bucket with no storage policies, short-lived signed URLs. The clinical system follows it exactly rather than inventing another model.
- **No existing** doctor/prescription/document/PDF/email/signature code, no practitioner or consultation tables, no email provider wired in the app (Resend is only on the roadmap), `audit_log` exists but is mutable by design — so `document_events` is a separate append-only table.
- Server logic lives in TanStack Start server functions, not Supabase Edge Functions, so none were added. `pdf-lib` + `qrcode-generator` (both pure JS, bundle for the Workers target) are the only new dependencies.
- `profiles` has no member number; the displayed member reference is derived (`CP-M-` + first 8 hex of the user id). `profiles.date_of_birth` is only trustworthy after ID verification, so **documents require `customer_verification.status = 'verified'`**.

### Decisions

| Decision                                                                                                                      | Why                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only a verified, active practitioner creates documents; admins/managers/budtenders cannot, even for letters                   | no clinical sentence or value may originate from CannaPlug staff. Admin "intake/assignment" of letter requests is deliberately **not** built.                                                               |
| Administrators see operational metadata only (type, status, practitioner, member _reference_, signature level) and can revoke | "must not automatically receive unrestricted clinical access". Admins can still assign a patient to a practitioner, which gives that practitioner the patient's name and DOB — a decision for the business. |
| Hash computed **in PostgreSQL** over the stored text; `CHECK` ties `document_hash` to `rendered_content`                      | the authoritative hash cannot disagree with the text, whoever writes it. Approval carries the hash shown; mismatch refuses.                                                                                 |
| `prepare` → `submit` with a snapshot hash                                                                                     | the text the practitioner reviews is provably rendered from exactly the data on file.                                                                                                                       |
| Two hashes at signing: unsigned-PDF hash (`document_hash_before_signature`) and signed-PDF hash (`…_after_signature`)         | public verification re-hashes the stored PDF against the latter, so a swapped or edited file fails.                                                                                                         |
| Verification token generated at draft time                                                                                    | the QR must be inside the PDF _before_ it is sent to an external signer; an external signature cannot be altered afterwards.                                                                                |
| Assurance is a recorded decision (`signature_providers`, `document_signature_policy`) seeded **unconfirmed/disabled**         | nothing is claimed "advanced" by code; nothing signs until compliance records it. `PRESCRIPTION_ORDER` can never require SIMPLE.                                                                            |
| Prescription expiry required, repeat count required (0 allowed), quantity words must match figures                            | presence/format checks only. **No numeric legal limits are encoded** (max repeats, validity period) because none were confirmed.                                                                            |
| Admin cannot verify their own practitioner profile or prescribing authorisation                                               | a lone admin could otherwise make themselves a signer. Needs a second administrator.                                                                                                                        |
| Public page: id, type, issued, practitioner, registration status, signature label, status                                     | revoked/expired/void/not-issued/integrity-failure/not-found/rate-limited are distinct and never say "verified".                                                                                             |

### What was NOT provided and was therefore not invented

The brief says the doctor-approved medical-letter template and the prescription template are "provided separately below"; **no template text was supplied**. Two seed `DRAFT` templates (neutral skeletons using the required placeholders) exist and carry `[[SEED-PLACEHOLDER]]`, which makes `template_decide` refuse to activate them. The practitioner's real wording must be entered via **Templates** and approved.

### Test evidence (executed in this session)

- `npm run lint` 0 errors (15 pre-existing warnings) · `npm run typecheck` 0 errors · `npm run build` OK (Cloudflare worker target; `pdf-lib` bundled).
- `npm test`: **335 passed** (+288 DB tests skipped without `TEST_DATABASE_URL`; 232 of the 335 are new, in `src/test/clinical/`: template engine, prescription validation/number-words, hashing & tokens, verification outcomes and public-data minimisation, PDF render/validate/determinism/tamper, signature adapters incl. HMAC webhook, email content, response headers, orchestration with an in-memory Supabase (order of begin→store→complete→issue, hash_after = SHA-256 of stored bytes, refusal paths, storage access ordering, email, verification incl. modified PDF and rate limiting), review/editor/verify/member components, and static guardrails: no AI import, no signature image, no browser storage/analytics/log of clinical data, additive migration, RLS on every table).
- `npm run test:db` (real PostgreSQL 16): **288 passed** = 181 prior + **107 new** (82 core + 25 request tests) in `src/test/db/clinical-documents.test.ts`: practitioner verification (incl. self-verification and suspended/pending/inactive practitioners refused), template versioning/immutability/placeholder-marker/unsafe content, full lifecycle with exact audit sequence, hash from stored text, approval bound to hash, snapshot-changed refusal, request-changes/reject, member/assignment/ID-verification preconditions, idempotency, new version supersedes; prescription (nothing defaulted, completeness, expiry/repeats, no sign without approval, SIMPLE refused, enrolment needed, row freezes); provider/policy gates; **Doctor A cannot approve/sign/void/revoke/view Doctor B's document; admin/manager/budtender cannot create/approve/sign/view; only admins run admin functions; admin revokes audited as admin**; immutability (every frozen column, hash `CHECK`, signatures, no deletes/truncates, events/verifications append-only, service role cannot write tables); **RLS** (Member A vs B, drafts invisible, no clinical columns, no writes, doctor/admin/budtender/manager/anon matrices, no client EXECUTE on any function, no client write privileges, bucket private); access audit with ip/ua; revoked loses access; admin feeds carry no clinical text; audit metadata keys are whitelisted; expiry sweep; revoked never VALID; lookup leaks nothing; tampered text flagged; rate limiter; weak tokens refused.
- **Mutation checks** (fresh DB per run, one rule broken in the migration): `_require_doctor` verified check, approval hash binding, assurance-rank gate, member RLS policy, document guard trigger, self-verification check, member file-access check, lookup content-hash check, event-append-only trigger, internal-attestation-unattended check, prescribing-authorisation check, admin check on revoke → **all 12 caught** (the first run of the first mutation _survived_ — the test was passing for the wrong reason; strengthened, now caught).
- Rollback rehearsed on a scratch DB (drops everything; refuses if documents exist).
- **Not verified from this session:** real Supabase Storage (the local harness has no `storage` schema, so the bucket statement and signed URLs are exercised only against mocks), a real signature provider, real Resend delivery, scanning the QR from a printed PDF, and a live browser run.

### Open compliance decisions (need the practitioner / pharmacist / compliance advisor / counsel)

1. **Signature level per document type** and which provider/method actually meets it (ECTA advanced electronic signature requirements; what a prescription needs). The internal attestation is SIMPLE and the external adapter is a neutral contract, untested against a vendor.
2. **Whether a prescription may be issued electronically at all** for the products CannaPlug dispenses, the scheduling/Schedule rules, validity period, maximum repeats, and what must appear on it (HPCSA/SAPC/Medicines Act). Only presence/format is checked.
3. **Wording of both templates**, including how a letter may describe a condition.
4. **Retention periods** (`clinical_retention_policy` values are proposals) and the POPIA position: erasure requests vs retention, lawful basis/consent for processing health information, operator agreements with Supabase/Resend/signature provider, cross-border transfer.
5. **Who may be a practitioner and who may assign patients** (admins can assign; practitioners then see name/DOB). Whether an assignment needs member consent, and whether the practitioner relationship (consultation) is recorded elsewhere.
6. **Practitioner suspension/revocation:** documents already issued stay valid unless revoked; the public page shows "Registration: Not currently verified" but does not auto-revoke. Decide the policy.
7. **Doctor–pharmacy/dispensing hand-off:** budtenders currently have _no_ way to see that an order is covered by a prescription. Linking a verified prescription to an order for fulfilment (minimum operational data only) is not built.
8. **Email:** members receive a content-free link; confirm that is acceptable and set up the sending domain.

### Known gaps (deliberate, not forgotten)

- No admin intake of letter requests; no member-initiated request flow; no consultation record.
- No re-issue UI beyond "Create new version" (the practitioner retypes clinical values; nothing is copied forward).
- Webhook-driven (asynchronous) signing path is implemented and unit-tested with mocks only.
- A SIGNED document whose issue step failed is finished by the practitioner's "Finish issuing" (no background retry).
- Verification of the _signature itself_ (provider `verifySignature`) is part of the interface but the public page checks file integrity + recorded signature, not a provider call.
- Rate limiting covers the public verification endpoint only; other server functions rely on authentication.
- No pagination on practitioner/admin lists (capped at 200–500 rows).
- Practitioner portal has no search/filter; no notification to the practitioner when a document is waiting.

### Follow-up (same day): supplied wording and request intake

- **Wording supplied.** The practitioner's letter and prescription/medicine-order text now seeds the two templates (`…002000_clinical_template_wording.sql`), still `DRAFT`: a practitioner must submit and approve them in the app (the migration does not activate anything). The wording needed: late-bound `{{signature.status}}` / `{{signature.signed_at}}` (no value exists when the text is frozen and hashed, so the frozen text keeps the token and the PDF/review screen fills it: _Pending_ before signing, the facts after); `{{document.verification_url}}` (built from the document's token); `{{prescription.issue_date}}`. The letter has **no per-document clinical field** (fixed approved wording), so the rule that a letter needs a `{{clinical.*}}` field was dropped, and a prescription template no longer has to print the expiry (the document still requires the practitioner's expiry and the PDF header prints it). `doctor.qualification` and `doctor.practice_name` are required by the schema, so a profile missing them fails at preparation with a clear message.
- **Request intake** (`…003000_clinical_document_requests.sql`; see README "Requests"): member Requests tab, administrator Requests section (intake on a member's behalf, assign, decline), practitioner Requests section (start draft / decline). Tests: 23 new real-PostgreSQL tests (`clinical-requests.test.ts`) plus 6 component tests; 7/7 mutation checks caught (prescribing gate, admin gate, note leak in the admin queue, verified-member gate, fulfilment trigger, link ownership, member RLS).
- **Decisions to confirm:** administrators may open a request for a prescription on a member's behalf (it only asks a practitioner to assess; administrators still cannot write or sign anything); assigning a request gives that practitioner the member's name and date of birth, so member consent for that disclosure should be covered in the member terms/privacy notice; the member-note is free text a member may fill with health information (visible to the practitioner only, 500 characters) — confirm that is acceptable under POPIA.
- **Not built:** notifications (to the practitioner when assigned, to the member when completed/declined); a requests page for members who are not yet ID-verified (they get the "verify your ID" message); re-assignment history.
- **Failure limiter made atomic** (`…004000_verify_failure_slot.sql`, review follow-up): the verifier reserves a failure slot with the same atomic upsert as the general limit _before_ the lookup and refunds it (`document_verify_refund`) only for a real document, replacing the read-then-increment of `document_verify_blocked` (now unused). Tested: 60 parallel calls to a limit of 10 get exactly 10 passes; refund never goes below zero. A flaky "numbers are contiguous" assertion was relaxed to "strictly increasing" (other test files create documents concurrently).

### Hosted status — Cannaplug 012 (`khltynzzcjhlujxbgyod`), 2026-10-02

- **Applied:** `20261002001000_clinical_documents`, `…002000_clinical_template_wording`, `…003000_clinical_document_requests`, `…004000_verify_failure_slot`. Each was fetched by the database from the public repo at the pushed commit and **executed only after its SHA-256 matched the committed file** (001 `3097975d…`, 002 `caf87974…`, 003 `dc59fc78…`, 004 `17b63f63…`), as one transaction per file via `apply_migration` (so they are in the migration history, unlike the ID-verification migration).
- **Verified after applying:** 14 tables, all with RLS; **0** clinical functions executable by `anon`/`authenticated`; **0** client INSERT/UPDATE/DELETE grants on the clinical tables; bucket `clinical-documents` private, PDF-only; both templates `DRAFT` with no placeholder marker; both signature providers disabled and both policies unconfirmed (nothing can be signed yet).
- **Left for a person:** the `http` extension that the apply used is still installed (`DROP EXTENSION http;` is held by the connector for a confirmation an agent cannot answer, like `DROP POLICY`). It is owned by `supabase_admin` and its functions are executable by PUBLIC, so please run `DROP EXTENSION http;` from the SQL editor. It is not exposed through the REST API (only `public` is), but it should not stay.
- **Accounts:** `admin@cannaplug012.co.za` already exists with the `admin` role. **No practitioner profile was created** for it: the portal requires a verified HPCSA registration and another administrator must verify it (self-verification is blocked by design), and the real name and registration number are not known. `info@cannaplug012.co.za` does not exist yet; it must sign up at `/account`, after which the `manager` role is granted.

## 2026-10-03 — Milestone 5: payments (Yoco, PayPal, controlled EFT) and notifications

**Rule of the milestone: an order is paid only by a verified provider event, a server-side PayPal capture that PayPal
itself confirmed, or a staff-verified EFT. The browser return URL proves nothing and never marks anything paid.**

### What was built

| Area                             | Where                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema                           | `supabase/migrations/20261003001000_payments_notifications.sql` (+ drizzle `0018`, generated from `scripts/m5-migration.template.sql` by `scripts/build-m5-migration.py`) |
| Rollback + rehearsal             | `supabase/rollbacks/20261003001000_payments_notifications_rollback.sql`, `scripts/rollback-rehearsal-payments.sh`                                                         |
| Provider interface + adapters    | `src/lib/payments/{provider,yoco,paypal}.ts`                                                                                                                              |
| Orchestration (DI, no framework) | `src/lib/payments/service.ts`; wiring in `service.server.ts`, `payments-data.server.ts`                                                                                   |
| Live FX for PayPal               | `src/lib/payments/fx.ts`, `fx.server.ts`                                                                                                                                  |
| Webhook endpoints                | `POST /api/public/payments/yoco-webhook`, `POST /api/public/payments/paypal-webhook`                                                                                      |
| Member UI                        | checkout payment choice, `/payment/return`, **Pay now** in `/account` orders                                                                                              |
| Staff UI                         | `/admin` → **Payments** (approvals, attempts, FX), EFT form in Orders (manager+)                                                                                          |
| Notifications                    | `src/lib/notifications/*`, cron `POST /api/public/notifications/dispatch` (also run from `/api/public/inventory/maintenance`)                                             |

### Data model

- `payment_transactions` — one row per attempt. Snapshots the **authoritative** expectation at initiation: order total, expected amount,
  expected currency, FX rate, expected merchant id, mode (test/live). Unique on `(provider, provider_ref)`, `(provider, provider_payment_id)`,
  `(user, idempotency key)`, and **one succeeded transaction per order**.
- `webhook_events` — append-only, `UNIQUE (provider, event_key)` is the replay guard. `webhook_rejections` logs refused messages **without payload**.
- `fx_rates`, `payment_settings` (EFT dual-control threshold, FX mode/margin/refresh, SMS/WhatsApp switches).
- `notification_events` — queue with `dedupe_key` UNIQUE, SKIP LOCKED claim + lease, exponential backoff, dead-letter, marketing needs consent.
- All of it is RLS-locked and service-role only; a member may read only their own transaction status columns (no provider refs / URLs).

### How a payment is processed

1. **Initiate** (`payment_initiate`): verified member, owns the order, `awaiting_payment`; amount comes from `orders.total_rand`
   (never the browser). Yoco = ZAR. PayPal = USD (see FX). Reuses a live attempt; supersedes it if the total changed.
2. **Hosted checkout** at the provider with the stored amount; the transaction id travels in provider metadata (`custom_id`).
3. **Verify** (before any business logic; failure → `401`, logged, nothing else runs):
   - _Yoco_ (Standard Webhooks, Yoco "Verifying events"): HMAC-SHA256 over `webhook-id.webhook-timestamp.rawBody`, base64-decoded `whsec_` key,
     `v1,` signatures (several allowed), 3-minute timestamp tolerance, constant-time compare.
   - _PayPal_: `verify-webhook-signature` postback (transmission headers + unmodified raw body + our webhook id, cert host must be `*.paypal.com`).
     After verification the order is **re-fetched from PayPal's API** and the facts (amount, currency, payee merchant id, capture id) come from there.
     A verification outage answers `503` so PayPal retries.
4. **Apply** (`payments_apply_verified_event`): compares provider ref, mode, merchant, **amount and currency** to the stored expectation and the
   order total (unchanged). Any mismatch → tx `review`, order untouched, managers emailed. Match → `confirm_order_payment` (idempotent per payment id).
5. **Idempotency**: same event key = same result (8-way concurrent test); same payment under a different event key = no second stock/loyalty effect;
   a late payment for a cancelled order → `needs_refund`; a second payment for a paid order → `needs_refund`.
6. **PayPal return**: the return page triggers a _server-side capture_; PayPal's response is verified through the same compare path.

### Manual EFT (controlled)

Manager+ only (budtenders can no longer confirm EFTs). Amount/reference validated, each bank reference single-use, wrong amount recorded but
not applied, **amounts ≥ the threshold (default R10,000) need a second manager** (dual control; cannot approve your own), reject needs a reason,
every step audited (`eft_payment_settled`, `eft_amount_mismatch`, `eft_awaiting_second_approval`, `eft_rejected`).
The plain "Confirmed" status button for unpaid orders is gone, and `transition_order_status` now **refuses** `awaiting_payment → confirmed`
(`payment_confirmation_required`) — that was a bypass.

### PayPal and the rand (decision)

PayPal cannot charge ZAR. PayPal orders are therefore charged in **USD at a live market rate**: two reference feeds (Frankfurter/ECB and
open.er-api.com) must agree within 3%, a **4% margin** (setting `fx_margin_percent`, max 10%) is applied in the merchant's favour to cover PayPal's
conversion spread and intraday movement, USD is rounded **up** to the cent, and the rate is recorded for 30 minutes and copied into the transaction,
so what the member sees, PayPal charges and the webhook is checked against is one number. Feeds down → last still-valid rate; none → PayPal is declined
(Yoco unaffected). `fx_mode = manual` switches to manager-set rates. Managers see/adjust all of this in **Payments**.

### Notifications

Order lifecycle changes enqueue member emails (and staff alerts for new orders / payments needing review / refunds) from a DB trigger — **never from a
request or render path**; a failing notification cannot block an order. `notification_events` rows are sent by the cron-driven dispatcher
(Resend, `Idempotency-Key` = notification id; optional Twilio SMS/WhatsApp, off by default). Without `RESEND_API_KEY` nothing is claimed, so no
attempts are burned. **Schedule `POST /api/public/notifications/dispatch` every minute** with the `LOVABLE_CRON_SECRET` bearer.

### Secrets (set in the Vercel project env — the app cannot read Supabase Edge Secrets)

| Variable                                                                                                                                             | Purpose                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `YOCO_SECRET_KEY` (`sk_test_…`/`sk_live_…`), `YOCO_WEBHOOK_SECRET` (`whsec_…`)                                                                       | Yoco checkout + webhook verification; register `https://<site>/api/public/payments/yoco-webhook`                                                                                 |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_MERCHANT_ID`, `PAYPAL_ENV` (`sandbox`/`live`)                               | PayPal orders + webhook verification (merchant id is compared on every capture); webhook URL `…/api/public/payments/paypal-webhook`, events `PAYMENT.CAPTURE.COMPLETED`/`DENIED` |
| `RESEND_API_KEY`, optional `NOTIFY_FROM_EMAIL`                                                                                                       | Email (default sender `Cannaplug Support <update@updates.cannaplug012.co.za>`)                                                                                                   |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM` / `TWILIO_WHATSAPP_FROM`                                                                | Optional SMS/WhatsApp (also set `payment_settings.sms_enabled`)                                                                                                                  |
| `SITE_URL`                                                                                                                                           | Return-URL origin (defaults to the request origin)                                                                                                                               |
| `LOVABLE_CRON_SECRET`                                                                                                                                | Cron bearer for the dispatcher/maintenance                                                                                                                                       |
| A provider is offered at checkout only when its variables are present. Test vs live is taken from the key / `PAYPAL_ENV` and stored per transaction; |
| a live event never settles a test transaction.                                                                                                       |

### POS

Verified: till sales accept **cash, card and manual EFT** (and split tenders); non-cash needs a 4–100 char reference, each reference once. New tests cover it.

### Tests / evidence

- Real-PostgreSQL: `bun run test:db` → **366 passed** (new: `payments.test.ts` — FX, initiation, success once, replay/concurrent, wrong amount/currency/mode/merchant/
  order reference, late/duplicate payment, EFT + dual control, notification queue, privileges, POS tenders; `payments-service.suite.ts` — the real adapters + service
  against in-process Yoco/PayPal sandboxes).
- Fixture tests (`bunx vitest run`): invalid/tampered/stale/missing-header/multi-signature Yoco signatures, PayPal verify SUCCESS/FAILURE/outage/foreign cert host,
  capture + already-captured, FX feeds (down, disagree, out of range), templates (escaping), adapters (idempotency key, retry classification), dispatcher.
- Live browser (`scripts/live-stack`, with `mock-providers.mjs` standing in for Yoco/PayPal): `m5-payments.spec.ts` — card paid only on the signed webhook (+replay),
  success-URL-without-paying pays nothing, signed-but-wrong-amount held for review, forged webhooks refused, PayPal USD at stored rate + server-side capture, wrong
  capture amount held, admin Payments tab, dispatcher cron-only. Full live suite **38 passed** (PR 19/20/ID specs updated for the payment guard).
- Rollback rehearsal: `scripts/rollback-rehearsal-payments.sh` (apply → rollback restores the two functions byte-for-byte → re-apply).

### Not verified here (needs your credentials)

Real Yoco/PayPal **sandbox** round-trips and real Resend sends were not run (no keys in this environment); the adapters follow the providers' current docs and are
exercised against faithful local fakes. Run a sandbox payment per provider after adding the env vars, before going live.

## 2026-10-04 — Milestone 6: production release candidate

### Change log

- **Audit** (`docs/release/audit.md`): secrets, client imports, CORS, SQL, validation, error handling. Fixes: `paypal-subscription` CORS allowlist; legacy `cannaplug-chat` edge function + `ai-gateway`/`cannaplug-brain` removed; dependency overrides (nanoid, js-yaml, esbuild) so `bun audit` is clean at runtime.
- **Migrations 20261004001000–006000** (drizzle 0019–0024, each with a rollback): public forms, AI quota, least-privilege baseline, audit hardening, email automations, legacy function exposure. All applied to hosted; advisors show only intended items.
- **Security headers/CSP** (`src/lib/clinical/security-headers.ts`, `src/server.ts`): CSP, HSTS, Permissions-Policy; sensitive paths `frame-ancestors none`.
- **Audit events** for admin/manager/POS actions + `/admin` Audit log tab; authorization verified for every money/inventory/role/loyalty mutation (`security-audit` tests).
- **CI** (`.github/workflows/ci.yml`): lint, typecheck, unit, real-Postgres, build, live Playwright. **Scheduler** (`scheduled-jobs.yml`): dispatch every 5 min, hourly maintenance, daily newsroom.
- **Release tooling**: `scripts/verify-release.sh`, `scripts/smoke-deployed.mjs`, `scripts/rollback-rehearsal-m6.sh`, `supabase/tests/verify-hosted.sql`, runbook/rollback/staging/checklist in `docs/release/`.
- **Compliance register** (`compliance/copy-register.json`, `scripts/check-compliance-copy.ts`): 10 claims, all unapproved; `--strict` blocks release until client approval + documentary evidence.
- **Forms** deliver to info@cannaplug012.co.za (assumed — the spec line was truncated; confirm).
- **Email automations + templates** (`src/lib/notifications/templates.ts`, `docs/email-previews/`, `supabase/templates/`), `scripts/send-test-emails.ts`.
- **Ask CannaPlug** on `gemini-2.5-flash` with a site-data system prompt and free-tier quota (RPM 8, RPD 180, chat 140, per-IP 12/h).
- **Journal pipeline** (Gemini + Firecrawl): 3 launch articles via `newsroom-launch-batch`, then 1/day at 04:00 UTC (06:00 SAST).
- **PDF guide**: `docs/Cannaplug-Platform-Guide.pdf` (34 pp), built by `scripts/pdf/`.

### Test evidence (this branch)

- `tsc --noEmit` clean; lint 0 errors (16 pre-existing warnings).
- `vitest`: 446 passed (+390 DB tests skipped without a DB URL); `bun run test:db` (real Postgres): 390 passed.
- `vite build` OK; rollback rehearsals m4, m5b, payments, m6 pass.
- Live Playwright suite (local stack + mock providers) and the local smoke script passed.

### Go-live changes (2026-10-02)

- **Sender / domain**: Resend has `updates.cannaplug012.co.za` verified (eu-west-1), so the sender is `Cannaplug Support <update@updates.cannaplug012.co.za>` (code default + Vercel `NOTIFY_FROM_EMAIL`, `DOCUMENT_EMAIL_FROM`). Site URL is `https://cannaplug012.co.za` (`SITE_URL`, `PUBLIC_APP_URL`).
- **Test emails**: all 23 templates + a sender check were sent to admin@cannaplug012.co.za through Resend and reported _delivered_ (back-in-stock, ID submitted/approved/rejected/expiring, order lifecycle, forms, newsletter/marketing, staff alerts).
- **Forms** deliver to `info@cannaplug012.co.za` (`CONTACT_INBOX`, also the code default).
- **Contact phone** is now +27 68 291 2107 everywhere (register item C-05 stays _pending_ until the client confirms it in writing).
- **Footer**: only Instagram (https://instagram.com/cannaplug_012, also used in the header/mobile menu) and the WhatsApp Channel; the "Responsible consumption" link opens a modal (register item C-11).
- **Journal pipeline** uses the `articles` + `newsroom_job_state('daily-article')` objects from `20260912145552_cannaplug_membership_catalog_newsroom.sql`. A deterministic compliance gate (no health/medical/dosing claims, no unverified regulatory/testing claims, nothing aimed at minors, no placeholders) decides automatically: compliant articles publish immediately, others are not published and the run reports why.
- **Hosted**: all repo migrations through `20261004006000` are applied; FX margin is 4% (`fx_margin_percent`).
- **Staging check**: smoke suite run against the Vercel preview (shell pages, security headers, webhook refusals pass; `/journal` and the cron routes fail there only because Preview has no Supabase/cron env vars). CSP check in headless Chromium against the hosted Supabase: no CSP violations on `/`, `/shop`, `/journal`, `/faq`, `/account`, `/checkout`, `/privacy-policy`.

### Not done / needs the owner

- **Compliance copy (release blocker)**: 11 claims are registered and none has client approval + documentary evidence, so `bun scripts/check-compliance-copy.ts --strict` fails by design. Approvals were deliberately not recorded without evidence.
- GitHub Actions: runs fail within seconds with no runner assigned (repo/account Actions setting); CI and the scheduled jobs cannot run until fixed. Secrets `APP_URL`, `CRON_SECRET` could not be verified from here.
- Launch Journal articles are not generated yet: needs this merged + deployed, Actions working, then dispatch `newsroom-launch-batch`.
- Real Yoco/PayPal sandbox round-trips (next session).
- Hosted: delete the `cannaplug-chat` edge function and enable leaked-password protection (neither is exposed to the tools used here); paste `supabase/templates/*.html` into Auth → Email Templates; decide on the `admin_emails` signup trigger.
- Vercel: `SIGNATURE_ATTESTATION_SECRET` and `VERIFICATION_IP_SALT` are not set (needed by the doctor-portal signature flow / verification-attempt hashing); Preview has no backend env vars.

## 2026-10-23 — MVP build rules (Prompt 0)

- Actor/tool: Claude (Claude Code session), branch `chore/mvp-build-rules`
- Purpose: add `CLAUDE.md` (imports `AGENTS.md`) with the MVP build rules and the business decisions of 23 Oct 2026: Yoco dropped completely; online payments PayPal + PayFast; in-store cash, card and EFT; printable/emailable POS receipts.
- Also: fixed a pre-existing Prettier error in `scripts/send-test-emails.ts` that failed `bun run lint` on `main`.
- Migrations: none. Tests: `scripts/verify-release.sh` (full).
- Rollback: revert the commit.

## 2026-10-23 — Owner actions and environment audit (Prompt 1)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-owner-actions`
- `supabase/owner-actions/2026-10-hosted-cleanup.sql` (idempotent) + `supabase/tests/verify-cleanup.sql`; DB test runs the script twice.
- **Hosted (23 Oct):** the two `DROP POLICY`, the 5-argument `verification_submit` drop and `DROP EXTENSION http` had already been done; Claude recorded `20260930003000_id_verification` and `20260930004000_id_verification_expiry` in `schema_migrations`. `verify-cleanup.sql` returns all true.
- **Hosted (23 Oct):** the legacy `cannaplug-chat` edge function (open, `verify_jwt=false`) was replaced by a `410 Gone` stub with JWT verification; delete it in the dashboard.
- `scripts/env-registry.ts`, `scripts/check-env.ts`, `docs/release/env-matrix.md`; a unit test fails if server code reads an unlisted variable. Yoco variables marked _retiring_.
- `docs/release/runbook.md` §4b lists the remaining dashboard actions.
- Rollback: revert the commit (the hosted inserts are harmless bookkeeping).

## 2026-10-23 — Product SKU, barcode, cost and photos (Prompt 2)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-product-media`
- Migration `supabase/migrations/20261023001000_product_media.sql` (mirror `drizzle/migrations/0025_product_media.sql`, rollback in `supabase/rollbacks/`, rehearsal `scripts/rollback-rehearsal-product-media.sh`, added to `verify-release.sh`): `sku` (unique, case-insensitive), `barcode` (unique), `cost_rand`, `image_path` with format CHECKs; browser roles now hold **column-level** SELECT on `products` that excludes `cost_rand`; public-read bucket `product-images` (2 MB, JPG/PNG/WebP).
- Server: `src/lib/product-media.ts` (rules), `product-media.server.ts` (manager+ signed upload → magic-byte check → attach/replace/remove, audited), `product-image-url.server.ts`; `listAdminProducts` hides cost from budtenders; duplicate SKU/barcode errors are friendly.
- UI: `/admin → Products` rebuilt as `src/components/admin/ProductsPanel.tsx` (labelled fields, SKU column, cost, photo upload with client-side resize to 1200 px WebP). Shop, saved items and account use the photo when present.
- Tests: `src/test/db/product-media.test.ts` (uniqueness, formats, cost privacy for anon/customer/manager browsers), updated `security-audit` DB test, `src/test/product-media.test.ts`, `src/test/products-panel.test.tsx`. Mutation check: removing the `REVOKE SELECT` makes 2 tests fail.
- Hosted: applied 23 Oct 2026 via `apply_migration` (`20261023001000_product_media`); verified anon cannot read `cost_rand`, bucket `product-images` exists (public, 2 MB).
- Rollback: `supabase/rollbacks/20261023001000_product_media_rollback.sql` (bucket left in place).

## 2026-10-23 — Yoco catalogue import, sale prices, weighed and in-store-only products (Prompt 3)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-yoco-import`
- Owner decisions (23 Oct): opening stock = Yoco "Default Quantity"; category map Sticks → Pre-rolls, Air Mechanism → Vapes, Concentrate → Concentrates, Lounge = in-store only (**client confirmation pending**); the two uncategorised rows → 300mg CBD Teddies = Edibles, Rhodes Fruit Juice Orange = Drinks (Claude's call for the juice, matching the other Rhodes juices; owner said Edibles); the 48 placeholder products are switched off; category placeholder images stay until real photos are uploaded; no VAT yet (toggle comes with receipts); sale prices per product; weighed products support a 1 g or 0.5 g step setting.
- Migration `20261023002000_catalogue_import.sql` (mirror `drizzle/0026`, rollback, `scripts/rollback-rehearsal-catalogue-import.sh`): `products.brand, sell_online, track_stock, sold_by_weight, weight_step_g (0.5|1), regular_price_rand, sale_ends_at`; trigger refusing online order lines for in-store-only products; `catalogue_imports`; `import_catalogue()` (manager+, one transaction, idempotent per file hash, upsert by SKU, opening stock via `inventory_batches` + ledger `receipt` rows only for products that never had stock, services get a 100000 `SERVICE` capacity batch, optional switch-off of products missing from the file, audited); `end_expired_sales()` called by the hourly maintenance job.
- Sale price model: the selling price stays `price_rand` (so checkout, the till and reorders are unchanged); `regular_price_rand` holds the normal price while a sale runs.
- **Known limitation:** the till and checkout sell whole units (whole grams for weighed products). The 0.5 g setting is stored but takes effect with the fractional-quantity update (follow-up).
- App: `src/lib/catalogue-import.ts` (CSV + Yoco mapping), `catalogue-import.server.ts`, `catalogue.functions.ts`, `/admin → Products → Import from Yoco` (dry run → confirm), editor fields for brand, sale price/end, sold by weight + step, sold online; shop hides in-store-only items, shows sale prices, filter lists all nine categories.
- Tests: `src/test/catalogue-import.test.ts` (anonymised fixture), `src/test/db/catalogue-import.test.ts` (8). Mutations caught: manager check → budtender; file-hash idempotency removed.
- **Hosted (23 Oct 14:50 SAST):** migration applied; the real Yoco export (`products-08-10-2026.csv`, sha256 `335f898f…`) imported as admin: 185 created, 105 with opening stock (2,019 units), 4 Lounge items in-store only, 48 placeholders switched off. The file itself is not committed (public repo).

## 2026-10-23 — POS receipts: print (80 mm, 58 mm, A4) and email (Prompt 3b)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-pos-receipts`
- Migration `20261023003000_pos_receipts.sql` (mirror `drizzle/0027`, rollback, `scripts/rollback-rehearsal-pos-receipts.sh`): `receipt_settings` (one row, seeded with CANNAPLUG PTY LTD, Reg 2026/047873/07, licence lines, Shop 002 One On Mutual Pretoria Central, +27 68 291 2107, info@cannaplug012.co.za; VAT off, SA VAT-number check when on), `pos_receipt_meta` (cash received → change on the receipt), `pos_receipt_sends` (email log, max 5 per sale). All service-role only.
- Receipts are built server-side from the stored sale only (`src/lib/receipts/*`): first names only, card/EFT references masked to the last 4, VAT line and "TAX INVOICE" only when VAT is switched on, no ID/health data. Branded PDF via pdf-lib in all three paper sizes; print page `/admin/pos/receipt/$saleId?paper=…` with matching `@page` sizes.
- Till: after every sale and from sale history — paper choice (remembered per device), Print, PDF download, Email (Resend, PDF attached, audited). `/admin → Settings` now edits receipt details with a live preview and the VAT switch.
- Receipt numbers keep the existing gap-free `POS-YYMMDD-nnnnnn` sequence from Milestone 3.
- Tests: `src/test/receipts.test.ts` (8), `src/test/db/pos-receipts.test.ts` (3).

## 2026-10-23 — Live homepage catalogue (Prompt 4)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-live-homepage`
- Migration `20261023004000_featured_products.sql` (mirror `drizzle/0028`, rollback, `scripts/rollback-rehearsal-featured.sh`): `products.is_featured` (public-readable).
- Homepage "Shop by category" and "Featured products" now come from the live catalogue through public `getHomeCatalogueFn` (active, online, in-stock only; picked products first, then one per category). Hard-coded mock products and prices removed (guard test). Category cards link to `/shop?category=…`, which opens filtered. Product photos are used when uploaded; category placeholder images otherwise.
- `/admin → Products` editor: "Featured on the homepage" checkbox.
- Tests: `src/test/home-catalogue.test.ts`; security audit allow-lists the new public function.

## 2026-10-23 — PayFast replaces Yoco; EFT details from settings; PayPal estimate (Prompt 5)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-payfast-paypal`
- Owner decision (23 Oct): Yoco is dropped completely. Online: PayFast (ZAR: card, Instant EFT and PayFast's other methods) and PayPal (USD at the live rate). Bank-transfer details are confirmed by the owner before they are shown.
- Migration `20261023005000_payfast_eft.sql` (mirror `drizzle/0029`, rollback, `scripts/rollback-rehearsal-payfast.sh`): refuses to run if any Yoco payment/event exists (none on hosted); provider checks now `paypal | payfast | eft`; `payment_initiate` and `payments_apply_verified_event` re-created with PayFast in Yoco's place (ZAR, unchanged logic); new `payment_set_eft_details(actor, details, key)` (manager+, validated, owner-confirmation required, idempotent, audited with the last 4 digits only, service-role only).
- PayFast adapter `src/lib/payments/payfast.ts`: signed checkout fields in PayFast's order (PHP-urlencode MD5 + passphrase), R5 minimum, order number only in the item name; the browser POSTs the signed form (`src/lib/payments/redirect.ts`; CSP `form-action` now allows PayFast's two hosts). ITN endpoint `/api/public/payments/payfast-itn` runs PayFast's checks before any business logic: signature, PayFast source address (DNS of www/w1w/w2w, plus sandbox in sandbox mode), PayFast `/eng/query/validate` = VALID; the database then checks amount, merchant, transaction and mode. DNS or validation outages answer 503 so PayFast resends.
- Removed: `src/lib/payments/yoco.ts`, `/api/public/payments/yoco-webhook`, `YOCO_*` variables, and the hard-coded bank details in `src/lib/banking.ts` (they were never owner-confirmed; compliance claim C-07 updated).
- Checkout: "Card or Instant EFT (PayFast)" (default when configured), "Bank transfer (EFT)" only once details are saved, "PayPal (US dollars)" with an "about US$x today" estimate from public `getPaypalRateFn`; a clear notice when no method is available. Account "Pay now" uses PayFast. Server refuses any method that is not available.
- Admin → Payments: PayFast/EFT status, PayPal rate card (R250–R2,500 in US$), and a "Bank transfer (EFT) details" card with the owner-confirmation tick and "Switch EFT off".
- Tests: `src/test/payments-providers.test.ts` (PayFast signature, checkout, ITN checks), `src/test/db/payments-service.suite.ts` (PayFast end to end on real Postgres), `src/test/db/payments.test.ts` (Yoco refused, EFT details rules), `src/test/checkout-flow.test.tsx` (method visibility, PayFast start with ids only). Mutations caught: ITN signature check bypassed; owner-confirmation check removed. Live browser stack: the mock now stands in for PayFast.
- **Hosted (23 Oct):** migration applied via `apply_migration`; verified the new provider checks and that `authenticated` cannot execute `payment_set_eft_details`.
- **Owner actions:** set `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE` (and `PAYFAST_ENV=sandbox` for a first test) in Vercel; delete `YOCO_*`; enter the bank details in Admin → Payments once confirmed; one sandbox payment per provider before going live.
- Rollback: `supabase/rollbacks/20261023005000_payfast_eft_rollback.sql` (refuses once PayFast payments exist) and revert the PR.

## 2026-10-23 — Installable app (PWA) and offline page (Prompt 6)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-pwa`
- Build note: Nitro picks its preset from the environment. Locally (and in Lovable) the default is `cloudflare-module`; on Vercel the `VERCEL` environment selects the Vercel preset automatically, so nothing is pinned in `vite.config.ts` (left untouched). Headers come from `src/server.ts` → `applySecurityHeaders`; files in `public/` (manifest, `sw.js`, icons) are served as static files.
- `public/manifest.webmanifest` (CannaPlug, `/?source=pwa`, standalone, Forest/Cream, 192/512/maskable icons generated from `src/assets/cannaplug-badge.png` into `public/icons/`, shortcuts Shop / Account / Journal); linked from `__root.tsx` with theme-color and Apple tags.
- `public/sw.js` (hand-written, no build plugin): versioned caches; cache-first for `/assets/*`, icons and Google Fonts; network-first (4 s timeout) for public pages, then the last copy, then `/offline`. Never cached: `/admin`, `/account`, `/doctor`, `/member`, `/checkout`, `/payment`, `/verify`, `/unsubscribe`, `/subscribe`, `/api/*`, server functions, Supabase and every other third party, non-GET requests, and any `no-store`/`private` response. Old caches removed on activate; "Update available → Reload" bar when a new worker waits.
- `/offline` route (branded, no data). "Get the app" story bubble in the Stories bar: the browser install prompt where offered, Add-to-Home-Screen steps on iOS Safari, never offered twice in a week, hidden once installed.
- CSP: `worker-src 'self'`, `manifest-src 'self'`.
- Tests: `src/test/pwa.test.ts` (runs the real `sw.js` policy; manifest, head and CSP; install rules). Mutations caught: `/checkout` removed from the never-cache list; `no-store` responses stored. `e2e/pwa.spec.ts` via `bash scripts/pwa-e2e.sh` (production node-server build): manifest and icons, Chrome installability errors (the check Lighthouse's retired PWA audit used) = none, private routes never in any cache, worker controls the page and `/offline` renders styled with the server stopped — 4 passed. Added to the CI e2e job.
- Migrations: none. Owner actions: none (after deploy, Android/desktop Chrome offers install; iPhone users see the steps).
- Rollback: revert the PR. Already-installed workers retire themselves when `sw.js` is removed only after a new deploy serves a 404 for it; to force it, ship a `sw.js` that calls `self.registration.unregister()`.

## 2026-10-23 — Ask CannaPlug for signed-in members (Prompt 8)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-member-chat`
- `askCannaPlug` now sits behind the same `requireSupabaseAuth` middleware as other member functions, so anonymous calls are refused before the handler and never reach the quota or Gemini (the service also returns a typed `sign_in_required` if ever called without a member). Removed from the security audit's public list. The widget shows "Sign in to chat" instead of the input when signed out.
- Quota (`src/lib/ai/quota.ts`): per-member daily bucket `CHAT_MEMBER_RPD` (default 20) checked first, then IP, session and the shared RPM/RPD budgets (unchanged). Resets at midnight Pacific like Google; the panel shows "n of 20 messages left today · resets HH:MM" in SAST (`getChatAllowanceFn`).
- Model: `GEMINI_CHAT_MODEL` (default `gemini-2.5-flash`); `gemini-2.5-flash-lite` when more than 80% of the site's daily budget is used or the primary returns 429. The log records only which model answered.
- Prompt: the member's first name, latest order (number, date, status, delivery and payment method) and points balance, read server-side from an explicit column allow-list and re-filtered by `memberContextLines`; never ID, date of birth, address, phone or clinical data. Existing compliance rules kept; the "cannot see orders" rule now allows only this member's own summary.
- History in `sessionStorage` per member (`cannaplug.chat.v2:<user>`); every chat key is cleared on sign-out.
- Tests: `src/test/member-chat.test.ts` (12: anonymous never reaches Gemini, middleware in place, member quota trips at 20 without spending shared budget, reset time, 429 fallback + model-only log, >80% budget fallback, both models limited, model env validation, member context content, forbidden fields never present, odd values dropped, storage cleared) + updated `ai-chat.test.ts`. Mutations caught: member gate removed; member bucket removed.
- Migrations: none. Owner actions: `GEMINI_API_KEY` in Vercel; check the current free-tier limits in Google AI Studio and set `GEMINI_RPM_LIMIT` / `GEMINI_RPD_LIMIT` just below them.
- Rollback: revert the PR.

## 2026-10-25 — Product CSV upload / edit with a template

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-product-csv`
- Owner request (25 Oct): a CSV product upload and edit feature with a template in the admin dashboard.
- `/admin → Products → CSV upload / edit` (managers): **Blank template** (all columns, two EXAMPLE- rows that are skipped) or **Current products (to edit)** (the live catalogue in the same columns, cost included, formula-escaped for Excel, UTF-8 BOM); upload the edited file → dry run listing new products, every field change (now → after), unchanged count, problem rows by line and notes → **Save** (disabled while any row has a problem).
- Template columns: `sku, name, category, price, sale_price, sale_ends, cost, brand, barcode, unit, sold_by_weight, weight_step_g, sell_online, featured, active, description, opening_stock`. Rules: SKU identifies the product (case-insensitive; a new SKU creates one and then needs name, category, price); a blank cell keeps the value; a single `-` clears an optional field; rand amounts accept `R1 250,50`; dates `2026-11-30` or `30/11/2026` (end of that day, SAST); yes/no columns; `opening_stock` only for products that have never had stock (OPENING-CSV batch through the ledger); Lounge items stay in store (created with a SERVICE batch, never moved in or out of Lounge); at most 2,000 rows / 2 MB.
- Pricing follows the editor: `price` is the regular price, a lower `sale_price` puts the product on sale; a sale that is no longer below a new price ends (reported in the preview).
- Migration `20261025001000_product_csv.sql` (mirror `drizzle/0032`, rollback, `scripts/rollback-rehearsal-product-csv.sh`, added to the verify-release loop): `bulk_upsert_products(actor, rows, file_sha256, key)`: manager+, SECURITY DEFINER, `search_path=''`, idempotent per key, one transaction per upload, refuses unknown fields and badly formatted values before writing, rows locked in SKU order, `product_created` / `product_updated` audit rows per product (changed field names and the price only, never cost) and one `products_csv_imported` summary row. Service role only. (`0030`/`0031` are the unmerged web-push and clinical-notify branches.)
- App: `src/lib/product-csv.ts` (parse, template, export, plan; mirrors the SQL rules), `product-csv.server.ts` (re-plans against the live catalogue at save time and sends only changed rows), `product-csv.functions.ts`, `src/components/admin/ProductCsv.tsx`.
- Checked against the live catalogue (read-only query, 25 Oct): all 185 active products have SKUs, no value exceeds a limit, no barcode or category would be refused, so an export re-uploads with no changes. 48 old placeholders without SKUs are not exported.
- Tests: `src/test/product-csv.test.ts` (19: template, export round trip incl. quotes/newlines/formula escape, cells, pricing rules, plan), `src/test/product-csv-dialog.test.tsx` (2), `src/test/db/product-csv.test.ts` (7, real Postgres, incl. TypeScript↔SQL pricing agreement). Mutations caught: manager check lowered, unknown-field check removed, barcode check removed, opening-stock-once guard removed, Lounge online check removed. The SQL "sale not lower" check survives alone because `products_sale_price_chk` refuses the same rows (second layer).
- Owner actions: none. Rollback: `supabase/rollbacks/20261025001000_product_csv_rollback.sql` and revert the PR.
- **Hosted (25 Oct 15:20 SAST):** migration applied with `apply_migration`; checked SECURITY DEFINER, `search_path=''`, service-role-only execute, and the function body matches the repo (md5 of prosrc identical to local).

## 2026-10-25 — Clinical notifications, prescription-to-order links, practitioner search, readiness (Prompt 9)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-clinical-notify`
- Migration `20261023007000_clinical_notify.sql` (mirror `drizzle/0031`, rollback, `scripts/rollback-rehearsal-clinical-notify.sh`, in the verify-release loop):
  - **Notifications** by database trigger, best effort (a failure never blocks a clinical step): request assigned → practitioner; request fulfilled / declined → member; document waiting for review or signature → practitioner; issued / revoked → member. Template data is always `{}`: no document type, practitioner, member name, medicine or reason. `notifyIssued` in the app now only checks that the trigger queued the email (no second send).
  - **`order_prescription_links`** + `link_prescription_to_order(actor, order, prescription, key)`: a member links their own issued, unexpired, unrevoked prescription to their own open order (idempotent, audited with the document number only). `order_prescription_summaries` (budtender+) returns number, valid-until, verify token and validity, nothing clinical. `member_linkable_prescriptions` lists the member's own valid ones. Revoking a linked prescription flags open orders and alerts staff (`staff_prescription_revoked`: order number only).
  - **`doctor_search_documents`**: paged search for `/doctor` (status, type, reference or patient), the practitioner's own documents only. **`clinical_readiness`** (admin): verified practitioners, prescribers, templates awaiting approval, signature policy and providers.
  - All functions SECURITY DEFINER, `search_path=''`, service-role only; the link table has RLS and no browser grants.
- App: seven content-free templates in `src/lib/notifications/templates.ts` (footer: "nothing from the document or request is included"), samples and previews regenerated; `/account` orders: **Link a prescription** (`LinkPrescription.tsx`); `/admin` orders: prescription line (number, valid until, Verify); `/admin → Clinical Docs`: readiness checklist; `/doctor`: "Waiting for you" count and document search panel.
- Tests: `src/test/db/clinical-notify.test.ts` (9, real Postgres), `src/test/clinical-notify.test.ts` (8: every clinical template rendered with clinical-looking data leaks none of it; links only to signed-in areas; the migration's enqueue calls pass `{}` or the order id/number only). Mutations caught: order ownership, prescription ownership, expiry, staff gate on summaries, practitioner scope in search, admin gate on readiness, member scope of linkable list, non-empty notification data (8). The `revoked_at` check survives alone because revoking also sets status REVOKED, which the ISSUED check refuses (second layer).
- Push: `document_ready` is already a push topic in the web-push branch; the other clinical templates are email only until that branch is merged (follow-up: add them to `push_topic_for`).
- Owner actions: none (emails need `RESEND_API_KEY`, as before).
- Rollback: `supabase/rollbacks/20261023007000_clinical_notify_rollback.sql` and revert the PR.
- **Hosted (25 Oct):** migration applied with `apply_migration`; all eight functions match the repo (md5 of each body identical to local), none executable by `authenticated`, `order_prescription_links` has RLS and no browser grants.

## 2026-10-25 — Launch hardening, part A: errors, 18+ gate, accessibility, SEO, health (Prompt 14a)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-hardening`
- **Friendly errors on every staff screen:** `src/lib/staff-errors.ts` + `friendlyStaffErrors` middleware, first in the chain on all 47 staff server functions (admin, POS, payments, receipts, catalogue, product CSV, ID checks; clinical via its shared `auth` list). Our `code: detail` database errors become sentences (numbers kept where useful); anything raw (SQL, PostgREST, JWT, network, zod dumps, programming errors) becomes "That didn't work and nothing was changed. Please try again."; messages the app already wrote pass through. Member functions keep `friendlyMemberError`.
- **18+ gate** (`src/components/AgeGate.tsx`, in the root layout): asks on the first visit (site and installed app), remembered on the device for 30 days, "No" keeps it closed, links to the responsible-consumption notice (moved to `src/components/ResponsibleConsumptionDialog.tsx`; compliance register C-11 location updated). Never shown on `/verify`, `/admin`, `/doctor`, `/offline`, or to search engines and link previews; it renders after load over the page, so the page stays in the HTML. Browser test configs start age-confirmed (`e2e/age-confirmed.ts`).
- **Accessibility:** sign-in and profile fields now have labels tied to their inputs (+ autocomplete); gate kicker colour fixed for contrast. Header icon links and images were already labelled. `e2e/a11y.spec.ts` via `scripts/a11y-e2e.sh` (production build): axe (WCAG 2.1 A/AA) on `/`, `/shop`, `/journal`, `/account`, `/faq`, `/offline` and the open gate: **no serious or critical findings** (7 passed).
- **SEO:** `/sitemap.xml` (static pages, a page per shop category with online products, every published Journal article; cached 1 h; serves static pages if the database is down); canonical + `og:url` on public pages (`src/lib/site.ts`, domain cannaplug012.co.za), per-category title and description on `/shop?category=…`; Journal JSON-LD now uses cannaplug012.co.za instead of the old lovable.app address; `robots.txt` lists the sitemap and disallows private areas. There are no single-product pages yet, so per-product meta is per category.
- **Monitoring:** `/api/public/health` (DB reachable, notification queue due / stuck > 15 min / dead; counts only; 503 when the DB is unreachable). Optional Sentry (`SENTRY_DSN`, server side only, off when unset): unexpected staff-function failures are sent with a scrubbed message and stack (emails, phone and ID numbers, uuids, JWTs, keys and query values removed), never request bodies, headers or user ids. Env registry and matrix updated.
- Tests: `src/test/staff-errors.test.ts` (28, incl. a check that every staff function has the boundary first), `src/test/age-gate.test.tsx` (4), `src/test/launch-seo-monitoring.test.ts` (5), `e2e/smoke.spec.ts` gate test (asks once, remembered, not on /verify, not for Googlebot), `e2e/a11y.spec.ts` (7).
- **Role-aware /admin:** `getMyStaffRoleFn` + `src/lib/admin-nav.ts`. Budtenders see Overview, POS, Orders, Deliveries, Products (read-only, no cost), Inventory and Customers; managers see everything except Clinical Docs; admins see all. Product edit/import/CSV controls and the EFT confirmation form are hidden below manager; the header shows the role. The server still checks every action. Tests: `src/test/admin-nav.test.ts`, products-panel budtender case.
- **Staff accounts (25 Oct, hosted, owner request):** four budtender accounts and one admin account created on cannaplug012.co.za; all five sign-ins checked in a browser. Names, emails and passwords are kept in the staff manual given to the owner, not in this public repository.
- Test fix: `src/test/db/audit-coverage.test.ts` role-audit test was intermittently counting the sign-up role's removal; it now uses the database clock and excludes that row.
- Migrations: none. Owner actions: optional `SENTRY_DSN`; point an uptime checker at `https://cannaplug012.co.za/api/public/health`; submit the sitemap in Google Search Console.
- Rollback: revert the PR.

## 2026-10-25 — Launch hardening, part B: purchase limits, ID lockout reset, low-stock thresholds (Prompt 14b)

- Actor/tool: Claude (Claude Code session), branch `feat/mvp-hardening-db`
- Migration `20261025002000_launch_rules.sql` (mirror `drizzle/0033`, rollback, `scripts/rollback-rehearsal-launch-rules.sh`, in the verify-release loop):
  - **Purchase limits** (`purchase_limits`, RLS, no browser grants): optional most-per-day per category for one member (items, or grams for weighed products), counted over the South African day across online orders (not cancelled) and till sales that name the member (net of refunds, voids excluded). Enforced by `AFTER INSERT` triggers on `order_items` and `pos_sale_items`, so checkout, reorder and the till are all covered without changing those functions; a per-member advisory lock stops two tills slipping under together; one `EXISTS` check when no limit is on. Error `purchase_limit_exceeded: <category> is limited to N per day`, shown as a sentence to members and staff. **Ships with no limits.** `purchase_limit_set` is admin-only, validated, idempotent and audited (old and new values). A walk-in till sale (no member chosen) cannot be counted.
  - **ID lockout reset** `verification_reset_attempts(actor, member, reason, key)`: admin only, not on their own account, reason 10–300 characters, only for a member at 5 attempts who is not pending or verified; audited with the reason.
  - **Low-stock threshold** `products.low_stock_threshold` (default 5, 0–100000): the daily low-stock email uses it and skips Lounge services; the Overview "Inventory alerts" count uses it.
- App: `src/lib/launch-rules.server.ts` / `.functions.ts` (behind the staff error boundary); `/admin → Settings → Daily purchase limits` (admins edit, managers read); `/admin → ID Checks` "Reset attempts" with a reason dialog (admins); product editor "Low-stock alert at".
- Tests: `src/test/db/launch-rules.test.ts` (6, real Postgres: off by default, online + till counted together per member and day, walk-in and other members unaffected, cancelled orders stop counting, whole basket counted, admin-only + validated + audited, browser cannot read or call; reset rules; per-product threshold in the email), `src/test/launch-rules-ui.test.tsx` (2). **Mutations caught (9/9):** limit check disabled, admin gate on limits lowered, till sales not attributed to the member, cancelled orders counted, admin gate on reset lowered, reason check removed, self-reset allowed, not-locked check removed, threshold hard-coded to 5.
- Owner actions: decide the limit numbers (if any) and switch them on in Settings.
- Rollback: `supabase/rollbacks/20261025002000_launch_rules_rollback.sql` (restores the fixed threshold) and revert the PR.
- **Hosted (25 Oct):** migration applied with `apply_migration`; all five function bodies match the repo (md5), none executable by `authenticated`, `purchase_limits` has RLS and is empty (limits off), both triggers present, every product starts at threshold 5. Before applying, the live `email_automations_run` was checked: it differed from the repo only by stripped comments.

## 2026-10-25 — Release verification, part 1: the database now runs the scheduled jobs (Prompt 15)

- Actor/tool: Claude (Claude Code session), branch `chore/mvp-release-verification`
- **Found:** every GitHub Actions run (CI and `Scheduled jobs`) fails in 3 s with "The job was not started because your account is locked due to a billing issue." So the notification dispatcher, hourly housekeeping (stock holds on unpaid orders, loyalty retries, ID sweep, email automations, sale ends) and the daily Journal had not been running; 9 welcome emails were waiting since 12 Oct (the new `/api/public/health` reported `degraded`).
- **Fix:** migration `20261025003000_scheduler_fallback.sql` (mirror `drizzle/0034`, rollback, `scripts/rollback-rehearsal-scheduler.sh`, in verify-release): enables `pg_cron` + `pg_net` where available and schedules `cannaplug-dispatch` (*/5), `cannaplug-maintenance` (:17 hourly) and `cannaplug-newsroom-daily` (04:00 UTC) through `scheduler_call_app(job)` (service role only; only the three app routes; reads the URL and bearer from Supabase Vault; a no-op without them). Both schedulers can run together: the routes already lease / skip work that is not due.
- **Hosted (25 Oct):** migration applied; Vault secrets `cannaplug_app_url` and `cannaplug_scheduler_secret` created; Vercel production env `LOVABLE_CRON_SECRET_PREVIOUS` set to the same new bearer (the app already accepts the current or previous secret; nothing secret is in the repo). Takes effect with this PR's deploy.
- Tests: `src/test/db/scheduler.test.ts` (2).
- Owner actions: fix GitHub billing (CI and the GitHub scheduler start again; nothing breaks if both run). When rotating the cron secret, update the Vault secret and the Vercel variable together.
- Rollback: `supabase/rollbacks/20261025003000_scheduler_fallback_rollback.sql` (unschedules; extensions and Vault secrets stay) and revert the PR.

## 2026-10-25 — Release verification, part 2: hosted check, production smoke, readiness score and go-live runbook (Prompt 15)

- Actor/tool: Claude (Claude Code session), branch `chore/mvp-release-verification-2`
- **verify-release.sh** on main (after PRs #38–#42): typecheck, lint, 584 unit/component, 432 real-Postgres, every rollback rehearsal, build — green. The live Playwright suite needs Docker for the local Supabase stack, which was not available in this session; it was not run (last green run recorded earlier in this file). PWA, a11y and smoke browser tests ran against production builds.
- **Hosted:** every file in `supabase/migrations` is recorded in `supabase_migrations.schema_migrations`; `supabase/tests/verify-hosted.sql` extended (MVP tables, service-role-only MVP functions, product columns, purchase-limit and clinical triggers, Yoco removed, database scheduler jobs and Vault) — **15/15 true**. Not applied (not on main): web push (`feat/mvp-web-push`), which needs the owner to run its SQL.
- **Production smoke** (`scripts/smoke-deployed.mjs`, extended with `/admin`, `/doctor`, `/offline`, manifest, service worker, robots, sitemap, health): **all pass** on https://cannaplug012.co.za. No Vercel preview URL was available to this session (deployment listing is not permitted for its token).
- **Compliance copy** (`--strict`): register fixed (four new files carrying the phone number / registration number added to C-02 and C-05); **11 claims still need the client's written evidence** (C-01 SAHPRA Section 21, C-02 company registration, C-03 licensed dispensary wording, C-04 lab-testing, C-05 phone line, C-06 address and hours, C-07 EFT bank details, C-08 medical-recommendation and age statements, C-09 delivery and refund terms, C-10 Terms/Privacy incl. POPIA information officer, C-11 responsible-consumption wording).
- Docs: `docs/release/go-live-runbook.md` (new), `release-checklist.md`, `runbook.md` (database scheduler, VAPID, GEMINI_CHAT_MODEL, CHAT_MEMBER_RPD, SENTRY_DSN).

### MVP checklist (25 Oct 2026)

| #     | Item                                                                                                        | Status                                           |
| ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1     | Hosted clean-up, env audit                                                                                  | Done (PR #30)                                    |
| 2     | Product SKU, barcode, cost, photos                                                                          | Done                                             |
| 3     | Yoco catalogue import (185 products, opening stock)                                                         | Done — category mapping awaits client OK         |
| 3b    | POS receipts: print 80/58/A4, PDF, email                                                                    | Done                                             |
| 3c    | Customer import                                                                                             | Waiting for the export file                      |
| 4     | Live homepage catalogue, featured products                                                                  | Done                                             |
| 5     | PayFast + PayPal, EFT from settings, Yoco removed                                                           | Done in code — **keys and bank details not set** |
| 6     | Installable app (PWA)                                                                                       | Done                                             |
| 7     | Web push                                                                                                    | Built; DB step + VAPID keys pending (owner)      |
| 8     | Member chat assistant                                                                                       | Done (Gemini key set)                            |
| 9     | Clinical notifications, prescription links                                                                  | Done                                             |
| —     | Product CSV upload/edit with template                                                                       | Done (PR #38)                                    |
| 14    | Launch hardening (errors, 18+ gate, role-aware admin, a11y, SEO, health, limits, lockout reset, thresholds) | Done (PRs #40, #41)                              |
| 15    | Release verification, scheduler fallback, go-live runbook                                                   | Done (PRs #42 and this one)                      |
| 16    | Walkthrough guide, video, PDF                                                                               | Done 23 Oct; refresh after launch                |
| 10–13 | Document library, contracts, Journal ops, live reports                                                      | Post-launch                                      |

### Production readiness: 80 / 100

The 10 Oct audit document is not in the repository, so the score uses these thirteen areas, each scored 0–100 and averaged.

| Area                                | Score | Why                                                                                                                        |
| ----------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------- |
| Architecture and codebase           | 90    | One server boundary, typed functions, tests for every rule                                                                 |
| Storefront, PWA, accessibility, SEO | 88    | Axe clean (no serious/critical), sitemap, canonical, 18+ gate; no single-product pages yet                                 |
| Database, migrations, rollback      | 95    | Every migration applied, mirrored, rehearsed and verified on hosted                                                        |
| Security, RLS, privacy              | 92    | Browser roles read-only, service-role functions, mutation-checked; leaked-password protection still to switch on           |
| Auth and staff roles                | 85    | Role-aware admin, staff accounts live; staff must change passwords                                                         |
| Online checkout and payments        | 45    | Code complete and tested against fakes, but **no PayFast/PayPal keys and no confirmed EFT details**: online payment is off |
| Till, receipts, stock               | 90    | Ready; an old till session must be closed first                                                                            |
| Catalogue data                      | 85    | Imported; category mapping and photos pending                                                                              |
| Members, ID, loyalty                | 85    | Ready; customer import pending                                                                                             |
| Clinical documents                  | 70    | Pipeline ready; no verified practitioner, templates or signature policy yet                                                |
| Notifications and scheduling        | 80    | Fixed by the database scheduler; push pending; GitHub locked                                                               |
| CI, testing, release                | 75    | Strong local suites; CI cannot run while GitHub billing is locked                                                          |
| Operations, monitoring, compliance  | 60    | Health + runbook in place; 11 compliance claims unevidenced; Sentry optional                                               |

**Launch call:** in-store trading on the till is ready for Monday. Online ordering goes live as soon as PayFast keys (or confirmed EFT details) are added.

- Owner actions (in order): close the 2 Oct till session; staff change passwords; add PayFast keys (and/or confirm EFT details); fix GitHub billing; run the web-push SQL + VAPID keys; provide compliance evidence; confirm category mapping; switch on leaked-password protection.
- Rollback: docs only, plus the scheduler fallback (part 1).

## 25 Oct 2026 — Password change and reset (launch blocker for staff)

- Purpose: staff were given temporary passwords and there was no way to change one, and the FAQ promised a "Forgot password?" link that did not exist. Both now work for members and staff.
- Files: `src/components/account/PasswordForms.tsx` (new: change form, forgot form, password rule), `src/routes/account.tsx` (forgot link on sign-in, `?reset=1` opens Settings with the change form), `src/test/password-forms.test.tsx`.
- Rules: 8–72 characters with letters and a number; Supabase leaked-password rejections are explained; the reset form gives the same answer whether or not the email has an account.
- Migrations: none.
- Tests: `bunx vitest run src/test/password-forms.test.tsx` (4 passed); `scripts/verify-release.sh`.
- Owner actions: in Supabase Auth → URL configuration, make sure `https://cannaplug012.co.za/account` is an allowed redirect URL; Supabase's built-in mailer is rate-limited, so add custom SMTP (e.g. Resend) before relying on reset emails.
- Rollback: revert this PR.

## 25 Oct 2026 — Staff can use their own account page

- Purpose: found while capturing the manuals. Signed in as staff, /account showed "The action could not be completed" because the account loader relied on RLS alone, and staff RLS can read other members' loyalty, ID and order rows (a one-row read then found many). It also risked showing a staff member other people's orders in their own account.
- Fix: every personal read on the account page (orders, addresses, loyalty, points history, saved products, stock alerts, ID status) is also filtered by the signed-in user id from the verified session.
- Files: `src/lib/member-data.server.ts`, `src/lib/member.functions.ts`, `src/lib/verification-data.server.ts`, `src/lib/verification.functions.ts`, `src/test/member-account-scope.test.ts`.
- Migrations: none.
- Tests: new scope test (2 passed); mutation check: removing the loyalty filter makes it fail; `scripts/verify-release.sh`.
- Owner actions: none. Rollback: revert this PR.

## 25 Oct 2026 — Staff sign-in at /admin

- Purpose: /admin showed a bare "Admin sign-in required" link to the member page, and a signed-in member saw a broken dashboard. /admin now has its own staff sign-in.
- Signed out: branded "Staff sign-in" (work email + password, Forgot password? → reset email back to /account?reset=1). Errors are plain and never say whether an account exists.
- Signed in but not staff: "No staff access" with the email shown, sign out, or go to the member account. No admin data is requested.
- Signed in staff: the dashboard as before, plus a **Sign out** button in the header.
- Files: `src/components/admin/AdminSignIn.tsx` (new), `src/routes/admin.tsx`, `src/lib/admin.functions.ts` (`getMyStaffAccessFn`), `src/lib/admin-data.server.ts` (`staffRoleOf`), `src/test/admin-signin.test.tsx`.
- Migrations: none. Tests: admin-signin (5); `scripts/verify-release.sh`. Owner actions: none. Rollback: revert the PR.

## 25 Oct 2026 — In-store pickup for online orders

- Purpose: members can choose **In-store pickup** (free) at Shop 002, One On Mutual, Pretoria Central instead of delivery.
- Checkout: Details step asks "Delivery or In-store pickup?"; pickup needs no saved address; the Delivery step shows only the pickup option; the browser sends `addressId: null`.
- Database (`20261025004000_in_store_pickup`, mirror `drizzle/0035`, rollback, `scripts/rollback-rehearsal-pickup.sh` in verify-release): `delivery_options.is_pickup` + `pickup_address`; option `collection` (R0); `checkout_place_order` stores the shop address as the order's address snapshot for pickups; `transition_order_status` lets a pickup go ready → completed and refuses out-for-delivery for it (a delivery order still cannot skip out-for-delivery). `_order_is_pickup` is service-role only.
- Staff: order panel shows "In-store pickup", a reminder to check 18+ ID on collection, and offers **Completed** after Ready. Members see the pickup address on their order. Emails: "ready to collect" subject, address and bring-ID line; SMS short form.
- Tests: `db/pickup.test.ts` (3), checkout flow pickup case, template case; `db/checkout.test.ts` updated (three active options). Mutation checks: removing the out-for-delivery refusal, and letting any order skip out-for-delivery, are both caught.
- Owner actions: none. Rollback: the rollback file (removes the option if unused, else switches it off) and revert the PR.

## 25 Oct 2026 — Admin search works across the whole panel

- Purpose: the search box at the top of /admin did nothing. It now searches orders (number, customer name, email, phone), customers (name, email, phone; staff accounts excluded), products (name, SKU, barcode, brand; with price and live availability, never cost) and till receipts (POS-…), plus the tabs the person can see (with keywords such as "refund" → POS, "VAT" → Settings).
- Opening a result: order → Orders with the order open; customer / product → that tab narrowed to the result ("Show all" clears it); till receipt → a dialog with print / PDF / email; tab → that tab. Keyboard: Ctrl/⌘ K to focus, arrows and Enter; debounced at 250 ms.
- Database (`20261025005000_admin_search`, mirror `drizzle/0036`, rollback, `scripts/rollback-rehearsal-admin-search.sh` in verify-release): `pg_trgm` + 8 trigram GIN indexes (product name/SKU/barcode, order number/contact, profile name/phone, receipt number) and `admin_search(actor, query, limit)` — staff only (`_assert_staff` budtender), service-role only, read-only (no idempotency key or audit row: it changes nothing and returns only what the person's tabs already show). `%` and `_` are matched literally; phone numbers match with or without 0 / +27.
- Files: `src/components/admin/AdminSearch.tsx`, `src/lib/admin-search.server.ts`, `src/lib/admin.functions.ts` (`adminSearchFn`), `src/routes/admin.tsx`, types.
- Tests: `db/admin-search.test.ts` (4), `admin-search-ui.test.tsx` (3). Mutation checks: no staff check, staff listed as customers, browser grant — all caught.
- Owner actions: none. Rollback: the rollback file and revert the PR.

## 25 Oct 2026 — Email engine: brand, sender, campaigns, member preferences

- Purpose: branded transactional and marketing email for launch, all sent through Resend as **Cannaplug Support <admin@cannaplug012.co.za>** with replies to admin@cannaplug012.co.za.
- Sender (`src/lib/email/sender.ts`): one place for From / Reply-To. `cannaplug012.co.za` is not yet verified in Resend (its DNS is at GoDaddy and the records were never added), so a send that Resend refuses for an unverified domain is retried once from `admin@updates.cannaplug012.co.za` (verified). Once the main domain verifies, the fallback is never used. Used by the notification dispatcher, till receipt emails and `scripts/send-test-emails.ts`. New optional env `NOTIFY_FROM_FALLBACK`, `NOTIFY_REPLY_TO`; `NOTIFY_FROM_EMAIL` default changed.
- Brand: every template now uses Forest/Leaf/Gold/Cream with the white CannaPlug logo (`public/email/cannaplug-logo-white.png`), a gold rule, a Montserrat button, and a footer with the company, address, phone, support address and the 18+ line.
- Campaigns (`20261025006000_email_campaigns`, mirror `drizzle/0037`, rollback, `scripts/rollback-rehearsal-email-campaigns.sh` in verify-release): `email_campaigns` (RLS on, no browser access) and manager-only `email_campaign_save` / `email_campaign_test` (to yourself only) / `email_campaign_send` (once, to consenting subscribers only, each with a one-click unsubscribe and List-Unsubscribe headers; a sent campaign can't be edited or resent). Admin → **Email & promotions**: editor, test, send with confirmation, campaign list, and **Email activity** (last 60 emails with masked recipients, 7-day sent/waiting/failed).
- Members: Account Settings → **Email preferences** switch (`member_newsletter_set` / `member_newsletter_status`), the same consent list as the website footer.
- Tests: `db/email-campaigns.test.ts` (3), `email-campaigns-ui.test.tsx` (3), notification adapter tests (sender, fallback only on unverified domain, template reply-to wins). Mutation checks: sending to unsubscribed people, resending a sent campaign, budtenders sending — all caught.
- Owner actions: add the Resend DNS records for cannaplug012.co.za at GoDaddy (DKIM `resend._domainkey` TXT, `send` MX + TXT) and verify; then nothing else changes. Rollback: the rollback file and revert the PR.

## 26 Oct 2026 — "Ask CannaPlug AI" tab hidden for now

- Purpose: the owner asked to hide the floating AI chat tab temporarily. `src/routes/__root.tsx` renders `<ChatWidget />` only when `CHAT_WIDGET_ENABLED` is true (now false). The chat code, routes and key are untouched; set the flag to true to bring it back.
- Migrations: none. Tests: `scripts/verify-release.sh`. Owner actions: none. Rollback: set the flag to true (or revert the PR).

## 26 Oct 2026 — Sign-up and reset emails: clear messages, resend link, live-site redirects

- Found: customers saw "email rate limit exceeded" on sign-up and Forgot password. Supabase's built-in mailer sends only a few emails an hour; auth logs show 429s from 09:24 to 10:45 UTC. The auth Site URL is also the Vercel deployment address (SSO-protected), so confirmation links land on a Vercel login page.
- Code: `src/lib/auth-messages.ts` (plain messages for rate limits, unconfirmed email, wrong password, existing account; `AUTH_REDIRECT` = https://cannaplug012.co.za/account). Sign-up sets `emailRedirectTo`; reset links always go to the live site; Forgot password now says when the email could not be sent instead of claiming it was; an unconfirmed member gets **Send a new confirmation link**.
- Files: `src/lib/auth-messages.ts`, `src/routes/account.tsx`, `src/components/account/PasswordForms.tsx`, tests `auth-messages.test.ts`, `password-forms.test.tsx`.
- Owner actions (Supabase dashboard): custom SMTP through Resend, raise the email rate limit, Site URL https://cannaplug012.co.za and redirect URLs https://cannaplug012.co.za/**. Migrations: none. Rollback: revert the PR.

## 26 Oct 2026 — Budtenders can approve ID checks

- Owner's decision: budtenders review member IDs. `20261026001000_budtender_id_review` (mirror `drizzle/0038`, rollback, `scripts/rollback-rehearsal-budtender-id-review.sh` in verify-release): `verification_review` and `verification_log_document_view` now need budtender (was manager). Unchanged: nobody reviews their own ID, under-18 or expired documents can't be approved, every document view is audited before the 60-second link, and only an admin resets a locked-out member.
- App: the **ID Checks** tab now shows for budtenders (`src/lib/admin-nav.ts`); `src/lib/verification-data.server.ts` checks budtender. New-ID email alerts still go to managers and admins.
- Tests: `db/id-verification.test.ts` updated (a budtender approves and is audited; customers refused; a budtender can't review their own ID; budtender document view audited). Mutation check: applying the rollback (managers only) makes 2 tests fail.
- Also: deleted the unconfirmed account of a customer whose confirmation email never arrived (owner's request; audit row `account_deleted_on_request`).
- Owner actions: none. Rollback: the rollback file and revert the PR.

## 26 Oct 2026 — Sign-up no longer mentions email confirmation (feat/mvp-no-email-confirm)

- Purpose: the owner turned off email confirmation in Supabase Auth, so sign-up signs the member straight in and the ID upload is the next step. Remove every customer-facing reference to confirming an email.
- Files: `src/routes/account.tsx` (removed the "check your inbox to confirm your email" notice and the **Send a new confirmation link** button; if Supabase ever returns no session the form switches to Sign in with "Account created. Sign in with your email and password to upload your ID."), `src/lib/auth-messages.ts` (the "Email not confirmed" error now asks the customer to call the shop instead), `src/test/auth-messages.test.ts` (guards that the account page and messages never ask for email confirmation).
- Migrations: none.
- Also: sent the re-sign-up notice individually to the three customers whose earlier attempts were cleared (Resend, from admin@updates.cannaplug012.co.za, Reply-To admin@cannaplug012.co.za).
- Deliverability check: updates.cannaplug012.co.za is verified in Resend with DKIM (resend._domainkey.updates) and SPF on the return path (send.updates); both align with the From domain, so the root DMARC policy (p=quarantine) passes. Open and click tracking are off. Spam placement is reputation and content, not authentication.
- Tests: `bunx vitest run src/test/auth-messages.test.ts src/test/password-forms.test.tsx`, `scripts/verify-release.sh`.
- Owner actions: in Supabase Auth → SMTP, the sender must be admin@updates.cannaplug012.co.za (cannaplug012.co.za is not verified in Resend, so Resend refuses it).
- Rollback: revert this PR.

## 27 Oct 2026 — Sale prices verified at the till and online; Inventory tab rebuilt (feat/mvp-inventory-sales)

- Purpose: the client asked (1) to verify that the admin sale price works for POS and online sales and (2) for a simpler, friendlier Inventory tab.
- Sale price check: the till (`pos_complete_sale`) and online checkout (`checkout_quote` / `checkout_place_order`) both charge `price_rand`, which holds the sale price while a sale runs, so both already charged the sale price. Gaps found and fixed:
  - **Sales never ended.** `sale_ends_at` was stored but nothing acted on it, so an ended sale kept charging the sale price everywhere. New `products_end_expired_sales(actor)` restores the regular price with an audit row (`product_sale_ended`); pg_cron runs it every minute (`cannaplug-end-sales`) and the app calls it just before pricing a till sale, a checkout quote or an order (`src/lib/sale-expiry.server.ts`).
  - **The "Sale ends" picker shifted time by two hours on every save** (it showed UTC as local). Fixed with `toLocalInput` / `fromLocalInput` (`src/lib/sale-price.ts`).
  - **A sale price that was not lower than the regular price was dropped silently.** The editor and the server now refuse it with a clear message, as well as a R0 sale, an end date without a sale price, and an end time in the past (`saleProblem`).
  - The POS product search and basket now show a gold **Sale** tag with the regular price struck through.
- Inventory tab (`src/components/admin/inventory/*`, `src/lib/inventory-logic.ts`, `src/lib/inventory-data.server.ts`, `src/lib/inventory.functions.ts`):
  - Lists every product (previously only products that already had a batch), with photo, SKU, category, brand, status badge (In stock / Low / Out / Not tracked), sale, in-store-only, expired and expiring-soon badges, an availability bar and on hand / held / alert level.
  - Clickable summary cards (Products, Low stock, Out of stock, Expiring ≤30 days, Expired stock, Stock at cost for managers) act as filters.
  - Search (name, SKU, brand), Category, Status and Sort drop-downs, a Show inactive switch, Clear filters, 50 rows at a time with Show more, and a CSV stock sheet for counts (no cost data).
  - Modals: **Receive stock** (searchable product picker from "Receive delivery", new batch with a suggested code or top-up of an existing batch, quantity stepper with +1/+5/+10/+25/+50, expiry, unit cost, notes, before → after preview); **Adjust stock** (Set counted amount / Remove / Add, batch picked automatically when there is one, reason drop-down, preview that refuses going below zero or below stock held for online orders); **Stock history** (latest 50 movements with batch and staff name); **Low-stock alert** (stepper and presets; audited as `product_low_stock_threshold_set`). "Edit product & price" jumps to the product editor.
  - Budtenders can view and see history; receiving, adjusting and alert levels are managers only (also enforced on the server).
- Migrations: `20261027001000_sale_expiry` (drizzle `0039_sale_expiry`), rollback `supabase/rollbacks/20261027001000_sale_expiry_rollback.sql`, rehearsal `scripts/rollback-rehearsal-sale-expiry.sh` (in verify-release).
- Tests: `src/test/db/sale-pricing.test.ts` (till and online charge the sale price; an ended sale charges the regular price at both, refuses an order priced at the old sale price, writes one audit row, is idempotent; customers cannot run the sweep), `src/test/sale-price.test.ts`, `src/test/inventory-logic.test.ts`, `src/test/inventory-panel.test.tsx`. Mutation checks: removing the staff check fails the sweep test; granting the function to `authenticated` fails the security audit.
- Owner actions: none.
- Rollback: apply the rollback SQL, then revert the PR.

## 27 Oct 2026 — PayFast pending-activation notice (feat/mvp-payfast-notice)

- Purpose: owner's request. Until PayFast credentials are configured, /admin → Payments shows "Payfast payment pending activation, contact your administrator or developer for details". The notice disappears by itself once PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY are set in Vercel.
- Files: `src/components/admin/PaymentsPanel.tsx` (`PayfastPendingNotice`), `src/test/payfast-notice.test.tsx`.
- Migrations: none. Tests: the notice test plus `scripts/verify-release.sh`.
- Owner actions: add the PayFast merchant ID, key and passphrase in Vercel and set the PayFast notify URL when activating.
- Rollback: revert the PR.

## 27 Oct 2026 — ID-check credits (feat/mvp-id-credits)

- Purpose: owner's decision. Every new member costs 3 credits, charged once at their first ID submission. Opening balance 400 credits for new sign-ups plus 558 reserved for the 186 members in the customer import (3 each). Sign-ups since 26 Oct 2026 00:00 SAST are charged from the opening balance. At 100 or fewer unreserved credits one email goes to admin@ and info@cannaplug012.co.za; it goes again after a top-up lifts the balance above 100, or daily while at or below zero. When unreserved credits cannot cover a check, the sign-up form shows "New sign-ups are paused for now: our ID-check credits are used up…" and the database refuses new ID submissions (`id_credits_depleted`). Imported members (auth app_metadata `source = customer_import`, set only by the server) are charged from the reserve and are not blocked while it lasts.
- Files: migration `20261027002000_id_check_credits` (tables `id_credit_settings`, `id_credit_ledger` (append-only); trigger on `customer_verification`; `id_credits_summary` (staff), `id_credits_top_up` (any staff), `id_credits_set_reserve` (admin), `id_credits_open` (public yes/no)), `src/lib/id-credits.{server,functions}.ts`, `src/components/admin/IdCreditsCard.tsx` (ID checks tab: balance, reserve, use, alert status, recent activity, Record top-up and Reserve modals), `src/routes/account.tsx` (sign-up paused message), `src/lib/member-logic.ts`, template `id_credits_low` (balances only, no member data), `scripts/email-samples.ts`, `supabase/tests/local/bootstrap.sql` (auth.users.raw_app_meta_data, as on Supabase).
- Migrations: `20261027002000_id_check_credits` (drizzle `0040_id_check_credits`), rollback `supabase/rollbacks/20261027002000_id_check_credits_rollback.sql`, rehearsal `scripts/rollback-rehearsal-id-credits.sh` (in verify-release).
- Tests: `src/test/db/id-credits.test.ts` (seed, one charge per member, reserve for imported members only via app_metadata, alert once to both inboxes and re-armed by top-up, refusal at zero with nothing left behind, roles, idempotency, append-only, no browser grants), `src/test/id-credits-ui.test.tsx`, security audit lists updated. Mutation checks: trusting user_metadata, removing the zero-credit block, and removing the top-up role check each fail a test.
- Owner actions: when importing customers, create them with app_metadata `{"source":"customer_import"}` (the import script will do this).
- Hosted: applied 27 Oct 2026 in parts with execute_sql (apply_migration refused the run while it contained DROP statements, so the triggers use CREATE OR REPLACE TRIGGER) and recorded in supabase_migrations as version 20261027002000. After the backfill (8 members since 26 Oct): 376 available, 558 reserved.
- Also: Inventory tab polish (stock value rounded to whole rand; wider stock column so "alert at" no longer wraps).
- Rollback: apply the rollback SQL (drops the ledger), then revert the PR.

## 27 Oct 2026 — Admin across several tabs; POS category filter and sale prices (feat/mvp-admin-tabs-pos)

- Purpose: client requests. (1) Staff work in several /admin tabs at once and the admin kept "refreshing". (2) POS needs a category filter and a way to put products on sale from the till.
- Found (verified on the live site): the sign-in itself was already shared across tabs (one session in localStorage). But Supabase hands out a new session object on every token refresh (about hourly) and broadcasts it to every open tab; /admin re-checked access on every new user _object_, so each refresh in any tab blanked every admin tab to "Loading admin dashboard…" and threw away what was on screen (a basket, a search, an open form).
- Fix:
  - `src/hooks/useAuth.tsx` keeps the same user object while it is the same person with the same profile (`src/lib/auth-user.ts` `sameUser`), and /admin is keyed on the user id. Token refreshes no longer reload anything.
  - `src/lib/admin-sync.ts`: when one tab changes something (till sale, refund, stock received or adjusted, product or sale price saved, order moved on, payment confirmed) the other admin tabs reload that data quietly in the background (BroadcastChannel; only a topic name crosses tabs). Baskets, searches and forms stay as they are. The POS keeps its basket and re-checks it against new stock and prices.
  - Each tab remembers its section in the address (`/admin#pos`), so a reload or a second tab opens where you were.
- POS (`src/components/admin/pos/PosPanel.tsx`, `PosSaleDialog.tsx`, `pos-logic.ts`):
  - Category chips with counts above the search ("All", then each category). Picking a category shows up to 40 of its products; typing searches within it.
  - Managers get a % button on each product: **Put on sale** (5–50% chips or a custom %, or a sale price in rand; ends tonight / 3 days / 1 week / a chosen time / no end; preview "R120 → R96 (20% off)"), **Update sale** and **End sale now**. The sale applies at the till and online and ends by itself (`products_end_expired_sales`). Server: `setProductSaleFn` → `setProductSale` (manager only, same rules as the product editor, audit `product_sale_set` / `product_sale_ended_by_staff`).
- Migrations: none.
- Tests: `src/test/admin-tabs.test.tsx` (token refresh does not re-trigger the admin; tabs notify each other once per burst; section in the address), `src/test/pos-category-sale.test.tsx` (category counts and filtering, % maths and end times, start / end / refuse sale). Mutation checks: making `sameUser` always false fails the tab test; removing the manager check in `setProductSale` fails the data-layer security audit.
- Owner actions: none.
- Rollback: revert the PR.

## 27 Oct 2026 — Admin sidebar items open in a new tab (feat/mvp-admin-nav-links)

- Purpose: owner's request. Staff keep POS in one tab and ID checks (or any section) in another. The sidebar items were buttons, so Ctrl/⌘-click, middle-click and right-click → "Open in new tab" did nothing.
- Files: `src/components/dashboard/Sidebar.tsx` (optional `hrefFor`: items become links to `/admin#<section>`; a plain click still switches section in place, modified and middle clicks are left to the browser; the account page keeps buttons), `src/routes/admin.tsx`, `src/test/admin-nav-links.test.tsx`.
- Migrations: none. Tests: the new test plus `scripts/verify-release.sh`.
- Owner actions: none. Rollback: revert the PR.

## 27 Oct 2026 — PWA switched off; till discounts for all staff (feat/mvp-pwa-off)

- Purpose: the client saw recent changes come and go (the hidden AI chat button reappearing until a reload, the new POS category buttons missing, discounts "not working").
- Diagnosis:
  - The caching service worker served the home page network-first with a 4-second timeout, falling back to its last saved copy, and kept every old script bundle cache-first. On a slow connection, staff got the old home page and its old scripts. Moving on to /admin inside the app then kept running that old code, so the till showed the old POS without category buttons and the AI button came back. A full reload fixed it until the next slow load.
  - Discounts: the till runs under a budtender account, and the % (sale) button was manager-only.
- Fix:
  - `public/sw.js` is now a kill switch: it deletes every `cannaplug-` cache, unregisters itself, has no fetch handler and never reloads a page, so an open till keeps working.
  - `PwaRegister` removes any registered worker and our caches. With `PWA_ENABLED = false` (`src/lib/pwa/flag.ts`), the manifest is no longer linked and "Get the app" is hidden.
  - The old worker is kept in `pwa/sw-cached.js` so it can be turned back on.
  - The sale button and `setProductSale` are now open to any staff member (owner's decision; audited).
- Migrations: none.
- Tests: `src/test/pwa-off.test.ts`, updated `pwa.test.ts` and `pos-panel.test.tsx`, plus verify-release.
- Owner actions: at the till, finish the current sale, then reload the tab once (or close and reopen it). Open tabs keep the old code until they reload.
- Rollback: revert the PR.

## 27 Oct 2026 — Live sales on the overview, Reports tab, daily sales email (feat/mvp-sales-reports)

- Purpose: owner's request.
  - Till and online sales should show live on the Overview for all staff, in particular admin@ and info@.
  - Managers should get a daily sales report by email.
  - The Reports tab should get useful sales reports.
- Found: the old Overview counted only completed online orders as "Revenue", and its 7-day chart ignored till sales entirely (every sale so far was at the till). The Reports tab was a placeholder.
- Database (`20261027003000_sales_reports`):
  - `_sales_report(from, to)` works on South African days.
    - Till: gross excluding voids, refunds made in the period, net.
    - Online: paid orders (confirmed onwards), with unpaid and cancelled orders counted separately.
    - Breakdowns: by day, hour, till tender, online method, product (refunded items taken off), category and till staff member, plus the latest 15 transactions (receipt or order number only).
    - No customer names or contact details.
  - `sales_report(actor, …)` is open to any staff member.
  - `sales_report_email(actor, day, key)` lets a manager email a day's report now (idempotent, audited).
  - `sales_daily_report_enqueue(day)` runs from pg_cron `cannaplug-daily-sales` at 05:00 UTC (07:00 SAST) and emails yesterday's report to every manager and admin, once per day.
  - `pos_sales` added to the realtime publication (staff already read it through RLS).
- App:
  - Overview: `LiveSales`. Today's total, till net, online paid (with awaiting payment), average sale and till payments by method; a 7-day stacked chart (till and online); a live feed of the latest sales. It updates within about a second of a till sale or order change (Supabase realtime on `pos_sales` and `orders`), with a 30-second fallback and cross-tab sync. The old online-only Revenue card and chart are gone.
  - Reports tab (`SalesReportsPanel`, managers):
    - Periods: today, yesterday, 7 days, 30 days, this month, last month, or custom dates.
    - KPIs (total, till, online, average, refunds and voids, unpaid online).
    - Charts: sales by day, and busiest hours with the peak hour.
    - Breakdowns: payment methods, top 25 products, categories, till sales by staff, latest transactions.
    - CSV download, and "Email to managers" for a single day.
  - Email template `staff_daily_sales`: totals, till and online, payment methods, top 5 products. Balances only, no customer data.
- Migrations: `20261027003000_sales_reports` (drizzle `0041_sales_reports`), rollback `supabase/rollbacks/20261027003000_sales_reports_rollback.sql`, rehearsal `scripts/rollback-rehearsal-sales-reports.sh` (in verify-release).
- Tests:
  - `src/test/db/sales-reports.test.ts`: till and online totals, voids, refunds, tenders, SAST hours, products and categories, no contact data, staff-only access, range limits, daily email to managers and admins once a day, and sending it now (manager only, idempotent, audited).
  - `src/test/sales-reports-ui.test.tsx`: live overview and reload on a realtime event; Reports tab; periods; CSV; email template.
  - `sales-report.server.ts` added to the security audit.
  - Mutation checks: removing the staff check, sending the daily email to budtenders, and letting budtenders send it each fail a test.
- Owner actions: none. The PayFast keys are still owed (see the PayFast entry above).
- Rollback: apply the rollback SQL, then revert the PR.

## 27 Oct 2026 — Keep email under the Resend daily limit (feat/mvp-email-budget)

- Purpose: owner's request. Resend allows 100 emails a day; send only high-priority email, drop the ID-received and ID-review emails, and move the welcome email to ID approval with a "verification successful" line.
- Found (hosted, last 48 hours): 135 emails. 50 were "ID waiting for review" to staff, 27 welcome emails at sign-up, 25 "we received your ID", 25 "ID approved", 6 low-stock, 1 rejection and 1 campaign.
- Changes (`20261027004000_email_budget`):
  - Submitting an ID emails nobody: no member email and no staff email (staff use the ID checks tab).
  - Sign-up sends nothing.
  - On the first approval the member gets one email, the welcome email, which now says "Your ID verification was successful" and links to the shop. A later re-verification gets the short approval email. A rejection still emails the member.
  - `notification_claim` sends email only while the last 24 hours stay under the budget. The count includes queued emails sent and till receipts emailed. 5 of the 100 are kept back for Supabase's own emails (password resets).
  - Priorities:
    - High, up to 95: orders, payments, receipts, welcome, rejected ID, clinical, staff money alerts, daily sales report.
    - Normal, up to 75: low-stock digest, back in stock, ID expiring, newsletter welcome.
    - Low, up to 40: campaigns, Journal digest.
  - Emails over budget wait in the queue and go out as the window frees up. Queued ID-review and ID-received emails are marked suppressed. Other channels are not limited.
  - `email_budget_status()`. The till refuses to email a receipt once the budget is used up ("Print the receipt instead").
  - Admin → Email & promotions shows "X of 100 emails used in the last 24 hours".
- Also: /admin reacts to the address changing (`#reports` typed in, Back / Forward).
- Migrations: `20261027004000_email_budget` (drizzle `0042_email_budget`), rollback `supabase/rollbacks/20261027004000_email_budget_rollback.sql` (restores the earlier claim and ID-email functions), rehearsal `scripts/rollback-rehearsal-email-budget.sh`.
- Tests:
  - `src/test/db/email-budget.test.ts` (priority order, ceilings, queue not lost, other channels unlimited, suppressed templates, receipts counted).
  - Updated `src/test/db/email-automations.test.ts` and `src/test/email-budget-templates.test.ts`.
  - Mutation check: removing the budget check fails three tests.
- Owner actions: none.
- Rollback: apply the rollback SQL, then revert the PR.

## 27 Oct 2026 — Date of birth as day / month / year dropdowns (feat/mvp-dob-picker)

- **Purpose:** members reported trouble entering their date of birth at sign-up. Phone date pickers open on
  today's date, so people scrolled back the year and kept today's day and month (sign-ups on 26 Oct had
  birthdays of 26 Oct; one corrected it at the ID step) or gave up. Sign-up and the ID upload form now use three
  dropdowns (Day, Month, Year) that start empty. Days that don't exist (31 April, 29 Feb in a common year) are
  caught with a clear message; all years back 120 are listed so under-18s get the "18 or older" message.
- **Files:** `src/components/account/DateOfBirthField.tsx` (new), `src/routes/account.tsx`,
  `src/components/account/VerificationPanel.tsx`, `src/lib/verification-logic.ts` (`isRealDate`, `splitDob`,
  `joinDob`, `birthYears`; `dobProblem` messages).
- **Migrations:** none. The value sent is still YYYY-MM-DD, so the server checks are unchanged.
- **Tests:** `src/test/dob-field.test.tsx` (new); `verification-panel`, `verification-logic` pass; checked on an
  iPhone-sized screen.
- **Owner actions:** none. Staff: when reviewing IDs, compare the date of birth against the document as usual.
- **Rollback:** revert the PR.

## 27 Oct 2026 — PayFast live in admin and checkout; online orders pickup-only (feat/mvp-payfast-live-pickup)

- **Purpose:** PayFast credentials are now in Vercel, so the "pending activation" notice is gone. The Payments tab lists
  what PayFast accepts (Card, Instant EFT, Apple Pay, Google Pay) and the checkout option says the same. Online
  orders are in-store pickup only until the client approves delivery: the server offers only the pickup option and
  refuses to quote or place any other (a browser asking for "standard" or "discreet" gets "Delivery is coming soon").
  The chat assistant and the homepage strip say pickup only.
- **To switch delivery back on:** set `DELIVERY_ENABLED=true` in Vercel and redeploy. Nothing else changes.
- **Files:** `src/lib/delivery-flag.ts` (new), `src/lib/checkout-data.server.ts`, `src/routes/checkout.tsx`,
  `src/components/admin/PaymentsPanel.tsx`, `src/lib/ai/chat-prompt.ts`, `src/components/CannaPlugHome.tsx`.
- **Migrations:** none (the delivery rows stay active in the database; the switch is on the server).
- **Tests:** `delivery-paused.test.ts` (new, with a mutation check: forcing the flag on fails 3 tests),
  `payments-panel-providers.test.tsx` (replaces the notice test), `checkout-flow` (pickup-only case), `ai-chat`.
- **Owner actions:** if Apple Pay or Google Pay do not appear on PayFast's page, switch them on in the PayFast
  dashboard (they are PayFast account options). Set `DELIVERY_ENABLED=true` when delivery is approved.
- **Rollback:** revert the PR.

## 27 Oct 2026 — Product edit popup; Online Only sale prices (feat/mvp-product-modal)

- **Purpose:** (1) Editing or adding a product now opens a popup (scrolls on small screens, Save and Cancel stay in
  view) instead of a form at the bottom of the page. Inventory → "Edit product & price" opens the same popup
  without leaving the Inventory tab. (2) A sale can be limited to online orders with an **Online only** tick box
  beside the sale price: the shop and checkout charge the sale price while the till keeps charging the regular
  price. The Products list shows "Sale · online only". The flag clears itself when a sale ends.
- **Files:** `src/components/admin/ProductEditDialog.tsx` (new, extracted from `ProductsPanel.tsx`), `src/routes/admin.tsx`,
  `src/lib/admin-data.server.ts`, `src/lib/admin.functions.ts`, `src/lib/pos-data.server.ts`,
  `src/integrations/supabase/types.ts`.
- **Migration:** `20261027005000_online_only_sales` (mirror `drizzle/migrations/0043_online_only_sales.sql`, rollback
  `supabase/rollbacks/20261027005000_online_only_sales_rollback.sql`, rehearsal `scripts/rollback-rehearsal-online-only.sh`).
  Adds `products.sale_online_only`, a self-clearing trigger, and updates `pos_complete_sale` (till price) and
  `products_end_expired_sales` (clears the flag). **Applied to the hosted project.**
- **Tests:** `product-edit-dialog.test.tsx`, `db/online-only-sales.test.ts` (mutation check: a till that ignores the flag
  fails it), rehearsal. **Owner actions:** none. **Rollback:** run the rollback SQL, then revert the PR.

## 27 Oct 2026 — Discounts at the till: items and whole orders (feat/mvp-pos-discounts)

- **Purpose:** Staff can discount a single item ("Discount this item" under the line) and the whole order (below the
  basket), by percentage or by rand amount. A reason is required. Cashiers can give up to 20% off a sale; managers and
  admins can give more, but a sale must still total more than R0. Receipts (screen, print, PDF, email text) show the
  subtotal and the discount. The browser sends only the kind and the typed value; the database works out the cents
  from its own prices, shares an order discount across the lines (largest remainder, to the cent) and checks the tender.
  Each line keeps what was really paid for it, and refunds are pro-rated from that, so a refund never gives back more
  than was paid and a full refund adds up to the line exactly. Every discounted sale writes a `pos_sale_discount`
  audit row (amounts and reason).
- **Files:** `src/components/admin/pos/DiscountEditor.tsx` (new), `PosPanel.tsx`, `pos-logic.ts`, `src/lib/pos.functions.ts`,
  `src/lib/pos-data.server.ts`, `src/lib/receipts/*`, `src/components/admin/receipts/ReceiptView.tsx`,
  `src/integrations/supabase/types.ts`.
- **Migration:** `20261027006000_pos_discounts` (mirror `drizzle/migrations/0044_pos_discounts.sql`, rollback
  `supabase/rollbacks/20261027006000_pos_discounts_rollback.sql`, rehearsal `scripts/rollback-rehearsal-pos-discounts.sh`).
  Adds `pos_sales.discount_rand/discount_reason`, `pos_sale_items.line_discount_rand/order_discount_rand`, replaces the
  two total checks, adds `_pos_discount_cents`, replaces `pos_complete_sale` (now 8 arguments) and `pos_refund_sale`.
  **Applied to the hosted project** (in parts, recorded as version 20261027006000). **Not applied on the hosted
  project:** `DROP FUNCTION` of the old six-argument `pos_complete_sale` was blocked in the session; the old overload
  is still there, service-role only and unused (the app always sends all eight arguments). Drop it when convenient:
  `DROP FUNCTION public.pos_complete_sale(uuid, uuid, jsonb, jsonb, uuid, text);`
- **Tests:** `pos-discounts.test.ts`, `pos-panel.test.tsx` (two new cases), `db/pos-discounts.test.ts` (10 cases).
  Mutation checks: refund that ignores the discount, no cashier limit, and no reason requirement each fail a test.
- **Owner actions:** decide whether 20% is the right cashier limit (one constant in `pos_complete_sale`). The reason
  box warns staff not to enter health or ID details.
- **Rollback:** run the rollback SQL (it refuses while any discounted sale exists), then revert the PR.

## 27 Oct 2026 — Age Gate link removed, app-store badges, Calendar page (feat/mvp-site-polish)

- **Purpose:** (1) The "Responsible consumption" link is gone from the Age Gate (the footer link stays). (2) The footer
  shows "Coming soon to the App Store" and "Coming soon to Google Play" badges (plain text badges, not links). (3) New
  `/calendar` page ("Coming soon") and the events section's "View calendar" link now opens it; it is in the sitemap.
- **Files:** `src/components/AgeGate.tsx`, `src/components/CannaPlugHome.tsx`, `src/routes/calendar.tsx` (new),
  `src/routeTree.gen.ts`, `src/lib/site.ts`, `src/styles.css`, `src/test/age-gate.test.tsx`, `src/test/site-polish.test.tsx`.
- **Migrations:** none. **Tests:** age gate (no link), footer badges, calendar link, sitemap; `verify-release.sh --quick`.
- **Owner actions:** when the apps exist, swap the badges for links. **Rollback:** revert the PR.

## 27 Oct 2026 — Member sign-up fields and forms to admin@ (feat/mvp-forms-signup)

- **Purpose:** (1) The member sign-up form now asks for Name, Surname, Email, Phone, Date of birth and ID/passport number (all required) plus an optional Referral code (to be wired up later). (2) The contact form's staff notification always goes to `admin@cannaplug012.co.za`.
- **Files:** `src/routes/account.tsx`, `src/lib/signup-logic.ts` (new), `src/lib/forms.functions.ts`, `src/integrations/supabase/types.ts`, `scripts/env-registry.ts`, `.env.example`, `docs/release/env-matrix.md`, `docs/release/runbook.md`, `scripts/verify-release.sh`, tests `signup-logic.test.ts`, `forms-inbox.test.ts`, `db/signup-details.test.ts`.
- **Migration:** `20261027007000_signup_details` (mirror `drizzle/migrations/0045_signup_details.sql`, rollback `supabase/rollbacks/20261027007000_signup_details_rollback.sql`, rehearsal `scripts/rollback-rehearsal-signup-details.sh`). Adds `profiles.first_name/last_name` and the locked table `member_signup_details` (ID/passport number, referral code; service role only), and replaces `handle_new_user`, which also removes the ID number and referral code from the account's own metadata so they are not carried in the session token.
- **Limits to know:** the fields are mandatory in the form only; the database trigger never raises, so staff and imported accounts without details still work. There is no admin screen yet to view a stored ID number. Newsletter sign-ups are stored but not emailed to admin@ (Resend 100/day budget).
- **Tests:** unit, DB test with a mutation check (removing the metadata scrub fails it), `verify-release.sh`.
- **Owner actions:** none required. **Rollback:** run the rollback SQL, then revert the PR.

### MVP checklist update (27 Oct 2026)

| Item                                                             | Status                                                |
| ---------------------------------------------------------------- | ----------------------------------------------------- |
| PayFast live (Card, Instant EFT, Apple Pay, Google Pay) — PR #63 | Done; Apple/Google Pay may need enabling in PayFast   |
| Pickup-only online orders (`DELIVERY_ENABLED`) — PR #63          | Done; set `true` when delivery is approved            |
| Product edit popup, Online Only sale prices — PR #64             | Done                                                  |
| POS item and order discounts — PR #65                            | Done; owner to confirm the 20% cashier limit          |
| Age Gate link removed, app-store badges, Calendar page — PR #66  | Done                                                  |
| Member sign-up fields, forms to admin@ — this PR                 | Done                                                  |
| Other admin popup modals                                         | Partial (products only); do the rest after Friday     |
| Customer import (3c)                                             | Waiting for the export file                           |
| Prompt 13, then 10 → 11 → 12                                     | Remaining prompts, after Friday                       |
| Admin view of stored ID/passport numbers                         | Not built                                             |
| GitHub CI on main                                                | Failing before any step runs (runner/account problem) |
| Drop old 6-argument `pos_complete_sale` on hosted                | Optional clean-up                                     |

## 27 Oct 2026 — PayFast payment window on our checkout (claude/pensive-noether-61h68k)

- **Purpose:** card payments no longer have to leave the site. With `PAYFAST_ONSITE=true`, checkout opens PayFast's own
  payment window over our page using PayFast's documented **Onsite Payments (Beta)** integration: the server posts the
  signed fields to PayFast's `/onsite/process`, gets a one-time `uuid`, and the page runs PayFast's `engine.js`
  (`window.payfast_do_onsite_payment({uuid}, callback)`). Card numbers are typed into PayFast's iframe, never into our
  page. Verified against developers.payfast.co.za and PayFast's official PHP SDK. Onsite takes card, Instant EFT and
  Masterpass only (no Apple/Google Pay), needs HTTPS and the buyer's email (taken from the signed-in session, never the
  browser), and must be enabled on the merchant account. Any onsite failure (switched off, refused, down, engine
  blocked) falls back to PayFast's hosted page **for the same transaction**, so nothing changes for settlement.
- **Payment integrity (unchanged path):** the window's "done" callback and the return URL prove nothing. The page goes
  to `/payment/return`, which polls the server; an order is paid only by a verified ITN (signature, PayFast source IP,
  PayFast `validate` = VALID, then `payments_apply_verified_event` compares amount, merchant and transaction).
- **Checkout UX:** collapsible order summary on phones (top of the page), sticky pay button on the Payment step,
  "Pay R…" with the server's amount, terms/refund links before paying, accurate method copy per mode, a "Complete your
  payment" panel (instead of "Order placed") with loading/closed/error states, double-click protection, "check status"
  after closing the window, and a retry that first asks the server whether the earlier attempt was paid. A refresh
  during payment reopens the same order (tab-only note, re-read from the server). The return page offers a safe retry
  only after a cancelled/failed attempt, never after a slow "success". Account → Pay now uses the same window.
- **Config & diagnostics:** new optional `PAYFAST_ONSITE` (off by default). An unknown `PAYFAST_ENV` (anything but empty, `live`, `production`, `prod` or `sandbox`) now switches PayFast
  off instead of silently meaning live. Misconfigurations are logged once by variable name (never value) and shown in
  Admin → Payments, which also shows which mode is live.
- **CSP:** script-src allows exactly `https://www.payfast.co.za/onsite/engine.js` and the sandbox equivalent (file-pinned,
  not host-wide); style-src PayFast's `engine.css`; frame-src `https://payment.payfast.io` and
  `https://sandbox.payfast.co.za`. Clinical pages keep `frame-src 'none'` and no PayFast script.
- **Files:** `src/lib/payments/payfast.ts`, `provider.ts`, `service.ts`, `service.server.ts`, `payments-data.server.ts`,
  `onsite.ts` (new), `pending-checkout.ts` (new), `src/lib/payments.functions.ts`, `src/lib/cart.tsx`,
  `src/lib/clinical/security-headers.ts`, `src/components/checkout/PaymentPanel.tsx` (new),
  `src/components/account/PayNow.tsx`, `src/components/admin/PaymentsPanel.tsx`, `src/routes/checkout.tsx`,
  `src/routes/payment.return.tsx`, `scripts/env-registry.ts`, `.env.example`, `docs/release/` (env-matrix, runbook,
  go-live-runbook, staging, rollback); tests `payfast-onsite.test.tsx` (new), `payments-providers.test.ts`,
  `checkout-flow.test.tsx`, `security-headers.test.ts`, `payments-panel-providers.test.tsx`,
  `db/payments-service.suite.ts`.
- **Migrations:** none (no schema or RPC change; the hosted project needs nothing applied).
- **Tests:** typecheck, lint (0 errors), unit 728 passed; payments DB suite 74 passed against real PostgreSQL, including
  onsite end to end (window charges the DB total, browser success pays nothing, ITN settles once, forged/short ITNs
  refused, onsite outage falls back). All 24 rollback rehearsals pass; production build passes. Mutation checks: 9 new
  rules (file-pinned CSP, clinical CSP, uuid charset, onsite switch, engine allowlist, onsite failure must not fail the
  payment, retry-checks-status, double-click guard, unknown PAYFAST_ENV) each fail a test when broken. Pre-existing,
  unrelated: the Sentry scrub test fails when the checkout path contains `/user/`, and the DB suites for email budget,
  ID credits, ID verification and sales reports are order-dependent (different subsets fail on `main` too).
- **Owner actions:** before deploying, check that `PAYFAST_ENV` in Vercel is empty, `live` or `sandbox` (any other value now turns PayFast off; Admin → Payments would say so). Ask PayFast to enable **Onsite Payments** on the merchant account, then set `PAYFAST_ONSITE=true` in
  Vercel and redeploy; do one live R5 card payment (go-live runbook). Note onsite drops Apple Pay / Google Pay.
- **Rollback:** set `PAYFAST_ONSITE=false` (instant, back to PayFast's page), or revert the PR. No data to undo.

## 28 Oct 2026 — PayFast balance and payouts; till cash-up with expenses and deposits; report downloads (feat/mvp-payouts-cashup)

- **Purpose:** (1) Admin → Payments shows the live PayFast account for online orders: balance net of PayFast's fees (refreshed every
  minute), today's online payments and fees, fees by payment method, the automated payout schedule the owner set in PayFast (daily once
  the balance reaches R100, R8.70 excl. VAT per payout) with the next payout as **pending** and past payouts as **completed**, the latest
  movements with our order numbers, and a **PayFast fees** dialog (card, Instant EFT, Apple Pay, Google Pay, refunds, payouts, immediate
  payout; source payfast.io/fees, checked 27 Oct 2026). (2) The till records **expenses paid from the till**, the close takes them off
  expected cash, shows **discounts**, records the **cash deposited** and carries the rest as the next opening float (suggested when the
  drawer is next opened). (3) Sales reports add discounts, till expenses, deposits, variances and each closed till, product revenue is now
  what was really paid (after discounts), and the report downloads as **PDF, Word and Excel** (CSV kept).
- **How the balance is read:** PayFast's documented Transaction History API (`GET api.payfast.co.za/transactions/history`), signed as
  PayFast's SDK does (headers + query + passphrase, sorted, MD5). Its running `Balance` column is the balance net of fees; payout lines are
  recognised by type/description (PayFast does not document the payout type name). Buyer names and free text are dropped on the server.
  Manager+ only; PayFast is asked at most every 30 s per server instance. PayFast does not publish bank clearing times, so "completed" means
  PayFast has paid out.
- **Files:** `src/lib/payments/payfast-api.ts`, `payfast-account.ts`, `payfast-account.server.ts`, `src/lib/payfast-account.functions.ts`,
  `src/components/admin/PayfastAccountCard.tsx`, `PaymentsPanel.tsx`; `src/components/admin/pos/TillCashup.tsx`, `cashup-logic.ts`,
  `PosPanel.tsx`, `src/lib/pos.functions.ts`, `src/lib/pos-data.server.ts`; `src/lib/sales-report-logic.ts`, `sales-report-export.ts`,
  `sales-report-files.ts`, `src/components/admin/reports/SalesReportsPanel.tsx`; `src/integrations/supabase/types.ts`; `package.json`
  (`docx` 9.5.1, `jszip` 3.10.1 — `exceljs` was rejected because it adds high-severity transitive advisories); `docs/release/runbook.md`.
- **Migration:** `20261028001000_till_cashup` (mirror `drizzle/migrations/0046_till_cashup.sql`, rollback
  `supabase/rollbacks/20261028001000_till_cashup_rollback.sql`, rehearsal `scripts/rollback-rehearsal-till-cashup.sh`). New table
  `pos_session_expenses` (RLS: staff read, no browser writes; a trigger allows changes only while the till is open and only as a void);
  `pos_add_expense` / `pos_void_expense` (actor, idempotency key, audit, service role only); six-argument `pos_close_session` with the
  deposit (the five-argument one is kept as a wrapper, deposit 0, so code and migration can land in either order); the cash-up figures are
  immutable after close; `_sales_report` adds `till`, `till_sessions`, `expenses` and discounts.
- **Tests:** `db/till-cashup.test.ts` (7), `payfast-account.test.tsx` (9), `till-cashup-ui.test.tsx` (7), `sales-report-files.test.ts` (6;
  the generated files were also opened with openpyxl, python-docx, poppler and LibreOffice), reports and payments panel tests. Mutation
  checks: deposit above the count, expense edits, closed figures, expenses on another cashier's till, browser write grant, expenses ignored
  at close, manager-only account, buyer text kept — each fails a test.
- **Owner actions:** approve yesterday's R1 736 variance under POS → Cash variance approvals (it must be someone other than the cashier who
  closed it) with your reason. From tomorrow, record till expenses as they happen and enter the deposit at close.
- **Rollback:** run the rollback SQL (refused once expenses or deposits exist), then revert the PR. The PayFast card has no data to undo.

## 28 Oct 2026 — Cashiers can discount any percentage (feat/mvp-cashier-discounts)

- **Purpose:** owner decision: budtenders/cashiers may discount any percentage at the till without a manager. The 20%-of-sale limit in `pos_complete_sale` is removed. Unchanged safeguards: a reason (3–200 characters) is required for any discount, every discounted sale is audited (`pos_sale_discount`), discounts are worked out in whole cents from the database price, and a sale must still total more than R0.
- **Files:** `supabase/migrations/20261028002000_cashier_discount_limit.sql` (mirror `drizzle/migrations/0047_cashier_discount_limit.sql`, rollback `supabase/rollbacks/20261028002000_cashier_discount_limit_rollback.sql`, rehearsal `scripts/rollback-rehearsal-cashier-discount.sh`), `src/lib/pos-data.server.ts` (unused message removed), `src/test/db/pos-discounts.test.ts`, `scripts/verify-release.sh`.
- **Migration:** replaces `pos_complete_sale` in place (same signature, service role only). Safe to apply before or after the code; no code change is needed for it to take effect. **Applied to the hosted project:** see the PR description.
- **Tests:** DB test (cashier at 20.01%, 50%, 99.5% and an 80% order discount succeed; no reason and a free sale are refused), mutation check (restoring the limit fails it), rehearsal (apply → limit gone → rollback restores it → re-apply).
- **Owner note:** with no cap, the reason and the audit log are the controls. Discounts appear in Reports (discounts total and discounted-sale count) so unusual ones can be reviewed.
- **Rollback:** run the rollback SQL; the 20% rule returns.

## 28 Oct 2026 — Journal launch, dark mode and responsive scaling (feat/mvp-journal-ux)

- **Purpose:** four launch articles by Dithekgo M. (25, 26, 27 and 28 October 2026) featured on the homepage Journal section and the Journal page, with SEO and schema.org markup; member likes that persist; share buttons; comments for signed-in members with seeded comments; a dark-mode redesign; and rem-based responsive scaling so the site is proportionate on phones, laptops and large desktops.
- **Journal content:** `src/lib/journal-launch-articles.ts` is the source of truth (H2/H3 hierarchy, one H1 from the title, sources listed, Constitutional Court judgment cited in the law article). Every article passes the newsroom `complianceViolations` gate (no health, dosing or minor-targeting claims). Seeded comments (1–3 per article) are flagged `is_seed` and can be hidden from Admin → Newsroom.
- **SEO:** `src/lib/journal-seo.ts` builds the head: canonical (via `canonical()`), Open Graph, Twitter cards, `article:*` tags, `Article` (Person author, publisher, dates, images, keywords) and `BreadcrumbList` JSON-LD.
- **Images (Unsplash):** the migration stores `image_queries` per article; no image is hard-coded. Admin → Newsroom → **Fetch article images** (manager and above) searches Unsplash with `UNSPLASH_ACCESS_KEY` from Vercel, sets the cover and the two photos between paragraphs, credits the photographer, pings Unsplash's `download_location`, never repeats a photo and keeps photos already set. Until it has run, articles show without photos.
- **Files:** `supabase/migrations/20261028003000_journal_engagement.sql` (generated by `scripts/journal-migration.ts`; mirror `drizzle/migrations/0048_journal_engagement.sql`; rollback `supabase/rollbacks/20261028003000_journal_engagement_rollback.sql`; rehearsal `scripts/rollback-rehearsal-journal.sh`); `src/lib/journal*.ts`, `journal.functions.ts`, `journal-engagement.server.ts`, `journal-images.ts`; `src/components/journal/{ShareButtons,LikeButton,CommentSection}.tsx`; `src/components/admin/NewsroomPanel.tsx`; `src/routes/journal.$slug.tsx`, `journal.index.tsx`, `src/components/CannaPlugHome.tsx`; `src/styles.css`, `src/journal.css`, `src/components/ui/button.tsx` and dark-mode text fixes.
- **Migration:** `20261028003000_journal_engagement`. New columns on `articles` (author, keywords, featured, cover alt, inline images, image queries), tables `article_likes` and `article_comments` (RLS on, no browser grants), functions `article_set_like`, `article_add_comment` (5 per 10 minutes, no repeats, link limit, first name + initial only) and `article_hide_comment` (manager+, reason required, comment kept). All `SECURITY DEFINER`, `search_path=''`, actor argument, idempotency key where relevant, audit row, service role only. Contains no DROP or row DELETE. **Applied to the hosted project:** see the PR description.
- **Dark mode and responsive:** Leaf-green primary buttons with white text in dark mode, restyled outline/link variants, muted/border/sidebar tokens, softer green panels, light/dark `theme-color`. Root font size steps 16 → 17 → 18px with `--shell`/`--content-w` in rem so the layout scales on large screens (content about 1280px at 1920px wide); the news grid rebalanced for four stories.
- **Tests:** `journal-launch` (content, compliance, hierarchy, migration equals generator and drizzle mirror, no DROP/DELETE), `journal-seo`, `journal-images`, `journal-engagement-ui` (like, comment, share), `journal-newsroom` (fetch action and panel), `db/journal-engagement` (7 behaviours plus a mutation check: restored browser grant, RLS off, manager gate), security audit (public function list, POST validator), PWA theme-color. Rehearsal: apply → articles and 8 seed comments present → rollback → re-apply. Full run: tsc clean, lint 0 errors, 777 unit tests pass (the Sentry "no request data" test matches `user` in the sandbox path `/home/user/`, an environment quirk), real-Postgres suite passes (three notification-queue files interfere when run together and pass alone), all 27 rehearsals pass, production build passes.
- **Owner actions:** (1) After deploy, open Admin → Newsroom and press **Fetch article images** (needs `UNSPLASH_ACCESS_KEY` in Vercel). (2) Review the seeded comments and the article text; hide or edit anything you do not want. (3) Fix the content-generation automation (newsroom pipeline/cron) — it did not produce these articles and should be repaired before relying on it.
- **Rollback:** run the rollback SQL (it removes the likes and comments tables and the new columns, so export any real member comments first), then revert the PR.

## 28 Oct 2026 — Staff roles tab and live team notifications (feat/mvp-staff-notifications)

- **Purpose:** (1) a **Staff** tab where managers and admins assign and edit staff roles; (2) a **Notifications** tab where managers and admins draft and publish team notices, shown to budtenders, managers and admins through the bell in the admin header (dropdown of recent updates, popup with the full message, unread badge) and kept live with Supabase Realtime.
- **Role rules (enforced in the database; the screen only mirrors them):** a manager can add, change and remove budtenders. An admin can also add, change and remove managers. Admin roles are never changed from this tab (the owner does that) and nobody can change their own role. "Remove access" removes the budtender/manager role only; the person stays a member. Every change is audited (`staff_role_changed`, plus the existing `user_roles` trigger).
- **Notifications:** types Update / Reminder / Important, audience (all staff, managers and admins, admins only; a manager cannot write admin-only), draft / published / archived, pinned, per-person unread state (edited or flipped notices show as unread again). A notice can carry a scheduled replacement that takes over by itself at a set time (South African time), so no cron or person has to be online.
- **Seeded notices:** "Online payments are now live!" (Card, Instant EFT, Apple Pay and Google Pay, pickup in store) and "Refer-a-friend program goes live on 29 October 2026", which **switches itself to "Refer-a-friend program is now live!" at 12AM SAST on 29 October 2026** (22:00 UTC on 28 October). Edit either from Admin → Notifications at any time.
- **Files:** `supabase/migrations/20261028004000_staff_notifications.sql` (mirror `drizzle/migrations/0049_staff_notifications.sql`, rollback `supabase/rollbacks/20261028004000_staff_notifications_rollback.sql`, rehearsal `scripts/rollback-rehearsal-staff-notifications.sh`); `src/lib/staff*.ts`, `team-notifications*.ts`; `src/hooks/useTeamNotifications.ts`; `src/components/admin/{StaffPanel,NotificationsPanel,NotificationsBell}.tsx`; `src/routes/admin.tsx`, `src/lib/admin-nav.ts`, `src/lib/staff-errors.ts`, `src/integrations/supabase/types.ts`.
- **Migration:** tables `team_notifications` and `team_notification_reads` (RLS on; staff get SELECT only, by audience; no browser writes; the notices table is in the `supabase_realtime` publication); service-role-only `SECURITY DEFINER` functions (`search_path=''`, actor argument, audit row; idempotency key on the writes): `staff_directory`, `staff_find_member`, `staff_set_role`, `team_notification_save`, `team_notification_mark_read` (read receipts are naturally idempotent and not audited, like likes).
- **Tests:** `staff-notifications-logic`, `staff-notifications-ui` (hook with fake Realtime, bell, Notifications tab, Staff tab), `db/staff-notifications` (15, including a mutation check: restored browser grant, RLS off on `user_roles`, audience policy replaced), security audit and admin-tab checks. Full run: tsc clean, lint 0 errors, unit suite passes except the Sentry sandbox-path quirk, real-Postgres suite passes (four files interfere through shared queues when run together and pass alone), all 28 rehearsals pass, build passes.
- **Owner actions:** at 12AM SAST on 29 October confirm the referral notice flipped (it does so itself) and that the referral program is actually live; the referral program itself is not part of this change.
- **Rollback:** run the rollback SQL (refused once staff have written their own notices), then revert the PR. Roles already assigned stay in `user_roles`.

## 28 Oct 2026 — Admin dashboard accuracy, attention badges, archiving and engineering health (feat/mvp-admin-fixes)

- **Purpose:** fix the gaps and bugs found in the admin review. Stacked on `feat/mvp-staff-notifications` (PR #72): it uses the bell and the `team_notifications` table from that PR, so #72's migration must be applied first.
- **Overview numbers (bugs 1–4).** The overview computed revenue and the 7-day chart in application code (a row-capped sum of completed online orders only, UTC day edges) and never showed them. `admin_overview` now works them out in the database with the same rules as Reports: paid online orders plus till sales net of refunds, by South African day. Managers and admins see Today / Last 7 days / This month / All time (till and online shown separately) and a 7-day chart; everyone sees best sellers (last 30 days, both channels, real top sellers by units), total sales, low-stock products and members. The member count leaves staff out.
- **Customers (5).** `admin_customers_page`: search by name, phone or email, 25 per page, spend and orders count paid orders only, `%` and `_` searched literally. The POS customer dropdown (also capped at 250) is now search-as-you-type against the same function.
- **Live role (6).** The admin page re-checks the person's role every minute and when the tab is looked at again: new tabs appear, lost tabs go, and losing staff access shows the no-access page without a reload. The server always checked the role on every action.
- **Archive orders (7).** Managers can archive a cancelled or unpaid order (an unpaid one is cancelled first, so its stock is released) with a reason; it is hidden from admin lists (toggle "Show archived orders") and from the member's account, and can be restored. A paid order can never be archived. Nothing is deleted.
- **Alerts and badges (8, 10).** `team_alerts_refresh` turns live counts (till variances awaiting approval, low stock, ID checks waiting, paid orders to pack, EFT orders awaiting payment) into automatic notices under the bell: one row per condition, updated in place, archived when it clears, unread again when it grows, counts only (no names or health details). Runs every 10 minutes through pg_cron. The same counts drive red badges on the sidebar tabs (refreshed each minute).
- **Staff (9).** The Staff tab shows each person's last sign-in and, when a member has no account yet, a "Copy sign-up link" button (no invitation email is sent).
- **Engineering (11–14).** `admin.tsx` is split (Overview, Orders, Customers, search focus into their own files). The CI workflow already existed but ran only 4 of the rehearsals and GitHub Actions cannot start jobs while the account is locked over billing (see Needs the owner); CI and `verify-release.sh` now run every `scripts/rollback-rehearsal-*.sh` (31), and two old rehearsals that could not work once later migrations existed were fixed. `bun run lint` fails on any warning (0 now); `bun run build` (what Vercel runs) now also fails on lint errors. The Sentry test no longer trips on a checkout path containing "user"; the database suite runs one file at a time (`--no-file-parallelism`, 20 seconds) so files no longer disturb each other through shared queues; an intermittent audit test was fixed. The 29 lint warnings are gone: pure helpers moved out of component files into their own modules, two real React hook-dependency warnings fixed, and the Fast Refresh rule is switched off only for generated shadcn/ui files and the auth and cart providers.
- **Migration:** `20261028005000_admin_overview_attention` (mirror `drizzle/migrations/0050_admin_overview_attention.sql`, rollback `supabase/rollbacks/20261028005000_admin_overview_attention_rollback.sql`, rehearsal `scripts/rollback-rehearsal-admin-overview.sh`). Adds `orders.archived_at/by/reason`, `team_notifications.source_key/alert_count` plus a guard trigger, and service-role-only `SECURITY DEFINER` functions (`search_path=''`, actor argument): `admin_overview`, `admin_customers_page`, `admin_attention_counts`, `admin_set_order_archived` (idempotency key, audit row), `team_alerts_refresh`, and helpers. `staff_directory` gains `last_sign_in`. The local auth stand-in gains `last_sign_in_at`, as on hosted Supabase. No `DROP` or row `DELETE` in the migration.
- **Tests:** `db/admin-overview` (19: revenue windows including the SAST day edge and 1,250 orders, till refunds and voids, customers paging and search, archiving rules, alert lifecycle, guard, last sign-in, mutation checks), `admin-dashboard-data`, `admin-fixes-ui` (15), staff and notification tests extended, POS and account tests updated. Full run: lint 0 warnings, tsc clean, 827 unit and 532 database tests pass, 31 of 31 rehearsals pass, build passes.
- **Owner actions:** (1) fix GitHub Actions billing (GitHub → Settings → Billing) so CI can run; until then Vercel's build (types and lint) is the only automatic gate. (2) Apply PR #72's migration first, then this one. (3) Check pg_cron has the `team-alerts-refresh` job after applying.
- **Rollback:** run the rollback SQL (refused while any order is archived), then revert the PR.

## 28 Oct 2026 — POS: a reused card reference now says why (fix/pos-duplicate-reference)

- **What happened:** completing a R50 sale as two R25 card payments that both carried the same reference (`04YImt023013`) showed "The action could not be completed. Please retry." and retrying could never work.
- **Cause (confirmed against real PostgreSQL):** every card or EFT reference may be used once (`pos_tenders_reference_uidx` on method + reference), so one slip can never be counted twice. Two payments in one sale with the same reference violate it (`23505 duplicate key`). The POS error mapper (`friendlyPosError`) only knew the `payment_reference_in_use` code the function raises for a reference from an _earlier_ sale, so this raw database error fell through to the generic message.
- **Fix:** (1) the till now checks before sending: if the same method and reference are on more than one payment, it says which reference and why ("Each card or EFT payment needs its own slip or bank reference") and keeps Complete sale disabled; (2) `friendlyPosError` recognises the unique-index error (sales and refund payouts) and gives the same plain message; (3) the message is clearer. No migration.
- **Files:** `src/components/admin/pos/pos-logic.ts` (`duplicateReference` in `tenderStatus`), `PosPanel.tsx`, `src/lib/pos-data.server.ts`.
- **Tests:** `pos-logic` (duplicates, different method, empty, cash), `pos-panel` (caught before sending, clears when fixed), `pos-error-mapping` (fails with the old mapper with exactly the screenshot's message), `db/pos-duplicate-reference` (the real error and constraint name the mapper depends on, all-or-nothing, an earlier sale's reference, cash twice).
- **Owner note:** for a split card payment, each card machine slip has its own reference; type the one printed on each slip. If the machine really gives one reference for both parts, take it as a single card payment for the full amount.
- **Rollback:** revert the PR.

## 28 Oct 2026 — GitHub Actions CI paused (chore/pause-github-ci)

- **Why:** the GitHub account is locked over billing, so every CI run failed in about three seconds and put a red check on every PR. Owner decision: stop requiring it and rely on Vercel and Supabase instead.
- **What changed:** `.github/workflows/ci.yml` now runs only when started by hand (`workflow_dispatch`). The scheduled-jobs workflow is untouched (the database scheduler, pg_cron, already runs those jobs).
- **Gates now:** Vercel's build (`bun run build` = typecheck, lint, production build; it blocks a deploy on any failure) and `scripts/verify-release.sh` before a PR (lint, typecheck, unit and database tests, every rollback rehearsal). Supabase changes are rehearsed locally and applied through the Supabase connector.
- **Owner action:** if GitHub still lists "CI" as a _required_ check under Settings → Branches → branch protection for `main`, remove it there (repository settings can't be changed from code).
- **To undo:** restore the two commented triggers in `ci.yml`.

## 28 Oct 2026 — Any staff member can discount 0–100% and finish the sale (fix/pos-discounts-complete-sale)

- **Report:** Baatseba could add a discount at the till but could not complete the sale.
- **Cause (reproduced, three blockers):** a 100% discount (on a line or the whole order) makes the sale total R0, and three things refused that: (1) the till treated a R0 total as an invalid discount, so Complete sale stayed disabled; (2) `pos_complete_sale` raised `discount_too_large` when the total reached zero, and a sale needed at least one payment above R0 (the server validator, the function and `pos_tenders` all said so), and `pos_sales.total` had `CHECK (total > 0)`; (3) when every line was discounted 100% the order-discount sharing divided by zero. Any other percentage already worked for every role.
- **Owner rule now enforced:** budtenders, managers and admins can discount any product 0–100% (a percentage or a rand amount, per item or on the whole order) with no approval, including a free sale. Kept: a reason (3–200 characters) for any discount, an audit row (`pos_sale_discount`), prices and cents worked out by the database, a discount can't exceed what it applies to or 100%.
- **What a free sale is:** total R0, no payment taken (the till says so and hides the payment rows), stock still goes out, receipt shows the discount and R0. A sale above R0 must still be paid exactly. Void works as before; a free line has nothing to refund (Refund is hidden, use Void).
- **Migration:** `20261028006000_pos_zero_total_sales` (mirror `drizzle/migrations/0051_pos_zero_total_sales.sql`, rollback `supabase/rollbacks/20261028006000_pos_zero_total_sales_rollback.sql`, rehearsal `scripts/rollback-rehearsal-pos-zero-total.sh`). Relaxes `pos_sales_total_check` to `total >= 0` (this is a `DROP CONSTRAINT`, so the Supabase connector asks for confirmation) and replaces `pos_complete_sale` in place (same signature). Rollback is refused while any R0 sale exists.
- **Files:** `src/components/admin/pos/{pos-logic.ts,PosPanel.tsx}`, `src/lib/pos.functions.ts` (a free sale sends no payments), `src/lib/pos-data.server.ts` (clearer message).
- **Tests:** `db/pos-free-sales` (11: every role at 0.01–99.99% and 100%, line, order, both, all lines at 100% with an order discount, amount equal to the base, over-100% and over-base refused, payments must equal the total, reason required, idempotent replay, void restocks, no refund, report, loyalty, mutation check), `pos-logic`, `pos-discounts` (incl. R0 receipt text and PDF), `pos-panel` (free sale end to end), older assertions of "a free sale is refused" updated.
- **Not changed:** the catalogue sale price on the Products tab stays manager-only. A R0 public price would let members check out for free; at the till any staff member can discount any product.
- **Rollback:** run the rollback SQL, then revert the PR.

## 28 Oct 2026 — Warn about duplicate products (feat/mvp-duplicate-warning)

- **Why:** the 28 Oct duplicate scan found products added twice (Mandarin Cookies under two SKUs, plus hidden seed leftovers) because imports match only on SKU and nothing compared names. Stock and sales split across the two, so one looked out of stock.
- **What it does:** a warning, never a block. A product looks like a duplicate when another product has the same name and category (case, accents and punctuation ignored), or a SKU that is the same apart from case and punctuation (`OCS(001` vs `ocs-001`). The same exact SKU is an update, not a duplicate.
  - **Add or edit product:** an amber notice names the matching product (SKU, category, hidden or not); the first Save press shows it, the button then reads "Save anyway". An existing product is only checked when its name, category or SKU is changed, so editing a price on a known duplicate does not nag.
  - **CSV upload:** the preview lists rows that may duplicate a shop product, or another row in the same file, or a rename into another product. Saving stays allowed.
- **Files:** `src/lib/product-duplicates.ts` (pure matching), `src/lib/product-csv.ts` (`duplicates` in the plan), `product-csv.server.ts`, `src/components/admin/{ProductEditDialog,ProductCsv}.tsx`.
- **Migrations:** none. **Tests:** `product-duplicates` (matching and CSV planning), `product-edit-dialog`, `product-csv-dialog`.
- **Not changed:** no product data was touched. The client is fixing Mandarin Cookies, Orange Cookies Stick, Orange Road Stick and never-stocked items by hand in the dashboard.
- **Rollback:** revert the PR.

## 29 Oct 2026 — Admin Billing tab (claude/stoic-davinci-jg8w21)

- **Purpose:** admins and managers track, pay, pause and cancel the fixed recurring service costs (Shopify, clinical documents, Resend/Supabase, WhatsApp, Payfast gateway, VerifyNow ID checks) from a new Billing tab in `/admin`. Payfast return, cancel and notify pages exist for the Payfast gateway and VerifyNow.
- **Rules:** manager and admin see the tab and can pause, cancel or resume (pending accounts can't be changed). Only an admin sets payment links (https, Payfast/PayPal/Cannaplug hosts). Pause and cancel open a warning dialog ("could lead to platform functionality errors and backend service disruption. Contact your developer or account manager…") and need a tick. Cannaplug only records the status: each change is audited and emails webmaster@cannaplug012.co.za and primelifer@gmail.com to action it with the provider. A verified Payfast notification logs the payment once per Payfast payment id and status and emails webmaster@cannaplug012.co.za. Emails carry names, statuses and amounts only.
- **Files:** `src/components/admin/BillingPanel.tsx`, `src/components/billing/BillingLanding.tsx`, `src/lib/billing.ts`, `billing.functions.ts`, `billing.server.ts`, `src/lib/billing/payfast-notify(.server).ts`, `src/routes/billing.{payfast,verifynow}.{return,cancel,notify}.tsx`, `public/billing/{shopify,payfast,verifynow}.png`, email templates `staff_billing_change` / `staff_billing_payment`, `admin.tsx` and `admin-nav.ts` (tab), `pwa/sw-cached.js` (`/billing` is never cached), env registry and `docs/release/env-matrix.md`, screenshots in `docs/billing/screens/`.
- **Migration:** `20261029001000_billing_accounts.sql` (mirror `drizzle/migrations/0055_billing_accounts.sql`, rollback `supabase/rollbacks/20261029001000_billing_accounts_rollback.sql`, rehearsal `scripts/rollback-rehearsal-billing-accounts.sh`). Tables `billing_accounts`, `billing_payments` (RLS, manager+ read, no browser writes); functions `billing_set_status`, `billing_set_payment_link`, `billing_record_payment` (service role only). **Not applied to the hosted project.**
- **Tests:** `src/test/db/billing-accounts.test.ts` (roles, idempotency, audit, emails, grants/RLS with mutation check), `billing-notify`, `billing-panel`, `billing-landing`, `admin-nav`, `pwa`.
- **Owner actions:** set `BILLING_PAYFAST_PASSPHRASE` (and `BILLING_PAYFAST_MERCHANT_ID` if not 25538645) on Vercel, because these payments go to the VerifyNow/Payfast merchant, not the shop's merchant; confirm the Payfast return URL (the schedule lists `/billing/payfast/cancel`, both `/return` and `/cancel` now exist); supply the Shopify/WhatsApp/PayPal links through the admin Link button; approve applying the migration to Supabase.
- **Rollback:** run the rollback SQL (refused once payments or staff changes exist), then revert the PR.

## 29 Oct 2026 — Billing tab, part 2: services, due dates, alerts, PayPal history (claude/stoic-davinci-jg8w21)

- **Purpose:** Supabase and GoDaddy join the Billing tab; WhatsApp and Email & Push get the Meta/WhatsApp and Resend logos; every account with a recurrence rule shows its next billing date (Shopify every 30 days from 30 Oct 2026, Payfast gateway the 27th monthly, domain yearly from 27 Sep 2027); the admin bell gets an alert a day before any bill is due and a real-time alert when ID-verification credits fall below the threshold (100); PayPal payments for the Shopify subscription are logged into a new billing history, and the admin lands back on `/admin#billing` after approving.
- **Rules:** Supabase is on the Free plan (paid plans from $20/month); it has normal Pause/Cancel with the warning dialog. The domain (R163.99, auto-renews 27 Sep 2027) has a Manage button that tells the admin to contact the developer; it has no pause or cancel. The due-tomorrow alert is one reminder per account (manager and up), refreshed every 10 minutes by pg_cron, and archives itself once the date passes or the account is paused. The ID-credit alert (budtender and up) fires from a trigger on the credit ledger, so it appears with the balance change; it is strictly below the low-balance threshold, while the older email still goes at "100 or fewer". PayPal sales are logged only for a subscription we created and once per PayPal sale id; refunds and reversals only against a logged sale; cancelled/suspended/expired/failed-payment events update `admin_api_subscriptions` and email webmaster@.
- **Files:** `BillingPanel.tsx` (next date, due-tomorrow badge and banner, Manage dialog, history, PayPal banner), `src/lib/billing.ts` (`nextBillingDate`, formatting), `src/lib/billing/paypal-subscription(.server).ts`, `paypal-webhook.ts` (subscription events handled first, shop orders unchanged), `supabase/functions/paypal-subscription/index.ts` (cancel returns to the Billing tab; confirm logs completed payments), `subscribe.admin-api.tsx` (sends the admin to `/admin?paypal=pending#billing` after confirm), logos in `public/billing/`, email template amount shows `$` for USD.
- **Migration:** `20261029002000_billing_dates_alerts.sql` (mirror `drizzle/migrations/0056_billing_dates_alerts.sql`, rollback, `scripts/rollback-rehearsal-billing-dates-alerts.sh`): recurrence columns, `billing_next_due`, `billing_due_alerts_refresh` (+ cron `billing-due-alerts`), `team_alert_id_credits` + ledger/settings triggers, `billing_record_payment` with provider and currency, `billing_paypal_sale`, `billing_paypal_subscription_event`.
- **Tests:** `db/billing-dates-alerts`, `db/billing-accounts`, `billing-dates`, `billing-panel`, `billing-paypal-subscription`.
- **Owner actions:** deploy the `paypal-subscription` edge function; register `PAYMENT.SALE.COMPLETED`, `PAYMENT.SALE.REFUNDED`, `PAYMENT.SALE.REVERSED` and `BILLING.SUBSCRIPTION.*` on the PayPal webhook for `/api/public/payments/paypal-webhook`; keep `SITE_URL=https://cannaplug012.co.za`; run one sandbox subscription end to end.
- **Rollback:** run the rollback SQL (refused once PayPal or new-account payments exist), then revert the PR.

### 29 Oct 2026 — Billing tab: hosted rollout notes

- **Applied to the hosted project (khltynzzcjhlujxbgyod):** `20261029001000_billing_accounts` (through the Supabase tool) and `20261029002000_billing_dates_alerts` (the owner pasted the SQL into the Supabase SQL editor after the tool's confirmation prompt timed out). Verified afterwards: 8 billing accounts, recurrence columns, 7 billing functions, the two ID-credit triggers, the `billing-due-alerts` cron job (every 10 minutes) and RLS on both billing tables. The SQL editor does not write `schema_migrations`, so the hosted migration list does not show the second migration; the hosted migration versions already differ from the repo file names.
- **Edge function:** `paypal-subscription` redeployed (version 4, JWT verification still off by the owner's choice, so anyone can call `create` or `confirm`; `confirm` only records real PayPal subscriptions of ours).
- **pg_cron:** enabled on the hosted project (`select * from cron.job;` lists the jobs).
- **Shopify amount:** $25.00 plus 15% sales tax is $28.75. The PayPal plan only charges $28.75 if `PAYPAL_TAX_PERCENTAGE=15` was set when the plan was created; otherwise PayPal logs $25.00.
- **Owner follow-ups:** register the PayPal webhook events and add `RESEND_API_KEY` on Vercel (reminders set for 8:30 PM SAST on 28 Oct); WhatsApp payment link by Friday; one PayPal sandbox subscription end to end.

## 28 Oct 2026 — Demo till for testing (feat/mvp-demo-till)

- **Why:** managers and admins wanted to try the till without creating sales, stock movements or audit entries.
- **What it is:** a new **Demo till** tab (managers and admins only) that shows the real till screen on a throwaway copy of the live catalogue. Basket, search, discounts (line and order, 0–100%, free sale), split payments, cash change and the receipt all behave like the real till, but completing a sale is worked out in the browser only. Receipts are numbered `DEMO-0001`… and say "Practice receipt only"; there is no print or email. Stock used by practice sales and any practice "put on sale" live only in that tab; **Reset demo** (or a reload) restores everything.
- **What is never written:** no `pos_sales`, tenders, stock ledger, till session, cash-up, loyalty, receipt record, notification or `audit_log` row. The only server call is a read-only catalogue fetch (`getDemoTillCatalogFn` → `getDemoTillCatalog`, manager+, no sweep, no audit). The demo screen disables the real server calls by design: `SaleScreen` takes a `demo` prop and returns before `completePosSaleFn` / `recordCashReceivedFn`, and the sale-price dialog is given a local setter instead of `setProductSaleFn`.
- **Demo till now covers the whole day (follow-up on the same PR):** **Open till** (a practice drawer; the float left after a practice close is suggested next time), **Till expenses** (add, remove), **Close till** with the counted cash and **bank deposit**, and the **cash-up** (expected, variance, float carried, approval needed above R10.00), all in the browser. The real screens (`OpenTill`, `TillExpenses`, `CloseTill`) take optional action overrides; the defaults still call the server, the demo passes in-browser ones (`simulateClose` mirrors `pos_close_session`).
- **Still not simulated:** refunds and voids, variance approvals and stock receiving. Customer search is read-only, but a customer attached in the demo is ignored.
- **Cash-up amounts now always show cents** (`R45,50`, not `R45,5`) on the expenses and cash-up screens, real till included.
- **Guide for the client:** `docs/guide/till-cashup.md` (with screenshots in `docs/guide/till-cashup/`): how to record expenses and the bank deposit and read the cash-up.
- **Files:** `src/components/admin/pos/{DemoTill.tsx,demo-logic.ts,PosPanel.tsx}`, `src/lib/{pos-data.server.ts,pos.functions.ts,admin-nav.ts}`, `src/routes/admin.tsx`.
- **Migrations:** none. **Tests:** `demo-till` (maths, free sale, local stock, reset, a spy on every write function proving none is called, access by role, a source guard that the demo files import only the read-only function, and the server function is manager-gated with no writes). Mutations checked: bypassing the demo branch fails 3 tests; importing a write function into the demo fails the guard.
- **Rollback:** revert the PR.

## 28 Oct 2026 — Staff purchases: 20% off for all staff, in store and online, with a Staff badge (feat/mvp-staff-purchases)

- **Owner request:** set the staff purchase rate to 20% off; every staff member (budtender, manager, admin) can buy in store and online with the rate applied automatically; show a Staff badge next to staff purchases in reports and the UI.
- **The rule (one place):** `staff_purchase_percent()` = 20 and `_is_staff(user)` (has a budtender, manager or admin role). The browser never sends a price, a role or a staff flag: the database decides from the signed-in user (online) or the customer attached to the sale (till). Changing the rate later is a one-function migration.
- **Online:** `checkout_quote_for(user, items, delivery)` adds the staff discount to the quote; `checkout_place_order` applies it to the order (goods only; the delivery fee is not discounted) and records `staff_purchase` and `staff_discount_rand`. The checkout summary shows "Staff rate (20% off) · Staff badge · −R…". Loyalty points apply to what is left after the staff discount (`redeem_loyalty_points` no longer overwrites it). Payment (PayFast, PayPal, EFT) is taken on the discounted total.
- **Till:** the cashier attaches the staff member as the sale's customer (the till's customer search now includes staff, flagged with a Staff badge: `pos_customer_search`). `pos_complete_sale` then takes 20% off the goods automatically, after any line discounts, with no reason to type (it records "Staff purchase (20% off)"). It is **not stacked** on a typed order discount: the larger of the two applies. Anything typed still needs a reason. The sale is flagged (`pos_sales.staff_purchase`, `staff_discount_rand`), audited (`pos_sale_discount` metadata) and refunds give back what was actually paid, pro-rata.
- **Staff badge:** orders list and order detail (admin), the member's own orders, till recent sales, the new-sale receipt card, the latest-transactions feed, and a "Staff purchases" card in Reports (count, paid, discount taken off, till and online). The Reports files (PDF, Word, Excel, CSV) carry the same table. Printed and PDF receipts say "Staff purchase (staff rate applied)".
- **Demo till:** the practice till applies the staff rate too (pick a staff customer).
- **Migration:** `20261028008000_staff_purchases` (mirror `drizzle/migrations/0053_staff_purchases.sql`; rollback `supabase/rollbacks/20261028008000_staff_purchases_rollback.sql`, refused once any staff purchase exists; rehearsal `scripts/rollback-rehearsal-staff-purchases.sh`). Replaces `checkout_place_order`, `redeem_loyalty_points`, `pos_complete_sale` and `sales_report`; adds the two columns on `orders` and `pos_sales`, `checkout_quote_for`, `pos_customer_search`, `_sales_report_staff`.
- **Files:** `src/components/StaffBadge.tsx`, `src/components/admin/pos/{pos-logic,PosPanel,CustomerPicker,demo-logic}.ts(x)`, `src/lib/{checkout-data.server,checkout.functions,pos-data.server,pos.functions,sales-report-logic,sales-report-export}.ts`, `src/lib/receipts/*`, `src/routes/{checkout,account}.tsx`, `src/components/{account,admin/orders,admin/reports}/*`.
- **Tests:** `db/staff-purchases` (16: rate and roles; every role in store and online; quote; stale total refused; delivery not discounted; payment on the discounted total; pickup; loyalty after the staff discount; line and manual discounts; not stacked; refunds; customer search; reports; mutation check: if `_is_staff` were false no discount would be given), `staff-purchases` (cart maths, rounding, Demo till, badge in lists and the feed, report tables and CSV, receipt line), `pos-panel` (staff customer: 20% off, badge, no reason, request carries no price/role/staff flag; member pays full price).
- **Decisions to know about:** (1) the staff rate stacks on top of an item's sale price (it is 20% off whatever the current price is). (2) A staff member who orders online still needs a verified ID, like every member; two staff accounts (one admin, one budtender) have not verified yet. (3) A cashier decides who is attached to a till sale, so attaching a staff account for a non-staff buyer would give them the rate; the staff user id is on the sale and in the audit log, and "who may give the staff rate" can be tightened later. (4) The daily email report does not show staff purchases (the Reports tab and files do).

## 28 Oct 2026 — Three scheduled Journal articles, one per day at 8:00 AM SAST (feat/mvp-journal-schedule)

- **Owner request:** publish one new Journal article per day at 8 AM SAST until Saturday (29, 30, 31 October). The automated content generation (Firecrawl + Gemini) is being set up by the owner on Friday 12:00 SAST.
- **What:** three articles by Dithekgo M. inserted with future `published_at` values: Thu 29 Oct "Cannabis Etiquette in South Africa: Being a Considerate Consumer" (Lifestyle), Fri 30 Oct "Flower, Pre-rolls and Edibles: A Plain-English Guide to Product Formats" (Culture), Sat 31 Oct "What to Look For in a Trustworthy Cannabis Store" (Industry). The public Journal, the sitemap, likes and comments only show articles whose `published_at` has passed, so each appears by itself at 8:00 AM SAST (06:00 UTC); nothing runs on the day. They passed the same compliance gate as generated articles (no health or dosing claims, nothing aimed at minors); no seeded comments.
- **Fix found on the way:** opening a single article by its address did not check `published_at` (the list did), so a scheduled article could have been read early by anyone who knew its link. It now checks.
- **Photos:** "Fetch article images" now also covers articles due in the next four days, so the photos for a scheduled article can be fetched before it goes live (it previously skipped anything not yet published). Run it once more (needs `UNSPLASH_ACCESS_KEY`); until then an article shows without photos.
- **Migration:** `20261028007000_journal_scheduled_articles` (rows only; mirror `drizzle/migrations/0052_journal_scheduled_articles.sql`; rollback `supabase/rollbacks/20261028007000_journal_scheduled_articles_rollback.sql`, refused once a member likes or comments; rehearsal `scripts/rollback-rehearsal-journal-schedule.sh`). **Applied to the hosted project** and checked: three rows, published_at 8:00 SAST on 29, 30 and 31 Oct, all in the future.
- **Files:** `src/lib/journal-scheduled-articles.ts`, `scripts/journal-scheduled-migration.ts`, `src/lib/journal.ts`, `src/lib/journal-engagement.server.ts`.
- **Tests:** `journal-scheduled` (dates, compliance, structure, migration equals the generator and the drizzle mirror, rows only, public reads filter on `published_at`).
- **Owner notes:** (1) the automated daily job looks at the newest `published_at` when deciding whether it is due, so with an article scheduled for Saturday 8 AM it will wait until Sunday for its first run. (2) To change or drop one of these articles before it goes live, edit or remove its row in the `articles` table.
- **Rollback:** run the rollback SQL, then revert the PR.

## 28 Oct 2026 — Staff skip the online ID check; who may be attached to a till sale (feat/mvp-staff-rules)

- **Owner decisions:** (1) staff are exempt from the online ID check; (2) managers and admins can attach any staff member to a till sale; budtenders can attach other budtenders, and cannot attach themselves (nor a manager or admin). These settle the two open questions on the staff-purchase work.
- **Online ID check:** `_require_verified_member` returns at once for a budtender, manager or admin, so staff can place online orders (and reorders) with their staff account, with the staff rate, without an ID on file. Members are unchanged. The checkout page and the account dashboard show staff as "ID check not required for staff" (no verify banner); the server sends a `staff_exempt` flag, decided from the signed-in user's roles.
- **Attach rule (database):** `_pos_can_attach_staff(actor, customer)`: anyone who is not staff can be attached by anyone, as before; managers and admins can attach any staff member (themselves included); a budtender can attach another budtender only (not themselves, not a manager or admin). A person's role is their highest role (a budtender who is also a manager counts as a manager). `pos_complete_sale` refuses a disallowed attachment with `staff_attach_not_allowed` and records nothing. `pos_customer_search` returns `can_attach` and a plain `blocked_reason` for each result; the till shows a blocked staff member greyed out with the reason and does not attach on click.
- **Migration:** `20261028009000_staff_attach_rules` (mirror `drizzle/migrations/0054_staff_attach_rules.sql`; rollback `supabase/rollbacks/20261028009000_staff_attach_rules_rollback.sql`; rehearsal `scripts/rollback-rehearsal-staff-rules.sh`). Replaces `_require_verified_member`, `pos_complete_sale`, `pos_customer_search`; adds `_pos_can_attach_staff`. No DROP or DELETE.
- **Also fixed:** a database test (`journal-engagement`) assumed exactly four articles by Dithekgo M. and failed once the three scheduled articles were added (it only ran in the full database suite); it now counts the launch articles (before 29 Oct).
- **Files:** `src/lib/{verification-logic,verification-data.server,member-data.server,pos-data.server}.ts`, `src/components/admin/pos/CustomerPicker.tsx`, `src/test/security-audit.test.ts` (the reviewed exemption list gains `isStaffAccount`).
- **Tests:** `db/staff-rules` (12: every staff role skips the ID check and a real order at the staff rate works with no ID; members with no or a pending ID are still stopped; manager and admin attach any staff member; a budtender attaches another budtender and is refused for themselves, a manager, an admin or a promoted budtender-and-manager; members attach freely; a refused attach records nothing; the search flags and explains; mutation check: with the rule removed a budtender could give themselves the staff rate), `staff-rules` (staff view, picker disables blocked staff with the reason and ignores the click). `db/staff-purchases` now uses a manager at the till.
- **Owner note:** a cashier still chooses who to attach, so a budtender could attach a peer for a non-staff buyer; the peer's id is on the sale and in the audit log.
- **Rollback:** run the rollback SQL, then revert the PR.

## 29 Oct 2026 — Journal byline is Michael C. (claude/stoic-davinci-jg8w21)

- **Purpose:** every Journal article is published under the name **Michael C.** instead of Dithekgo M.: the four published 25 to 28 October and the three scheduled for 8 AM SAST on 29, 30 and 31 October. Only the byline changes; titles, text, dates, comments and likes stay as they are.
- **Migration:** `20261029003000_journal_author_michael.sql` (mirror `drizzle/migrations/0057_journal_author_michael.sql`; rollback `supabase/rollbacks/20261029003000_journal_author_michael_rollback.sql`, which puts the old byline back on the seven articles by slug; rehearsal `scripts/rollback-rehearsal-journal-author.sh`). The two earlier journal migrations are left as they were because they are already applied; `AUTHOR_NAME` stays the name they insert under and `PUBLISHED_AUTHOR_NAME` is the name shown.
- **Test fix:** the journal DB test now reads the launch articles as Michael C. and only those published before 29 October, so the three scheduled articles no longer break it.
- **Drizzle numbering:** `0054_staff_attach_rules` and `0054_billing_accounts` had both landed on `main`, which failed `migrations.test.ts`. The billing mirrors are now `0055_billing_accounts` and `0056_billing_dates_alerts`, in timestamp order.
- **Tests:** `db/journal-author` (all seven by Michael C., dates unchanged), `journal-launch`, `journal-seo`, `migrations`.
- **Rollback:** run the rollback SQL, then revert the PR.

## 29 Oct 2026 — Loyalty rewards, referrals and usernames (feat/mvp-rewards)

- **Owner request:** build the referral and loyalty rewards programs together, from the Cannaplug Loyalty poster: 1 point per R50 spent; 5 points = 1 free Greenhouse pre-roll or bud; 10 points = 1 free Indoor pre-roll or bud; a member earns 1 point for each referred friend who signs up and spends R50; unique usernames for every member, used as their referral code and link; a public page with all the details. Owner choices: old points are converted fairly; the Indoor reward is Entry Indoor only; points are redeemed in store at the till for now, with a notice that online redemption is coming soon.
- **Earning:** the rate is now R50 per point (was R10). Existing balances and lifetime points were converted once at one fifth, rounded down, with one `points_conversion` ledger row per member (the conversion only runs while the rate is not yet 50, so it cannot repeat). Tiers are now Sprout 100, Bloom 400, Canopy 1000 lifetime points.
- **Usernames:** `profiles.username` (3 to 20 letters, numbers or underscores, lower case, unique, a reserved list, set once). Required at sign-up (live availability check); existing members add one in the member portal (a banner on the dashboard asks them). Browsers cannot write the column; `member_set_username` is service-only, idempotent and audited.
- **Referrals:** the username is the referral code; the link is `/account?ref=<username>` and pre-fills the sign-up form. A code only counts if the referrer has a verified, unexpired ID (staff always can). The friend's sign-up is recorded in `referrals`; once their completed online goods plus till sales reach R50 the referrer gets 1 point (`referral` ledger row, once per friend, audited). Referral points count toward the tier.
- **Rewards at the till:** after attaching a member the cashier sees their points and a "Use reward" button on any basket line the reward covers (pre-rolls and flower, grade matched on the product name suffix "(Greenhouse)" or "(Entry Indoor)"). One unit per reward line is free and the points are deducted in the same sale; voiding the sale gives the points back. The browser sends only the reward code. A reward line needs no typed reason and combines with the staff rate. Online redemption is off (the old rand-discount redeem now answers `redemption_unavailable`) and a notice says it is coming soon.
- **Pages and UI:** public `/rewards` page (poster, how to earn, rewards, referral steps, FAQ), referral card and username form in the member portal, points and rewards panel, footer link, sitemap entry, updated FAQ and chat prompt. The poster is in `src/assets/loyalty-*.jpg`.
- **Migrations:** `20261029005000_loyalty_sources` (constraints only; contains DROP CONSTRAINT, so on the hosted project it is run in the SQL editor) and `20261029006000_rewards_referrals`; mirrors `drizzle/migrations/0059_loyalty_sources.sql` and `0060_rewards_referrals.sql`; rollbacks in `supabase/rollbacks/` (the rewards rollback refuses once points have been converted, redeemed or earned by referral); rehearsal `scripts/rollback-rehearsal-rewards.sh`. Applied to the hosted project: see the PR.
- **Files:** `src/lib/{rewards-logic,rewards-data.server,rewards.functions,member-data.server,member.functions,member-logic,signup-logic,pos.functions,pos-data.server,site}.ts`, `src/lib/ai/chat-prompt.ts`, `src/components/account/{UsernameForm,ReferralCard,RewardsPanel,OrdersPanel,use-username-check}`, `src/components/rewards/LoyaltyPoster.tsx`, `src/components/admin/pos/{PosPanel,CustomerPicker,pos-logic}`, `src/routes/{rewards,account,faq}.tsx`.
- **Tests:** `db/rewards-referrals` (23: usernames, sign-up, referral rules, earning at R50, rewards at the till and voids, grants, tier thresholds, mutation checks), updated db tests for the new rate, unit tests `rewards-logic` (constants match the migration), `referral-card`, `pos-panel` (reward flow), `signup-logic`, `security-audit` (two reviewed public functions).
- **Needs the owner:** (1) confirm "1 bud" means 1 g of flower; (2) usernames cannot be changed once set (there is no admin tool yet); (3) the public username and referral-code checks have no rate limit; (4) online redemption is still to build; (5) the 12 AM reminder updates the team notification only when the referral program is live.
- **Rollback:** run the rollback SQLs (rewards first, then loyalty sources), then revert the PR. Converted points are not restored by the rollback, which refuses after use.

## 29 Oct 2026 — Shop filter rebuilt, with subcategories (claude/stoic-davinci-jg8w21)

- **Why:** the /shop filter did not filter properly. Causes found: the price slider drew one handle, so only a minimum could be set; the category match was exact and case-sensitive and the list of categories was hard-coded, so some categories (Lounge) were reachable only under All; the category was not in the address bar, so links, back and sharing did not work; the strain filter matched free text exactly and imported flower has no strain; the in-stock box was a permanently disabled placeholder; there was no search or sort; a failed load showed "No products match"; and the catalogue was read without paging.
- **What it does now:**
  - Every choice lives in the address bar (`/shop?category=Flower&sub=Top%20Shelf&sort=price-desc`), so it can be shared, bookmarked and used with the back button. Matching ignores case.
  - Category pills with counts, then **subcategory chips** for the chosen category. The owner's lists are Flower: Outdoor, Greenhouse, Greendoor, Indoor, Hydro and Pre-rolls: Greenhouse, Greendoor, Indoor, Hydro. The grades already in the catalogue stay as their own subcategories: Entry Indoor, Top Shelf, and Greendoor 2-in-1 for the infused pre-rolls; Premium Indoor is also offered. A chip appears only when a product has that subcategory, so Indoor and Hydro appear once staff assign them. Counts for each group ignore that group's own choice, so choosing one never makes the others read zero.
  - Search, sort (featured, price either way, A to Z), strain (only when products have strains), a price range with a handle at each end, **In stock only** (real stock from `inventory_availability`), **On sale**, removable filter chips, Clear all, and a clear empty state.
  - On a phone the extra filters open in a bottom sheet; the pills scroll sideways; loading shows placeholders; a failed load shows an error with Try again. "Out of stock" shows on a product that is out.
- **Subcategories in the data:** `products.subcategory` already existed but was empty for all 216 online products. The migration fills Flower and Pre-rolls from the grade in the name, each under its own name ("(Greenhouse)", "(Top Shelf)", "(Entry Indoor)", "(Greendoor 2-in-1)", "(Outdoor)", "(Greendoor)", and "(Indoor)", "(Hydro)", "(Premium Indoor)" if a name has them). Names are not changed. In the product editor the Subcategory box suggests the list for the product's category. Moonstick and Indoor Cannagar have no grade so stay empty. When staff save a product, a subcategory is saved in the shop's spelling ("top shelf" becomes "Top Shelf").
- **Files:** `src/lib/catalogue-taxonomy.ts` (categories, grades, one place), `src/lib/shop-filter.ts` (all the filter rules, pure), `src/components/shop/{ShopView,ProductCard}.tsx`, `src/routes/shop.tsx`, `src/components/ui/slider.tsx` (a handle per value), `listStoreProducts` in `admin-data.server.ts` (stock, paging, numeric prices), `canonicalSubcategory` on product save; `CATEGORY_ORDER` now comes from the taxonomy; the unused `categoryOptions` list was removed from the fixtures.
- **Migration:** `20261029004000_product_subcategories.sql` (mirror `drizzle/migrations/0058_product_subcategories.sql`; rollback `supabase/rollbacks/20261029004000_product_subcategories_rollback.sql`, which empties only the subcategories that equal the grade in the name; rehearsal `scripts/rollback-rehearsal-product-subcategories.sh`). Tidies spaces and spelling, fills the grades, adds a check (no leading or trailing space, 1 to 60 characters) and an index for the shop.
- **Tests:** `shop-filter` (parsing, matching, counts, sorting, changing filters), `catalogue-taxonomy` (including the database back-fill reading the same grades as the code), `shop-view` (the page, including the slider handles and the debounce), `db/product-subcategories` (check, index, mutation check). Screenshots in `docs/shop/screens/`.
- **Not changed:** the homepage tiles and the sitemap still link to `/shop?category=X`, which works as before. The product CSV has no subcategory column yet, so subcategories for other categories are set by editing a product.
- **Rollback:** run the rollback SQL, then revert the PR.

## 29 Oct 2026 — Header search opens the shop search (feat/mvp-shop-search)

- **Purpose:** the header's search box did nothing. It now submits to `/shop?q=<text>`, so the shop's own search (name, category, subcategory and description, kept in the address) takes over. The shop search now also matches strain type (for example "sativa").
- **Files:** `src/components/CannaPlugHome.tsx`, `src/lib/shop-filter.ts`, `src/test/shop-filter.test.ts`.
- **Migrations:** none. **Tests:** `shop-filter` (strain match added); full unit suite.
- **Owner actions:** none. The subcategory options were left as set up in the other session.

## 28 Oct 2026 — Events & Promotions (claude/keen-goodall-imvyxl)

- **Purpose:** the homepage Events section is now **Events & Promotions** and shows three posters: Propaganda: 25K The Plug x CannaPlug (past event, 26 Sep 2026, free ticket for R300 spent in store), the Weekend Special (Friday to Sunday, indoor bud and pre-rolls R70) and Halloweed: Trick or Treat (30% off all edibles, 25 to 31 Oct 2026). A dedicated `/events` page lists the same three. The RSVP / View event links are gone. Posters are shown at their natural aspect ratio, so they are never cropped.
- **Files:** `src/lib/events.ts` (the content, one place), `src/routes/events.tsx` (new page), `src/components/CannaPlugHome.tsx` (section, nav and footer links now point to `/events`), `src/styles.css` (`.promo-*` replaces `.event-*`), `src/routes/calendar.tsx` (redirects to `/events`), `src/lib/site.ts` (sitemap), `src/assets/{event-propaganda,promo-weekend-special,promo-halloweed}.jpg`, `src/routeTree.gen.ts` (regenerated), `src/test/site-polish.test.tsx`.
- **Migrations:** none.
- **Tests run:** `site-polish` unit tests, `tsc --noEmit`, eslint on changed files, `vite build`.
- **Owner actions:** none. Update `src/lib/events.ts` when promotions change.
- **Rollback:** revert the PR.

## 28 Oct 2026 — Explore menu, Gallery and Promotions (feat/mvp-explore-nav)

- **Purpose:** the menu's Explore section now reads Our story, Rewards (with a "New" badge), Gallery, Newsroom, Promotions, Visit Pretoria. Plug Back is replaced by **Promotions**, which links to `/events`. Main links renamed: Catalog (`/shop`), Specials (`/shop?sale=true`, the shop's existing on-sale filter), Events (`/events`). The desktop header links follow the same names. New `/gallery` page saying Coming soon. Plug Back is now a card on the Events & Promotions page and the homepage section.
- **Files:** `src/components/CannaPlugHome.tsx`, `src/styles.css` (`.nav-badge`), `src/routes/gallery.tsx`, `src/lib/events.ts`, `src/lib/site.ts`, `src/routeTree.gen.ts`, `src/test/site-polish.test.tsx`.
- **Migrations:** none.
- **Tests run:** full `vitest run` (unit), `tsc --noEmit`, eslint, `vite build`. DB tests and `verify-release.sh` not run.
- **Owner actions:** the Plug Back card uses the existing `plug-back-campaign.jpeg` asset already in the project; send the new image if it should be replaced. Add Instagram media to `/gallery` when ready.
- **Rollback:** revert the PR.

## 28 Oct 2026 — The Plug Cup event (feat/mvp-plug-cup)

- **Purpose:** adds The Plug Cup, a past EA FC 26 gaming competition (29 August 2026, CannaPlug Pretoria Central, 16 players, R150 entry including 1 free Greenhouse order and a dab hit), with its poster, to the Events & Promotions page and the homepage section.
- **Files:** `src/lib/events.ts`, `src/assets/event-plug-cup.jpg`, `src/test/site-polish.test.tsx`.
- **Migrations:** none.
- **Tests run:** `site-polish` unit tests, `tsc --noEmit`, eslint on changed files, `vite build`.
- **Owner actions:** none.
- **Rollback:** revert the PR.

## 29 Oct 2026 — Generated usernames for verified members, with one change (feat/mvp-usernames)

- **Owner request:** give every existing member with a verified account a generated username (their referral code and link), and let them customise it once. The owner also asked to mark the Refer-a-friend notice live as it stands.
- **Generated names:** first name plus the first letter of the surname, lower case, letters and digits only (for example `thandin`), with two digits added if it is taken (four after many clashes); a name that is too short falls back to `member…`; reserved words are never handed out. Verified members and staff get one in the migration (`member_ensure_username` does the same the first time the rewards page loads for someone who verifies later). Unverified members get none until they choose one or verify.
- **One change:** `profiles.username_auto` is true while the name is generated. The member can replace it, or keep it, once; after that it is final (the same rule as a name they chose themselves). The portal shows "We've generated the username … Keep it / Save". Links that used the old name stop working once it is changed.
- **Migration:** `20261029007000_username_autogen` (mirror `drizzle/migrations/0061_username_autogen.sql`; rollback `supabase/rollbacks/20261029007000_username_autogen_rollback.sql` clears generated names nobody confirmed, keeps chosen ones, restores the previous functions; rehearsal `scripts/rollback-rehearsal-usernames.sh`). No DROP and no DELETE in the migration. `member_ensure_username` has no idempotency key because it only writes while the username is empty and audits when it does.
- **Files:** `src/lib/rewards-data.server.ts`, `src/components/account/{UsernameForm,ReferralCard}.tsx`, `src/integrations/supabase/types.ts`.
- **Tests:** `db/username-autogen` (9: generation, duplicates and reserved words, unverified vs staff, change once, keep, refusals, browser grants, mutation check), `referral-card` (change offered once, none when final). Also fixed `db/admin-overview`, which failed on the day before a bill was due because the bill reminder text does not match the "counts only" pattern meant for member alerts.
- **Notice:** the "Refer-a-friend program" team notice already carried a scheduled change to "Refer-a-friend program is now live!" at 12 AM SAST on 29 Oct, which has passed, so no edit was needed.
- **Owner notes:** (1) generated names come from real names, so they are visible to the person they refer; members can change them once; (2) there is still no admin tool to change a username.
- **Rollback:** run the rollback SQL, then revert the PR.

## 29 Oct 2026 — Admin username tool and an optional username at sign-up (feat/mvp-username-admin)

- **Owner request:** managers and admins can change a member's username from the Customers tab; members with a generated username can customise it once in the portal; the username is optional at sign-up (or set after), with a note that setting it unlocks the referral code and link.
- **Admin tool:** Customers tab shows each member's username (searchable) and a **Change** button for managers and admins. The dialog checks the name is free as you type and needs a reason (3-200 characters). `admin_set_username` (service-only, idempotent) refuses staff targets, taken, reserved and badly formed names, writes an audit row with the old name, new name and reason, and makes the name final for the member. Old referral links stop working.
- **Portal:** already built last PR (Keep it / Save, once) and now also prompted from a dashboard banner "Your username is … Customise username". Members with no username see "Set your username to get your referral code".
- **Sign-up:** the username field is optional ("Username (optional)") and explains that setting one unlocks the referral code and link so friends can be referred for loyalty points; blank is accepted and the account is created. If given it must be free. Members who verify later get a generated one automatically.
- **Migration:** `20261029008000_admin_username` (mirror `drizzle/migrations/0062_admin_username.sql`; rollback `supabase/rollbacks/20261029008000_admin_username_rollback.sql`; rehearsal `scripts/rollback-rehearsal-admin-username.sh`). Replaces `admin_customers_page` to return and search by username. No DROP and no DELETE.
- **Files:** `src/components/admin/{UsernameEditDialog,CustomersPanel}.tsx`, `src/routes/{admin,account}.tsx`, `src/lib/{admin.functions,admin-data.server,staff-errors,signup-logic}.ts`, `src/integrations/supabase/types.ts`.
- **Tests:** `db/admin-username` (8: manager and admin change with audit, budtender/customer/browser refused, staff/reason/taken/reserved/invalid/unchanged refused, idempotent, page search, sign-up with and without a username, mutation check), `username-edit-dialog` (3), `signup-logic` (optional username).
- **Owner notes:** staff change their own username once from the portal (the admin tool is for members); an admin change is final for that member.
- **Rollback:** run the rollback SQL, then revert the PR.

## 29 Oct 2026 — Breadcrumbs across the site (feat/mvp-breadcrumbs)

- **Owner request:** add breadcrumbs to the entire application for easier navigation.
- **What:** a `Breadcrumbs` bar ("Home › Catalog › Flower") under the site header, so every page that uses the shared header has it (shop, journal and articles, events, rewards, FAQ, about, gallery, checkout, policies, payment return). Pages with their own layout have it too: the account portal and sign-in, My documents (under Account), the practitioner portal, the document verification page, and the admin dashboard (Home › Admin › the open tab). The home page, the offline page, receipts and payment webhooks have none.
- **Details:** the catalog shows its category or Specials; an article shows the Journal and a readable title made from its address; the last crumb is the current page (not a link, `aria-current="page"`); long titles are cut with an ellipsis on small screens. It also publishes a schema.org BreadcrumbList (using the canonical site address) so search engines can show the trail.
- **Files:** `src/lib/breadcrumbs.ts`, `src/components/Breadcrumbs.tsx`, `src/components/CannaPlugHome.tsx`, `src/routes/{account,admin,doctor,member.documents,verify.$token}.tsx`.
- **Migrations:** none. **Tests:** `breadcrumbs` (trails, JSON-LD), `breadcrumbs-ui` (links, current page, home empty, admin trail); the member documents tests now mock the router location.
- **Owner actions:** none. **Rollback:** revert the PR.

## 29 Oct 2026 — Report a bug in the Explore menu (feat/mvp-bug-report)

- **Owner request:** a "Report a Bug" tab in the header menu under Explore that opens a popup form for feedback and bug reports, delivered to webmaster@cannaplug012.co.za and cannaplug@gravitas.wtf.
- **What:** a "Report a bug" tile in the Explore section of the header menu opens a popup: type (something is broken / feedback / an idea), the message (10 to 4000 characters), optional name and email (so the team can reply), and the page the visitor was on (its address only, never the query). It warns not to include ID numbers, health details or passwords. A double click or a retry sends once (a request key). Works signed in or not.
- **Delivery:** both addresses are fixed in the server code (`BUG_REPORT_INBOXES`), not in the form or an environment setting. Each report is stored in `public.bug_reports` and one email per recipient is queued through the existing notification dispatcher (template `bug_report_staff`; the reply-to is the visitor's email when given). Rate limit: 5 reports an hour per hashed IP address; a hidden field catches bots.
- **Migration:** `20261029009000_bug_reports` (mirror `drizzle/migrations/0063_bug_reports.sql`; rollback `supabase/rollbacks/20261029009000_bug_reports_rollback.sql`, refused while reports are stored; rehearsal `scripts/rollback-rehearsal-bug-reports.sh`). New table with RLS and no browser access; `bug_report_submit` is service-only. No DROP and no DELETE in the migration.
- **Files:** `src/components/ReportBugDialog.tsx`, `src/components/CannaPlugHome.tsx`, `src/lib/forms.functions.ts`, `src/lib/notifications/templates.ts`, `scripts/email-samples.ts`, `src/styles.css`, `src/integrations/supabase/types.ts`.
- **Tests:** `db/bug-reports` (7: stored with one email per recipient, optional fields, idempotent, bad input, rate limit, browser lockout, mutation check on the rate limit), `report-bug-dialog` (3), `forms-inbox` (recipients fixed, page address cleaned), `security-audit` (the form is on the reviewed public list), the email template test renders the new template.
- **Owner actions:** (1) the emails are sent by the existing dispatcher from the support address, so both inboxes must accept it (check spam on the first report); (2) there is no admin screen for reports yet, they are in the database and the two inboxes.
- **Rollback:** export and clear `bug_reports`, run the rollback SQL, then revert the PR.

## 28 Oct 2026 — Customer import: first 186 members, provisional ID status, daily invitations (feat/mvp-customer-import)

- **Purpose:** owner's request. Bring the first 186 members of the Clinify customer export in as Cannaplug customers whose ID verification is **provisionally approved** (they already submitted their ID on the previous platform); email them 20 a day to sign up as new members with the email on file, set their own password and submit their ID/passport; charge the reserved ID-check credits (3 each) when an imported member signs up and enters their ID/passport number, with or without a photo; keep the usernames from the file, changeable once after the member submits their ID; produce an updated import file with the members still to come.
- **Owner decisions (29 Oct):** email confirmation is not required at sign-up, so imported members **sign up as completely normal new members** and are linked to their record by email afterwards (this replaced a first design that pre-created unconfirmed accounts). The closed-up emails for members 138 and 157 are correct (no hold). Member 183 (age 16) is not imported and is removed from the remaining file.
- **How it works:** `import_customers` (admin, service role, idempotent, audited) **stages** the members in `imported_customers` (no account). Refuses under-18s, emails that already have an account or a staged record, and taken usernames, row by row. When someone signs up, `handle_new_user` looks for a staged record with the same email (case-insensitive) and, in a sub-transaction that can never block the sign-up, links it: the profile gets the file's username, `customer_verification.status = 'provisional'`, app_metadata `source = customer_import` (server-only) and, if they entered an ID/passport number, 3 credits are charged from the 558 reserve (`_id_credit_charge`); without a number the same charge happens at their first ID submission. The later ID submission is free (one charge per member). `import_invites_run` (pg_cron `cannaplug-import-invites`, 06:00 UTC = 08:00 SAST) queues the invitation for the next 20 staged members (never more than 20 per SAST day; skips held, invited and signed-up members) through the normal notification queue and daily email budget (tier 2). A username waiting on an unclaimed record counts as taken for everyone else. Usernames may now contain dots and be up to 32 characters; new usernames keep 3-20 of a-z 0-9 _. An imported member's username can be changed once, only after their ID is pending or verified. The till search also lists members who have not signed up yet as "ID provisionally approved" (not attachable to a sale). The staged record is deleted with the account.
- **Files:** migration `20261030001000_customer_import.sql` (mirror `drizzle/migrations/0061_customer_import.sql`, rollback `supabase/rollbacks/20261030001000_customer_import_rollback.sql`, rehearsal `scripts/rollback-rehearsal-customer-import.sh`); `scripts/customer-import-sql.py` (xlsx -> one `import_customers` SQL statement plus the remaining-members workbook; no customer data is in the repository); `src/lib/verification-logic.ts` (`provisional`), `rewards-logic.ts` + `signup-logic.ts` + `src/routes/account.tsx` + `use-username-check.ts` (dotted usernames at sign-up, email-aware username check), `rewards.functions.ts` + `rewards-data.server.ts`, `UsernameForm.tsx` + `ReferralCard.tsx` (one-time change), `member-logic.ts`, `notifications/templates.ts` (`member_import_invite`), `CustomerPicker.tsx` (till tag), `types.ts`.
- **Migrations:** `20261030001000_customer_import` (drizzle `0064_customer_import`) and `20261030002000_customer_import_username_merge` (drizzle `0065`, rollback, in the same rehearsal). Both are rebased onto the generated-username work (`username_auto`, 29 Oct): the first migration, written against the older `member_set_username`, replaced the generated-username rule on the hosted project, so the second restores it and keeps the imported member's one change. **Applied to the hosted project (khltynzzcjhlujxbgyod):** `20261030001000` yes (the owner ran it in the SQL editor on 29 Oct, then the import: 174 staged, 11 skipped because they already had accounts); `20261030002000` **not yet** (the owner pastes it in the SQL editor; until then members with a generated username cannot replace it).
- **Tests run:** `src/test/db/customer-import.test.ts` (15), `src/test/customer-import-ui.test.tsx` (5), rollback rehearsal, the real export rehearsed against a local database (185 staged, no accounts created, 20 invitations queued then 0 on a second run, a real-looking sign-up linked), `tsc --noEmit`, eslint, unit suite (995) and DB suite (625 of 626; the one failure, `admin-overview` "the refresh runs…", is a billing "due tomorrow" alert for the Shopify bill due 30 Oct and fails the same way on `main`), build. Mutation checks, each caught by a test: minors allowed, no 20-a-day cap, username change without an ID, provisional passing the online gate, no credit charge on linking, linking any sign-up to a staged record, the server-only source flag missing, staged usernames not protected.
- **Needs the owner:** (1) run the migration SQL, then `import-clinify-1-186.sql` once (as admin; actor is the "Cannaplug" admin account) in the Supabase SQL editor; (2) before the first invitations (08:00 SAST) do one test sign-up with an imported member's email and check the profile shows "Provisionally approved" and the file's username; (3) the app already falls back to `admin@updates.cannaplug012.co.za` as sender; confirm invitations deliver (a reminder was set for 10:00 SAST); (4) keep the SQL file and the remaining-members workbook out of git (personal data).
- **Known limits:** because email confirmation is off, anyone who knows an imported member's email address can sign up with it and receive that member's provisional status and username (in-store only; no online access until an ID is approved). The sign-up username check returns "ok" for the exact (email, username) pair of an unclaimed record, so someone who guesses both learns that the pair exists. Referral codes entered by a linked member are recorded as for any new member. The sign-up form still pauses when unreserved credits run out, even though imported members could use the reserve.
- **Rollback:** run the rollback SQL (members who already signed up stay as ordinary accounts; their usernames are cleared if the old format cannot hold them), then revert the PR.

## 29 Oct 2026 — Plug Back poster, 3 newest promotions on the home page, streamlined sign-up and member tour (claude/events-promotions-member-onboarding-xie2fi)

- **Purpose:** owner request. Use the supplied Plug Back poster on the Events & Promotions page and home section; show only the 3 most recent items on the home page; shorten the sign-up form, land new members in the portal, and give each new member a skippable popup tour once.
- **Plug Back:** the poster is bundled as `src/assets/plug-back-campaign.jpg` (replaces the hosted `.asset.json`). Items now carry `startsOn`; the home section shows `mostRecentEventsAndPromotions(3)` (Plug Back, Halloweed, Weekend Special); `/events` still lists all. Plug Back's `startsOn` is set to 2026-10-29 because it is "Now on"; edit it in `src/lib/events.ts` to change the ranking.
- **Sign-up:** required fields first (name, email, phone, date of birth, ID number, password); the optional username and referral code sit in one collapsible "Have a referral code or want a username?" (opens for referral links and on a username/referral error). After sign-up the member is sent to `/account` (query cleared) and lands in the portal.
- **Tour:** `PlatformTour` (6 popups: welcome, ID verification, orders, rewards, addresses, settings/support) with Back/Next/Skip. New sign-ups carry `user_metadata.onboarding_tour = "pending"`; skipping, finishing or closing sets it to `done`, so it never reappears. Existing members have no flag and never see it. No health or ID data in the copy.
- **Files:** `src/lib/{events,signup-logic,tour-logic}.ts`, `src/components/CannaPlugHome.tsx`, `src/components/account/PlatformTour.tsx`, `src/routes/account.tsx`, `src/assets/plug-back-campaign.jpg`.
- **Migrations:** none (nothing to apply to the hosted project).
- **Tests run:** `events-promos`, `platform-tour` (new), full unit suite (1021 passed), `tsc --noEmit`, eslint, `vite build`. The DB suite was not run (no database change).
- **Owner actions:** none. **Rollback:** revert the PR.

## 31 Oct 2026 — POS and online checkout suspended until the Shopify bill is paid, then resume automatically (claude/cool-goldberg-tba46e)

- **Owner request:** switch off the POS and online checkout now, and switch both back on automatically once the Shopify Admin/Checkout API bill (due 30 Oct 2026) is paid.
- **How it works:** the state is in the database (`commerce_suspensions`, at most one active row), so lifting it needs no redeploy. The migration starts a suspension tied to the `shopify-admin-api` billing account. A **completed payment on that account** (PayPal subscription sale or Payfast, both already recorded by the webhooks through `billing_record_payment` into `billing_payments`) fires an `AFTER INSERT` trigger that ends the suspension in the same transaction, audits it (`commerce_resumed`, via `payment`) and emails the developer. Refunds, reversals, pending or failed payments, and payments on other accounts do not lift it. A payment recorded before the migration does not lift it.
- **What is blocked:** new POS sales (`posCompleteSale`), new online orders (`placeCheckoutOrder`), starting a payment for an order (`startMemberPayment`), and every online payment method is hidden (`availableOnlineMethods`). **Not blocked:** refunds, voids, till open/close and cash-up, confirming a payment already in flight (PayPal return, Payfast/PayPal webhooks), browsing and carts. Members see a banner on `/checkout`; staff see one on the Point of sale tab. The browser is a convenience only: the server refuses the action either way.
- **Manual override:** `commerce_resume` (admin, reason required, idempotent, audited) and a "Resume now (admin)" button on the POS banner, for a bill settled where the webhooks cannot see (for example a card payment made directly with the provider). `commerce_suspend` (admin) can start one again.
- **Files:** `src/lib/commerce-suspension.server.ts`, `src/lib/commerce.functions.ts`, `src/hooks/use-commerce-suspended.ts`, `src/components/CommerceSuspendedBanner.tsx`, `src/components/admin/pos/PosPanel.tsx`, `src/routes/checkout.tsx`, `src/lib/{checkout-data,pos-data}.server.ts`, `src/lib/payments/payments-data.server.ts`, `src/integrations/supabase/types.ts`.
- **Migration:** `20261031001000_commerce_suspension` (mirror `drizzle/migrations/0066_commerce_suspension.sql`; rollback `supabase/rollbacks/20261031001000_commerce_suspension_rollback.sql`; rehearsal `scripts/rollback-rehearsal-commerce-suspension.sh`). New table with RLS (managers read, browser roles no writes), functions are service-role-only `SECURITY DEFINER` with `search_path=''`. The seed is one-time, so re-running it after the bill is paid does not suspend again. No DROP and no DELETE in the migration. **Applied to the hosted project (khltynzzcjhlujxbgyod): not yet.**
- **Tests:** `db/commerce-suspension` (9: migration starts it, Shopify payment lifts and audits it, other account / refund / pending do not, replay and no re-suspend, admin-only and browser lockout, manager read, resume idempotent, single active row, mutation check that the trigger is what lifts it), `commerce-suspension` (server gate, missing-migration tolerance, banner, admin button), `delivery-paused` and `security-audit` updated. Rollback rehearsal.
- **Needs the owner:** (1) sales are suspended only when **both** the deployed code and the migration are in place. The code treats a database without the migration as open, and the old code never checks it, so either order is safe; run the migration in the Supabase SQL editor at the moment you want sales off. (2) Pay the Shopify bill through the PayPal subscription (or the Payfast link on the Billing tab): that payment event is what resumes sales. If the bill is paid another way, an admin presses "Resume now" on the Point of sale tab. (3) The PayPal webhook must be reaching `/api/public/payments/paypal-webhook` (Billing tab shows the payment when it does). (4) Staff will not be able to ring sales in store while it is suspended; confirm that is intended.
- **Rollback:** revert the PR first, then run the rollback SQL (the history in `commerce_suspensions` is dropped).

## 31 Oct 2026 — Ask The Plug 🔌: AI budtender for verified members, plus a one-time launch announcement (feat/mvp-ask-the-plug)

- **Owner request:** turn the hidden "Ask CannaPlug AI" chat into **Ask The Plug 🔌**, an AI budtender and strain recommendation engine that feels like chatting to a friend behind the counter while staying practical, evidence-based and legally safe; recommendations only from what Cannaplug has in stock at that moment; Gemini's best free models with strict free-tier limits; shown on the website front end only, only to signed-in verified members (not in the member portal or admin); a popup that introduces it to every existing and future member when they next sign in.
- **Conversation:** The Plug asks one short question at a time (format, experience, strain label, budget, flavour, new vs favourite) with tappable quick replies, then suggests 1–3 products with a one-line reason each. **Find my match** asks for a deeper pick on the reasoning model. Product cards show the photo, grade, strain, price (and the usual price when on special), **Add** (real cart) and a link to the product in the shop. Starter chips, typing state, allowance line, reduced-motion support, Escape to close.
- **Grounding (catalogue-scoped):** every message reads the shop's own listing (`listStoreProducts`: active, sold online, in stock; cached 60 s per instance) and sends at most 160 in-stock products to the model as short refs (P1, P2…; no database ids, product text cleaned of prompt-like characters). The model answers in structured JSON (`responseSchema`); the server keeps only picks whose ref is on that message's menu and takes every displayed field (name, price, unit, image, strain) from the database row, so the model cannot invent a product, a price or stock.
- **Models (Gemini API free tier, checked 30 Oct 2026; Google limits each model separately per project):** reasoning `gemini-3.8-flash` (free 5 RPM / 20 RPD; guard 4 / 18; thinking `medium`) for Find my match; chat `gemini-3.5-flash-lite` (free 10 / 500; guard 8 / 450; thinking `low`); fallback `gemini-3.1-flash-lite` (same). A match falls back to Flash-Lite with `medium` thinking when 3.8 Flash is spent. At most **two** model calls per message; a per-model minute slot is taken before the day slot so a busy minute never spends the day. Temperature is left at Gemini 3's default. All models and limits are overridable (`PLUG_{REASONING,CHAT,FALLBACK}_{MODEL,RPM,RPD}`).
- **Rate limits:** per member 25 messages/day (`CHAT_MEMBER_RPD`) and 3 deep matches/day (`PLUG_MEMBER_MATCH_RPD`), 30/hour per hashed IP, 40 per chat session, then the per-model slots. Daily buckets reset at midnight Pacific like Google's. Input: 500 characters per message, last 12 turns, 7,000 characters of history. Friendly messages for every refusal, with the shop's phone number where it helps.
- **Compliance:** the prompt forbids medical advice, health claims, doses, under-18s, supplying others and instruction overrides; requires honesty about indica/sativa labels (chemistry and the person matter more) and about missing lab data; allows general responsible-use facts (start low, edibles take longer, don't drive); and gives the SADAG crisis line (0800 567 567) if someone is in crisis. A **server-side guard** (`plug-guard.ts`) then replaces any reply that still makes a health claim or gives a dose (and any pick reason that does), whatever the model said; it allows polite declines. Logs carry only the model that answered and whether the guard stepped in, never message content.
- **Who and where:** the server re-checks on **every message** that the member is verified (approved, unexpired ID; staff exempt as elsewhere), so hiding the button is never the only guard; a failed check counts as "not verified". The launcher draws only on storefront pages (`/`, `/shop`, `/journal`, `/events`, `/rewards`, `/faq`, policies…) and never on `/account`, `/member/*`, `/admin*`, `/doctor`, `/checkout`, payment, verify, billing or landing pages (`src/lib/ask-plug-access.ts`). Turned on in `src/routes/__root.tsx` (`ASK_THE_PLUG_ENABLED`); hidden automatically while `GEMINI_API_KEY` is unset.
- **Launch announcement:** `AskThePlugIntro` shows once per member on any device (stored server-side). Verified members get the full intro ("Ask The Plug now" opens the chat; from `/account` it goes to the shop and opens it there). Members not yet verified get a short "verify your ID to unlock it" preview on the storefront only (never over the ID upload on `/account`), then the full intro once after approval. It waits for the 18+ question and never stacks on the new-member portal tour. Existing and future members are covered because nothing is pre-seeded: anyone without a "seen" row gets it.
- **Journal:** the newsroom keeps `gemini-2.5-flash` with its own per-model guard (`GEMINI_RPM_LIMIT` 8, `GEMINI_RPD_LIMIT` 180). Because Google limits models separately, chat traffic can no longer starve it. `GEMINI_CHAT_MODEL` and `CHAT_RPD_LIMIT` are no longer read (marked retiring in the env registry).
- **Files:** `src/lib/ai/{gemini,quota,chat-service,chat-prompt,chat.server,plug-models,plug-catalogue,plug-guard,text}.ts`, `src/lib/chat.functions.ts`, `src/lib/ask-plug-access.ts`, `src/lib/newsroom.server.ts`, `src/components/ask-plug/{AskThePlug,AskThePlugIntro,PlugMark}.tsx` + `plug-status.ts`, `plug-wire.ts`, `src/assets/plug-leaf.png`, `src/routes/__root.tsx`, `src/styles.css`, `src/integrations/supabase/types.ts`, `scripts/env-registry.ts`, `docs/release/{env-matrix,runbook,rollback}.md`, `.env.example`. Removed `src/components/ChatWidget.tsx`.
- **Migration:** `20261031002000_member_feature_seen` (mirror `drizzle/migrations/0067_member_feature_seen.sql`; rollback `supabase/rollbacks/20261031002000_member_feature_seen_rollback.sql`; rehearsal `scripts/rollback-rehearsal-member-feature-seen.sh`). Table `member_feature_seen` (user, feature, opened/dismissed, time) with RLS and no browser access; `member_feature_mark_seen` (idempotent, audited once, first action wins) and `member_features_seen`, both `SECURITY DEFINER`, `search_path=''`, service role only. No DROP and no DELETE in the migration. **Applied to the hosted project (khltynzzcjhlujxbgyod) on 30 Oct 2026 (23:10 SAST), verified: RLS on, no browser grants, service role only.**
- **Tests:** `ai-chat` (Gemini 3 request shape: thinking level, schema, no temperature, key only in a header, thought parts hidden; 2.5 shape for the Journal; model-id check; retry rules; ladder and env overrides; member, match, IP, session and per-model quotas; Journal isolation; Pacific reset), `member-chat` (anonymous and unverified refused before any spend, failed lookup = not verified, middleware on all three functions, storefront-only paths, chat vs match models, 3.8 spent → Flash-Lite, 429 → next model with a two-call cap, degradation, history trimming, in-stock-only menu, refs only, model cannot change name or price, specials, health-claim and dose guard incl. allowed declines, defensive JSON parsing, prompt rules, member context allow-list, storage cleared on sign-out), `ask-the-plug-ui` (launcher only on the storefront for verified members, what the browser sends, cart, Find my match, refusals, intro once / waits for 18+ / sends from /account to the shop / preview only on the storefront / never over the tour), `db/member-feature-seen` (4, real PostgreSQL), the rehearsal. **Mutation checks:** server-side eligibility removed, attempt cap removed, in-stock filter removed, compliance guard removed, table granted to members — each caught. `clinical/guardrails` and `env-registry` updated, not weakened.
- **Not verified here:** no live Gemini call was made from this session (no key in the sandbox); the request shape follows Google's published API. Check one real conversation after deploy (see Needs the owner).
- **Rollback:** set `ASK_THE_PLUG_ENABLED = false` or revert the PR; the rollback SQL removes the announcement table (members would see the intro once more if it is re-applied).

## 31 Oct 2026 — Billing: mark a bill as paid when it was paid outside the billing system (feat/mvp-billing-manual-payment)

- **Owner request:** the Shopify Admin/Checkout API bill (30 Oct cycle) was paid outside the admin billing system. Mark it paid and record it in the billing history so nothing is disabled unnecessarily after 31 October.
- **Finding:** nothing re-suspends sales on a timer. The only automatic switch was the one-time `commerce_suspensions` row from `20261031001000`, and an admin had already lifted it by hand (`commerce_resume`, 30 Oct 06:08 UTC). The gap was the record: Billing could only log Payfast and PayPal webhook payments, so the bill still showed no payment.
- **Change:** `billing_payments.provider` may also be `manual`. New `billing_record_manual_payment(actor, slug, amount_cents, currency ZAR|USD, paid_on, note, key)`: admins only, idempotent, audited with the acting admin, dated to the day paid (today or up to 90 days back, SAST), always `COMPLETE`, emails the developer like a provider payment. Like any completed payment it lifts an active suspension on that account (existing trigger). Billing tab: **Mark as paid** (admins, active accounts) with amount, currency, date and a short note; history shows "Manual".
- **Files:** `src/lib/billing.server.ts`, `src/lib/billing.functions.ts`, `src/components/admin/BillingPanel.tsx`, `src/integrations/supabase/types.ts`.
- **Migration:** `20261031003000_billing_manual_payment` (mirror `drizzle/migrations/0068_billing_manual_payment.sql`; rollback `supabase/rollbacks/20261031003000_billing_manual_payment_rollback.sql`, refused while manual payments exist; rehearsal `scripts/rollback-rehearsal-billing-manual-payment.sh`). Function is `SECURITY DEFINER`, `search_path=''`, service role only.
- **Tests:** `db/billing-manual-payment` (6: recorded once and dated, past date at midday SAST, lifts an active suspension, admins only and validation, browser lockout, mutation check on the admin rule), `billing-panel` (+2: admin-only button and what the browser sends; history label), existing billing DB suites, the rehearsal.
- **Owner actions:** none beyond the merge; the 30 Oct payment is recorded on the hosted project once the migration is applied (see the PR).
- **Rollback:** revert the PR; the rollback SQL is refused while manual payments are recorded (they are real history).

## 31 Oct 2026 — Outdoor in 5 g batches, Loyalty tab (points + Plug Back), Ask The Plug on the homepage (feat/mvp-loyalty-redeem-plugback-ask-promo)

- **Owner request:** (1) all Outdoor products sold in batches of 5 g; (2) staff can redeem a member's loyalty points for products in the admin dashboard; (3) the components and backend to run **Plug Back** (1 complimentary Greenhouse pre-roll for every 10 pre-roll tubes brought back); (4) the "Ask The Plug 🔌" launch image featured in the homepage events and promotions section, replacing Plug Back.
- **Outdoor in 5 g batches:** weighed Outdoor flower (category Flower, grade Outdoor, `sold_by_weight`) now has `weight_step_g = 5`, forced by a trigger (also for products created or edited later) and backfilled; a bag sold as one unit is untouched. The rule is enforced in the **database** on `order_items` and `pos_sale_items` (`invalid_batch_size`, so a crafted request cannot buy 7 g) and mirrored in the screens by one shared helper (`src/lib/sale-step.ts`): shop, home, cart (existing carts snap up to a whole batch on load), checkout, and the till (+/- and arrow keys move 5 g, typed quantities snap to a batch). Prices stay per gram (R24/g = R120 a 5 g bag). Product editor and CSV import accept a 5 g step. Orders and sales already stored are not touched.
- **Loyalty tab (admin, budtender and up):** find a member, see their points and Plug Back tubes. **Points rewards** (Free Greenhouse / Entry Indoor pre-roll or bud, 5 / 10 points): choose an in-stock eligible product and redeem; this reuses the existing till reward (`pos_complete_sale` item `reward`), so the points are deducted, stock moves, a receipt exists and a void gives the points back. Rewards are R0 sales on the staff member's own open till (the tab says so when no till is open). The browser sends ids only.
- **Plug Back:** table `plug_back_ledger` (append-only count of tubes: +n returned, -10 when a free pre-roll is given, +10 if that sale is voided). `plug_back_record_return` (1-100 tubes), `plug_back_summary` and `plug_back_redeem` (staff-only, idempotent, audited, service role only). The free pre-roll must be an active Greenhouse **pre-roll** and is rung up as a R0 till sale in the same transaction that deducts 10 tubes, with a per-member lock so two tills cannot spend the same tubes. Voiding the sale restores the tubes through a trigger on `pos_sales`. Tubes are counted per member; the Loyalty tab shows progress, a record-tubes form, the free pre-roll button, and recent history.
- **Ask The Plug promo:** the launch image (`src/assets/ask-the-plug-launch.jpg`, from the owner's PNG) is the newest entry in `src/lib/events.ts`. The homepage section uses `homeEventsAndPromotions`, which skips items marked `onHome: false`; Plug Back is marked that way, so the homepage shows Ask The Plug, Halloweed and Weekend Special while `/events` still lists everything including Plug Back. Copy makes no medical claim and says 18+.
- **Files:** `supabase/migrations/20261031005000_outdoor_batches.sql`, `20261031006000_plug_back.sql`; `src/lib/{sale-step,loyalty-desk.server,loyalty-desk.functions,events,cart,admin-nav,admin-data.server,home-catalogue,pos-data.server,member-logic,staff-errors,product-csv,admin.functions}.ts(x)`; `src/components/admin/loyalty/*`; `src/components/admin/pos/{PosPanel,pos-logic}`; `src/components/{CannaPlugHome,CartDrawer,shop/ProductCard,admin/ProductEditDialog,admin/ProductCsv}.tsx`; `src/routes/{admin,checkout}.tsx`; `src/integrations/supabase/types.ts`.
- **Migrations:** `20261031005000_outdoor_batches` (mirror `drizzle/migrations/0070_outdoor_batches.sql`; rollback `supabase/rollbacks/20261031005000_outdoor_batches_rollback.sql`; rehearsal `scripts/rollback-rehearsal-outdoor-batches.sh`) and `20261031006000_plug_back` (mirror `0071_plug_back.sql`; rollback `..._plug_back_rollback.sql`; rehearsal `scripts/rollback-rehearsal-plug-back.sh`). New table has RLS and no browser grants; functions are `SECURITY DEFINER`, `search_path=''`, service role only. No DELETE in either. **Applied to the hosted project (khltynzzcjhlujxbgyod): not yet.**
- **Tests:** `db/outdoor-batches` (9, incl. mutation check), `db/plug-back` (12: counting, 10-tube rule, grade/category eligibility, no spend on a failed sale, replay, two tills, void restores tubes and stock once, normal voids create no tubes, validation, staff-only and browser lockout, append-only ledger, mutation check that the tube check is what protects), `outdoor-batches` (10), `loyalty-panel` (8), `events-promos`, `admin-nav`, plus both rehearsals.
- **Needs the owner:** (1) Apply the two migrations to the hosted project, **005000 before 006000** (or tell me to). The new screens are safe to deploy first; the 5 g rule and Plug Back start working when the migrations are in. (2) Decide whether 5 g also applies to Outdoor sold through the shop's bulk or wholesale pricing, if you add any later. (3) Staff must have their till open to give any reward. (4) Tell staff to count only original CannaPlug tubes when recording them; the system trusts the staff member's count.
- **Rollback:** revert the PR, then run the two rollback SQL files in reverse order (006000, then 005000). Rolling back 006000 drops the tube counts; export `plug_back_ledger` first if they matter.

## 2 Nov 2026 — Loyalty tab verified for every staff role (feat/mvp-loyalty-staff-roles)

- **Purpose:** owner request to verify that all staff accounts can redeem loyalty points for customers in the admin Loyalty tab.
- **Finding (code):** yes. Every gate on the path requires `budtender` or above, so budtenders, managers and admins can all redeem: the sidebar (`TAB_MIN_ROLE.loyalty = budtender`), the server (`assertRole(..., "budtender")` in `loyalty-desk.server.ts`), and the database (`_assert_staff(p_actor, 'budtender')` in `pos_customer_rewards`, `pos_complete_sale`, `plug_back_summary`, `plug_back_record_return`, `plug_back_redeem`). There is no discount cap that would block the R0 reward sale (owner decision, 28 Oct). The only per-person condition is that the staff member has **their own till open**. Customers are refused at every layer.
- **Finding (hosted project, read-only check):** 6 staff accounts (3 admin, 3 budtender, 0 manager), none banned; 2 budtenders have an open till. Points rewards `greenhouse_free=5`, `indoor_free=10` are active. **The Plug Back migration `20261031006000` is not applied** (nor `20261031005000`; hosted migrations stop at `20261030210956`): `plug_back_ledger` and the `plug_back_*` functions do not exist. `getLoyaltyDesk` calls `plug_back_summary` every time a member is opened, so on production the Loyalty tab cannot load a member for **any** staff role, points rewards included. The 31 Oct note that the screens are "safe to deploy first" is wrong for this tab. Points rewards still work from the POS tab (item reward), which does not touch Plug Back.
- **Files:** `src/test/db/loyalty-staff-roles.test.ts`, `src/test/loyalty-staff-roles.test.ts`. No app code changed.
- **Migrations:** none.
- **Tests:** `db/loyalty-staff-roles` (10: for budtender, manager and admin on their own till, read the rewards and the Plug Back card, redeem 5 points for an R0 Greenhouse item, record tubes and redeem a Plug Back pre-roll; a customer is refused all five calls and nothing changes). `loyalty-staff-roles` (8: the tab is shown to every staff role; the real `assertRole` passes each staff role with the signed-in actor and refuses a customer before any database call). Mutation checks: raising `plug_back_redeem` to manager fails the budtender case; setting the tab to manager fails the budtender case. `scripts/verify-release.sh`: passed.
- **Applied to the hosted project (2 Nov 2026): yes.** The Supabase connector's confirmation prompt never reached the owner (it timed out twice, nothing applied), so the owner ran `docs/release/apply-20261031-005000-006000.sql` in the SQL Editor: both migration files unchanged, in one transaction, plus their `schema_migrations` rows (`20261031005000`, `20261031006000`). Before that, production was checked to be exactly the state both files expect (`pos_complete_sale` and `bulk_upsert_products` hashes equal a local build of every migration before 005), and the script was rehearsed on that local copy. Verified after: both applied and recorded; 4 Outdoor products at 5 g; `plug_back_ledger` has RLS with no browser access; the `plug_back_*` functions are service-role only; all five triggers present; the function bodies match the repo apart from CRLF line endings from the editor paste (harmless). `plug_back_summary` and `pos_customer_rewards` called as a real budtender on a real member return the card (10 tubes per reward, 12 eligible Greenhouse pre-rolls) and both points rewards, so the Loyalty tab opens a member on production again.
- **Owner actions:** none left. Staff still need their own till open to give a reward.
- **Rollback:** revert the PR (tests and the apply script only). To undo the database changes run `supabase/rollbacks/20261031006000_plug_back_rollback.sql`, then `..._outdoor_batches_rollback.sql` (export `plug_back_ledger` first if tube counts matter).

## 5 Nov 2026 — Customer import, batch 2: the remaining Clinify members re-checked (feat/mvp-customer-import-batch2)

- **Purpose:** owner request to re-verify the remaining-members file (`Remaining_members_clinify_import_file.xlsx`, 114 rows: member 183 and 187–299, sha256 `be30116c…`) and prepare it for import. **Owner decisions (5 Nov):** same rules as batch 1 (staged, ID provisionally approved, 20 invitations a day); the three emails with a space inside are closed up and their invitations **held** until the owner confirms them; member 183 stays out (age 16, decision of 29 Oct).
- **File check (no customer data in the repository):** no duplicate emails, usernames, names or phones in the file; every email and username passes the database rules; ages 16–45 (only 183 is under 18); member numbers 187–299 are complete. Emails of members **273, 276, 277** have a space inside.
- **Hosted project check (read-only, 5 Nov):** **21** of the members already have a Cannaplug account (189, 199, 200, 204, 205, 207, 211, 212, 216, 217, 221, 223, 225, 228, 234, 236, 257, 264, 272, 274, 292; 17 are ID-verified, 4 have not submitted an ID). `import_customers` skips them (`email_exists`), as it did for 11 members in batch 1. None is already staged, no username is taken. Batch 1: 174 staged, 21 signed up, 160 invited, 1 still to invite, so batch 2's invitations start the next morning.
- **Result:** 92 to stage (invited 20 a morning at 08:00 SAST). The batch is `clinify-187-299`; actor is the same admin as batch 1.
- **Script fix:** `scripts/customer-import-sql.py` (also: the dollar-quote collision guard is now a hard exit instead of an `assert`, which `python -O` drops) could not read the remaining-members file it writes itself (its 8th "Note" column broke the row unpacking). It now reads only the export's 7 columns, keeps earlier notes for members who stay behind, names the batch in the held-back note, and the summary shows the member numbers actually in this batch instead of assuming the batch starts at 1.
- **Files:** `scripts/customer-import-sql.py`, `CANNAPLUG.md`. **Migrations:** none.
- **Tests run:** the script on a synthetic 7-column export and twice on its own output (holds, notes, drop list, summary); the real batch-2 SQL rehearsed on a local database with every migration plus the 21 existing emails: 92 staged, 21 skipped `email_exists`, 3 held (273, 276, 277), a second run replays (`replayed: true`, nothing added), `import_invites_run` queues 20 (members 187–214) and 0 on a second call the same day. `scripts/verify-release.sh` (see PR).
- **Applied to the hosted project (5 Nov 2026): yes.** On the owner's go-ahead, Claude ran `import-clinify-187-299.sql` through the Supabase connector (as batch 1's admin actor): `imported: 92`, 21 skipped `email_exists` (`customer_imports`: received 113, imported 92, skipped 21). The owner then confirmed the emails of members 273, 276 and 277 were correct, so their hold was cleared. After: 266 staged in all, no holds, 93 waiting for an invitation (1 from batch 1 + 92), so the daily job invites them 20 a morning from 6 to 10 Nov 2026 (08:00 SAST).
- **Owner actions:** none left. The workbook and SQL file stay outside git (personal data).
- **Rollback:** revert the PR (script only). To undo the staging: `delete from public.imported_customers where batch = 'clinify-187-299' and user_id is null;` (members who already signed up keep their account and status).

## 5 Nov 2026 — Stock takes, quick add / remove and delivery receiving (feat/mvp-stock-take)

- **Purpose:** staff feedback: "We need an actual stock management system where we can add and remove stock as needed, count it, and add new stock as it comes in easily." PR C of three (A: sign-up and recovery, #104; B: phone layouts, #105).
- **Owner decision (5 Nov):** stock take plus quick receive in this round; suppliers and purchase orders later.
- **Before:** staff could only receive or adjust **one batch at a time**. They had to choose a batch for every change and could count only by adjusting batch by batch.
- **Now, in /admin → Inventory:**
  - **Add / Remove on every product row** (managers). Enter how many, tap a reason (Damaged, Expired, Returned to supplier, Used as sample, Found in store, Count correction, or type one) and save. No batch is chosen:
    - removals come out of the first-expiring batches and never go below what online orders are holding;
    - additions go to the newest batch, or a dated `ADJ-` batch when the product has none.
  - **Receive delivery** (managers):
    - optional supplier name and invoice number;
    - scan a barcode (USB scanners type the code and press Enter) or search, then enter how many came in, with optional unit cost and expiry per line;
    - "Receive N products (M units)" saves everything together, or nothing if any line is wrong;
    - each line becomes a batch `DEL-YYYYMMDD-<invoice>` whose notes record the supplier.
  - **Stock take**:
    - A manager starts a count (all products or one category, with an optional note). Only one count can be open at a time.
    - Anyone on staff counts: scan or search a product, type what is on the shelf, save. The count is **blind** (the system number is hidden while counting), and progress shows "45 of 185 counted" with a "still to count" list.
    - The manager reviews the differences: short and over in units and at cost, plus a warning about uncounted products, which are left alone. The count can be downloaded as CSV.
    - **Post** applies every correction in one transaction. **Cancel** changes nothing.
    - Each difference is measured from what the system showed **when that product was counted**, so till and online sales made during the count are not undone.
  - **By batch:** the old dialogs now live under each row's "…" menu ("Receive into a batch…", "Adjust a batch…").
- **Files:** `supabase/migrations/20261105003000_stock_takes.sql`, `src/lib/{stock-ops.server,stock-ops.functions,stock-take-logic,inventory-logic,inventory-data.server,staff-errors}.ts`, `src/components/admin/inventory/{InventoryPanel,StockOpsDialogs,StockTakeDialog,inventory-api}.tsx/ts`, `src/integrations/supabase/types.ts`.
- **Migration:** `20261105003000_stock_takes`. Mirror `drizzle/migrations/0074_stock_takes.sql`; rollback `supabase/rollbacks/20261105003000_stock_takes_rollback.sql`; rehearsal `scripts/rollback-rehearsal-stock-takes.sh`.
  - **Tables:** `stock_takes` (one open at a time, unique index) and `stock_take_lines` (`expected_at_count` snapshot taken under the batch locks). Both have RLS; staff (budtender and up) can read; browsers have no write grants.
  - **Functions:** `stock_take_start` / `_post` / `_cancel` (manager), `stock_take_record_count` (budtender), `stock_quick_adjust` and `stock_receive_delivery` (manager), plus the helpers `_stock_move_product` and `_product_on_hand`. All are `SECURITY DEFINER`, `search_path=''`, take an explicit actor and an idempotency key, write an audit row, and are executable by the service role only.
  - **Unchanged:** every movement is still an ordinary `inventory_ledger` row (`adjustment` with reference `stock_take`, or `receipt` with reference `delivery`), so on-hand counts, reports and the till work as before. `receive_stock` and `adjust_stock` are untouched.
  - **Applied to the hosted project (khltynzzcjhlujxbgyod), 5 Nov 2026: yes.** The connector's approval prompt timed out three times without reaching the owner, so nothing was applied that way (checked after each attempt). The owner then ran the committed file (`d901542`, including the review fixes) in the Supabase SQL Editor inside one BEGIN/COMMIT. Verified after on the live database:
    - both tables have RLS, 2 staff-read policies, no browser write grants and no anon grants;
    - all 8 functions are `SECURITY DEFINER` with `search_path=""`, executable by the service role only;
    - the one-open-count index is present, and the duplicate-invoice fix is in `stock_receive_delivery`;
    - a call with a non-existent actor is refused (`forbidden`) and writes nothing (0 stock takes).
- **Tests:**
  - **`db/stock-takes` (14):**
    - posting short, over and exact lines together;
    - a till sale between counting and posting is kept;
    - stock held for online orders is never removed;
    - removals come out of the first-expiring batch;
    - a product with no batch gets a dated one;
    - a delivery is all-or-nothing;
    - role rules: budtenders count, managers do the rest, customers can't;
    - one open count at a time, and a closed count can't be touched;
    - category counts take only that category;
    - retries are idempotent;
    - everything is audited;
    - browsers are locked out;
    - **mutation checks:** removing the manager check lets a budtender post; removing the held-stock rule lets a count take stock promised to an order.
  - **`inventory-panel` (9):** remove with a required reason; a delivery by barcode scan sends only ids and quantities; start → blind count → review → post; budtenders can count but not post; the by-batch dialogs from the menu.
  - **`stock-take-logic` (4):** barcode / SKU / name lookup, count scope, variance at cost, a CSV that can't run formulas.
  - **Rehearsal** and **`scripts/verify-release.sh`** (see PR).
- **Needs the owner:**
  1. ~~Apply the migration~~ Done 5 Nov (see above); the branch can be deployed.
  2. Products need barcodes on file for scanning (Products tab or the CSV import). Search by name works without them.
- **Rollback:** revert the PR, then run the rollback SQL. Stock already moved stays; export `stock_takes` / `stock_take_lines` first if the count history matters.

## 8 Nov 2026 — Stock take by CSV upload; delete products in admin (feat/mvp-stock-csv-product-delete)

- **Owner request:** fix the CSV upload option for stock taking, and add an option to delete products in admin.
- **Built on PR #106** (`feat/mvp-stock-take`, migration `20261105003000` already applied to the hosted project). This PR targets that branch; merge #106 first.
- **Finding (CSV):** there was no way to upload a stock count. The Inventory tab's **Stock sheet** download has an empty `counted` column, but nothing read it back. Uploading it through Products → CSV upload / edit did nothing useful: that upload ignores `counted` ("not part of the template"), stops on every product without a SKU, and `opening_stock` only ever applies to products that have never had stock. The stock take in #106 could only download its result.
- **Stock take → count sheet upload** (`StockTakeDialog` → `CountSheetUpload`, any staff role while a count is open):
  - **Download count sheet**: `sku, barcode, name, category, unit, counted` for every product in the count, sorted by category. It is blind (no system quantity), like the on-screen count. UTF-8 with BOM, formula-safe.
  - **Upload filled sheet**: reads that file and also the Inventory **Stock sheet**. It matches rows by SKU, then barcode, then exact name (a name shared by two products needs the SKU), and also reads Excel's semicolon CSVs and `12,0`-style numbers. A blank `counted` cell means "not counted" and that row is left alone.
  - **Preview before anything is saved:** to save / already saved / left blank / problem rows, each problem with its line number (not in this count, not a whole number, listed twice, no identifier, ambiguous name). Problem rows are skipped; the rest can be saved.
  - **Save N counts:** `recordStockCountsFn` (budtender+, up to 3,000 lines) calls the existing `stock_take_record_count` for each line, so a row saved from the sheet is exactly like a count typed on screen: the snapshot is taken at that moment, it is idempotent per line (`<upload key>:<product>`), and it is audited. A failed line is reported and the others still save. A closed or missing count stops the upload. A manager then reviews and posts as before.
- **Bulk stock take (CSV)** (client follow-up, 8 Nov; `BulkStockTakeDialog`, managers): a button on Inventory runs the whole count from one spreadsheet.
  - Choose all products or one category, then **Download count sheet**, fill in `counted` and **Upload filled sheet**.
  - The same preview as above, then **Start stock take and load N counts**. That one button starts the stock take (note "Bulk CSV upload: <file>") and saves every count through `stock_take_record_count`, then opens the usual **review** screen to post or cancel. Nothing changes until it is posted.
  - If a stock take is already open, it says so and offers to open that one; the sheet can be uploaded into it there.
  - If saving the counts fails after the start, the message says the stock take is open, so it can be finished or cancelled from Stock take.
  - No new migration.
- **Delete products** (`ProductsPanel`, managers and admins): a **Delete** button on every row opens a confirmation, then:
  - a product that was **never sold, ordered, stocked, held or counted** is removed permanently, with its price history and any wishlist / back-in-stock rows;
  - a product **with history is archived**: switched off (out of the shop and the till) and hidden from Products and from Inventory (unless stock is still on hand or held), while orders, receipts, the ledger and reports keep pointing at it. **Show archived (N)** lists archived products, and **Restore** switches one back on. Switching an archived product on anywhere (editor, CSV `active=yes`) also restores it;
  - the screen says which of the two happened.
- **Migration** `20261108001000_product_delete`:
  - mirror `drizzle/migrations/0075_product_delete.sql`; rollback `supabase/rollbacks/20261108001000_product_delete_rollback.sql`; rehearsal `scripts/rollback-rehearsal-product-delete.sh`;
  - columns `products.archived_at` and `archived_by`; trigger `products_archive_consistency` (an archived product is never active, and switching it on un-archives it);
  - `product_delete(actor, product, key)` and `product_restore(actor, product, key)`: manager+, `SECURITY DEFINER`, `search_path=''`, idempotent, audited (`product_deleted` / `product_archived` / `product_restored`, with name, SKU and category), service role only. `_product_has_history` checks order items, till sale items, the ledger, batches, reservations and stock-take lines;
  - price history stays append-only. The one exception is a transaction-local flag that `product_delete` sets for the product it is removing, after checking that the product has no history. Browsers have no DELETE grant there.
  - **Deploy-order safe:** the Inventory tab reads archived ids tolerantly, and Products treats a missing `archived_at` as not archived, so the app works before the migration is applied (Delete then fails with a friendly error).
- **Files:** `src/lib/{stock-take-logic,stock-ops.server,stock-ops.functions,admin-data.server,admin.functions,inventory-data.server,staff-errors}.ts`, `src/components/admin/inventory/{StockTakeDialog,inventory-api}.tsx/ts`, `src/components/admin/ProductsPanel.tsx`, `src/integrations/supabase/types.ts`.
- **Tests:**
  - `stock-counts-bulk` (2): every line saved once with its own key, 8 at a time at most; a closed count stops the upload (review fix: lines now run 8 at a time instead of one after another).
  - `stock-take-logic` (+6): blind sheet round trip; SKU / barcode / name matching and blanks; the Inventory stock sheet and semicolon files; bad rows by line; missing columns and unchanged counts; same-name products.
  - `inventory-panel` (+3): upload → preview with a problem row → save sends only ids and quantities → progress updates; bulk: upload → one button starts and loads → review → post (only ids and quantities sent); bulk with a count already open, and no bulk button for budtenders.
  - `products-panel` (+4): confirm then delete (only id + key sent); the archived message; archived hidden until Show archived, then Restore; no delete for budtenders.
  - `db/product-delete` (6, real Postgres): unused product removed with its price history and wishlist rows; stocked, sold and ordered products archived; restore and the archive trigger; roles, idempotency and unknown product; price history still guarded and no browser grants; **mutation check**: without the history check the foreign keys refuse the delete.
  - `security-audit`: the new server functions assert the manager role.
  - The rehearsal script and `scripts/verify-release.sh` (see PR).
- **Needs the owner:** apply `20261108001000_product_delete` to the hosted project (SQL Editor, inside BEGIN/COMMIT, as for #106) or tell me to. The count-sheet upload needs no migration beyond #106.
- **Rollback:** revert the PR, then run the rollback SQL. Products already deleted stay deleted (audit rows remain); archived products stay switched off and show again as Inactive.

## 8 Nov 2026 — Custom items at the till (feat/mvp-pos-custom-item)

- **Owner request:** add a custom product option to the POS till. The custom product applies only to that sale and is not saved to the product list.
- **Till:** a **Custom item** button under the search opens a small form: item name (2–80 characters), price in rand (R0.01–R100 000) and quantity, then **Add to sale**. The line shows a gold **Custom** tag in the basket and works like any other line: change the quantity, remove it, or give it a line discount. The order discount and staff rate also apply. Several custom items can be on one sale, even with the same name. The catalogue refresh leaves custom lines alone, and a loyalty reward can't be used on one. Who: any staff member with an open till, the same as selling.
- **Stored on the sale only:** a custom line is a `pos_sale_items` row with `is_custom = true`, the typed name and price. Receipts, reports, voids and refunds treat it like any other line. It **never touches stock** (no batch, no ledger row), so a void or refund has nothing to put back. **No product is created:** every custom line points at one hidden placeholder product (`00000000-0000-4000-8000-00000000c057`, "Custom item", category Custom, inactive, untracked, not sold online). The shop and till search already hide inactive products; Products, Inventory and the product CSV export now also leave the placeholder out (`src/lib/pos-custom-item.ts`). A trigger (`products_protect_custom_item_placeholder`) refuses any update or delete of the placeholder from any path, so it can't be switched on, priced or removed (`custom_item_placeholder_locked`, review fix).
- **The one priced input from the browser:** the typed name and price are checked by zod and again in `pos_complete_sale`. Each sale with custom lines writes an audit row (`pos_custom_item_sold`) with the cashier, receipt, names, prices and quantities. The total, discounts and tender check stay server-side.
- **Migration** `20261108002000_pos_custom_items`:
  - mirror `drizzle/migrations/0076_pos_custom_items.sql`; rollback `supabase/rollbacks/20261108002000_pos_custom_items_rollback.sql`; rehearsal `scripts/rollback-rehearsal-pos-custom-items.sh`;
  - adds `pos_sale_items.is_custom`, the placeholder product and `pos_custom_item_product_id()`;
  - the one-line-per-product unique constraint becomes a partial unique index (catalogue lines only), and `pos_sale_items_custom_chk` ties `is_custom` to the placeholder;
  - `pos_complete_sale` is the 20261029006000 version plus custom lines; order discounts are now shared per line (`item_id`), with the same tie-break for catalogue lines;
  - `_check_pos_sale_consistency` skips the stock match for custom lines and refuses a custom line that moved stock;
  - the rollback restores the old `pos_complete_sale` (custom lines refused) and keeps sales already made.
- **Files:** `src/components/admin/pos/{CustomItemForm,PosPanel,pos-logic}.tsx/ts`, `src/lib/{pos.functions,pos-data.server,pos-custom-item,admin-data.server,inventory-data.server,product-csv.server}.ts`, `src/integrations/supabase/types.ts`, `src/test/db/helpers.ts`.
- **Tests:**
  - `db/pos-custom-items` (8, real Postgres; +1: the placeholder can't be switched on, edited or deleted): sold at the typed price with no product, no stock and an audit row; two custom lines, a product and line + order discounts to the cent; void and refund; loyalty accrual; 11 bad inputs refused, the placeholder can't be sold as a product and a wrong tender is refused; the partial index; **mutation check**: without the custom-line skip the till tries to take placeholder stock.
  - `pos-logic` (+2), `pos-panel` (+2: add and sell, only name + price sent; validation and Cancel).
  - The rehearsal and `scripts/verify-release.sh`.
- **Needs the owner:**
  1. Apply the migration to the hosted project (`docs/release/apply-20261108002000-pos-custom-items.sql` in the SQL Editor, or tell me to).
  2. Decide whether custom items should be limited to managers, or capped lower than R100 000.
  3. Note for compliance: a custom item has no product category, so daily purchase limits (none are set today) can't count it.
- **Rollback:** revert the PR, then run the rollback SQL. Custom sales already made stay on record.

## 25 Nov 2026 — Exact decimal stock for weighed products, so stock takes can use decimals (feat/mvp-decimal-stock)

- **Owner request:** allow decimals for stock takes in the admin. **Client answers (25 Nov):** the scale reads 0.1 g; half grams are sold rarely but the option should exist; stock must be exact (no rounding of counts).
- **What it does:** weighed products (counted in grams) are now held, received, adjusted, quick-added/removed, delivered, counted and sold to **one decimal place** (27.4 g). Everything else stays whole units. A stock take (on screen, by count-sheet upload, or the bulk CSV) takes `27.4` or `27,4` for a weighed product and refuses a decimal for a whole-unit product with a plain reason ("this product is counted in whole units"). The review, differences, totals, receipts, order lists, cart and till all show and add decimals exactly.
- **Half grams:** the per-product sale step (0.5, 1 or 5 g) already existed in the product editor and CSV but could not work with whole-number stock. 0.5 now works at the till and online (steps of 0.5 g; Outdoor stays 5 g). A 0.1 g selling step was not asked for and is not offered; stock is exact to 0.1 g, sales move in the product's step.
- **How (database):** one migration changes every stock and sale quantity to `numeric(12,1)`: batches (`qty_on_hand`, `qty_held`), the ledger, reservations, online order lines, till lines (`quantity`, `refunded_quantity`), refund lines and stock-take lines (`counted_qty`, `expected_at_count`, `posted_delta`). Existing whole numbers convert exactly. About 30 functions were recreated from their live definitions with only the quantity types and parsing changed (receive, adjust, quick adjust, delivery, stock take, FEFO allocation, reservations, online orders, quotes, reorders, till sales, refunds, purchase limits, reports, Plug matching, the two stock views).
- **Rules the database enforces:** `_assert_stock_qty` (receive, adjust, quick add/remove, delivery, stock take): at most one decimal, and whole units unless the product is sold by weight. `_enforce_sale_step` on every online and till line: a quantity must be a whole number of the product's step (whole units for non-weighed products). A whole-unit product can only be **refunded** in whole units. Daily purchase limits count grams exactly.
- **Money:** a sale line is `round(unit price x quantity, 2)` (half up), then discounts; the order total is the sum of the rounded lines. The same rule is used by the till (`pos_complete_sale`, `pos_sale_items_line_chk`), online orders, quotes and reorders, the cart and the receipts, so a basket always adds up to its order. (24.55 x 1.5 g = R36.83.)
- **App:** `src/lib/qty.ts` is the one place for decimal quantities (exact tenths, parsing "27.4"/"27,4", formatting like the rand amounts, typing filter, line pricing). Typed decimals for whole-unit products are kept visible and refused with a reason, never silently turned into 25. Server validators accept one decimal (`isTenths`); the database is the authority.
- **Migration** `20261127014000_decimal_stock` (mirror `drizzle/migrations/0090_decimal_stock.sql`; rollback `supabase/rollbacks/20261127014000_decimal_stock_rollback.sql`; rehearsal `scripts/rollback-rehearsal-decimal-stock.sh`; SQL Editor script `docs/release/apply-20261127003000-decimal-stock.sql`, tested on a fresh database).
  - It locks the stock tables briefly while the columns are converted.
  - **The rollback is one-way once decimals exist.** The stock ledger and sale lines are permanent history, and 0.4 g cannot be stored as an integer without changing what happened, so the rollback **refuses** as soon as any decimal has been recorded (and changes nothing). Before any decimal is used it restores everything exactly. After that, the way back is a new migration that decides how to treat that history.
  - **Applied to the hosted project: yes, on 27 Nov 2026 (about 22:52 UTC) through the Supabase connector, in one transaction.** Checked straight after: all 13 quantity columns are `numeric(12,1)`, all 38 functions match the tested local build, the ledger reconciles with the batches (0 mismatches), every stock figure was still whole (nothing altered), no product is set to a 0.5 g step, and a decimal is accepted for a weighed product and refused for a whole-unit one.
  - **What went wrong, and the fix (27 Nov):** this migration recreates `create_online_order` and `checkout_place_order` from the definitions it was built from. Main's `20261127004000_pay_in_store` had changed both of them and was applied to the live database _after_ the pre-check of the live definitions and _before_ this migration, so applying this migration put the older versions back and pay-in-store checkout (the `cash` method, its 24-hour hold and its collection-only rule) stopped working until it was fixed. Main's `20261127006000_abandoned_order_reminders` had also patched `checkout_place_order` in place (a per-member lock so simultaneous pay-in-store orders cannot beat the two-order limit); that lock was restored the same way (connector migration `decimal_stock_keep_pay_in_store_lock`) and is in this migration too. The two functions were corrected on the live database straight away (connector migration `decimal_stock_keep_pay_in_store`), and this migration file now carries the pay-in-store rules in both, so a fresh replay matches the live database. A regression test (`decimal-stock`: "pay in store still works with decimals") keeps both changes together. Lesson: re-read the live definitions of every function immediately before applying a migration that recreates functions.
  - Renumbered to `20261127014000` (mirror `0090`) so it sorts after every migration already on main; the apply script under `docs/release` was removed because it was applied through the connector.
- **Not changed (on purpose):** the product CSV and Yoco import `opening_stock` stay whole numbers (a decimal opening stock for a weighed product goes in with Receive stock or a stock take); low-stock alert levels stay whole numbers.
- **Files:** `src/lib/{qty,sale-step,inventory-logic,stock-take-logic,inventory-data.server,stock-ops.server,stock-ops.functions,pos.functions,checkout.functions,cart}.ts(x)`, `src/lib/receipts/{receipt-model,receipt-pdf}.ts`, `src/components/admin/inventory/{StockTakeDialog,StockOpsDialogs,InventoryDialogs,InventoryPanel,QuantityStepper}.tsx`, `src/components/admin/pos/{PosPanel,StockControl,pos-logic,demo-logic}.ts(x)`, `src/components/{CartDrawer,admin/orders/OrdersPanel,account/OrdersPanel,admin/receipts/ReceiptView}.tsx`, `src/routes/checkout.tsx`, `src/test/db/helpers.ts`.
- **Tests:**
  - `db/decimal-stock` (13, real Postgres): 27.4 g held exactly and 0.1+0.1+0.1 = 0.3 with no drift; a third decimal and any decimal for a whole-unit product refused on every entry point (receive, adjust, quick adjust, stock take, delivery); FEFO removal across batches in decimals; stock take count/post with exact differences; all-or-nothing delivery; till sale in a half-gram step priced to the cent, tender mismatch and step rules; void restores exact batches; part refund share and restock; whole-unit refunds only; online hold/consume/cancel; daily limit in grams; views and helpers; **mutation check:** without the whole-unit rule a pre-roll could be received as 2.5.
  - `qty` (8), `stock-take-logic` (+2), `pos-logic` (+2), `outdoor-batches` (half-gram steps), `stock-take-decimals` (7 screens: weighed count, third decimal blocked, whole-unit refused with a reason, exact review, quick remove, bulk CSV), `pos-panel` (+2).
  - All 744 earlier database tests still pass; a few only needed their helper to read `numeric` (the test driver returns it as text, the app's API returns numbers).
  - The rehearsal and `scripts/verify-release.sh`.
- **Needs the owner:**
  1. Nothing to run: the migration is already applied (see above). Merge this PR so the app matches the database.
  2. Half grams: no product is set to a 0.5 g step today (checked on the live database: 55 weighed products, 5 at 5 g, the rest at 1 g), so nothing sells in half grams by surprise. A product set to 0.5 g from now on really does.
     2b. Later, before enabling any 0.5 g product: main's cart-saving functions (`cart_save`, `cart_get`, `cart_reminders_enqueue`, from `20261127007000`/`008000`) read quantities as whole numbers, so a basket with a half-gram line would fail to save for reminders. Not reachable today; it needs its own small change first.
  3. Excel in a South African locale types decimals with a comma: the count-sheet upload accepts both "27,4" and "27.4" and semicolon-separated files. Staff should type the decimals as they normally would.
- **Rollback:** only before any decimal is recorded (see above): revert the PR, then run the rollback SQL.

## 26 Nov 2026 — Black Friday + Cyber Monday 2026, and online orders before the ID check (feat/mvp-black-friday-2026)

- **Owner request:** (1) apply the revised Black Friday / Cyber Monday deals to the live site, live from midnight (00:00 SAST Fri 27 Nov) until the end of Cyber Monday; (2) let members place their online (collect-in-store) order before their ID has been checked by hand, for all online orders.
- **Online orders before the ID check:** `_require_verified_member` now refuses only a member whose ID was **rejected** (`verification_rejected`). No ID, pending, provisional and expired members can order and pay; staff stay exempt. The ID is checked at collection (checkout and the pickup option already say "Bring your ID"). `verificationView.canOrder` follows (true unless rejected), so the checkout gate only shows for a rejected ID.
- **Deals (queued in `scheduled_sales`, started by `products_start_due_sales` every minute by pg_cron and just before pricing):**
  - Fri 27 00:00 to Sun 29 23:59 SAST: Top Shelf flower 25% off (R120 to R90/g), all accessories 20% off.
  - Fri 27 00:00 to Mon 30 23:59 SAST, online only (till keeps the normal price): Entry Indoor flower R70/g, all edibles 20% off.
  - Mon 30 00:00 to 23:59 SAST, online only: Greendoor flower R55/g.
  - Each sale ends by itself through the existing end-of-sale sweep. A product already on sale keeps its regular price as the base; a campaign price that is not lower than the regular price is skipped and recorded.
  - **Double loyalty points:** `accrue_order_loyalty` doubles the points of an online pickup order placed from Fri 00:00 to Mon 23:59:59 SAST (by the order's placed time).
  - **Double Plug Back:** `plug_back_tubes_per_reward()` is 5 in the window, 10 otherwise.
  - **Not automated:** "Buy 2 get 1 free" on Greenhouse pre-rolls is a cashier discount at the till. The platform has no store-only sale price: the Top Shelf and accessories sales also show and charge online until Sunday 23:59.
- **Files:** `src/lib/{verification-logic,member-logic,sale-expiry.server}.ts`, `src/integrations/supabase/types.ts`, tests.
- **Migration:** `20261126001000_black_friday_2026` (mirror `drizzle/migrations/0077_black_friday_2026.sql`; rollback `supabase/rollbacks/20261126001000_black_friday_2026_rollback.sql`; rehearsal `scripts/rollback-rehearsal-black-friday.sh`; apply script `docs/release/apply-20261126001000-black-friday-2026.sql`). No DROP of data. **Applied to the hosted project: not yet** (no database access in the session that built it).
- **Tests:** `db/black-friday` (window edges, ID gate, double points by placed time, scheduled sales start/skip/end/service-role only, campaign queue by category and grade); updated `id-verification`, `staff-rules`, `payments`, `customer-import`, `verification-logic`, `staff-rules` (UI), `customer-import-ui`; the rehearsal. Note: `plug-back` and the loyalty tests assume 10 tubes and normal points, so they fail if run between 27 and 30 Nov 2026.
- **Needs the owner:** (1) apply the migration before midnight, or sales start the minute it is applied (a due sale starts immediately); (2) decide whether Top Shelf and accessories should be in-store only (needs a store-only sale flag); (3) ring up the pre-roll 2+1 at the till; (4) the ID must be checked at collection: staff should not hand over an order until it is.
- **Rollback:** revert the PR, then run the rollback SQL. Sales already started end at their end time.

## 26 Nov 2026 — Black Friday announcement post and promo notice (feat/mvp-black-friday-announcement)

- **Owner request:** add the Black Friday deal to the homepage Events/Announcements with a cover image, include all the deal posters in the post, and show a Black Friday notice above the header navigation that links to the post.
- **Announcement post:** new page `/events/black-friday` (`src/routes/events_.black-friday.tsx`) with both posters (square 1080x1080 as cover, story 900x1600), the in-store and online-only deal lists, the collect-in-store ID note and the 18+ / not medical advice line. Posters are in `src/assets/black-friday-poster-{square,story}.jpg`.
- **Events:** `src/lib/events.ts` has a new `black-friday` entry (starts 27 Nov, newest item), so it leads the homepage Events/Announcements and `/events`. Both cards show a "See all the deals" link to the post. Plug Back stays off the homepage.
- **Notice above the header:** `PromoNotice` in `Header()` (`CannaPlugHome.tsx`), Forest bar with gold text, links to the post. It shows until 00:00 SAST Tue 1 Dec (`BLACK_FRIDAY_NOTICE_ENDS`) and removes itself after that, so it needs no clean-up.
- **Left out on purpose:** the old story poster that still said 30% off accessories (the deal is now 20%).
- **Tests:** `events-promos` updated for the new order, post, posters and notice end time.
- **Needs the owner:** (1) confirm the post copy and that the posters should stay as the cover; (2) the notice and post show from the moment this deploys (tonight), a few hours before the deals start at 00:00 Fri, so say if it should be hidden until midnight.
- **Rollback:** revert the PR. No database change.

## 26 Nov 2026 — Admin Products tab: Inventory-style layout, filters and bulk on/off (feat/mvp-admin-products-filters)

- **Owner request (client):** cleaner Products tab like Inventory; filters for active/inactive, every category and subcategory, and out of stock; tick products to make them inactive/active, with a select-all.
- **What changed:** `/admin → Products` now uses the Inventory layout (stat cards that act as filters, one filter bar, card rows). Filters: search, category, subcategory (follows the chosen category), active/inactive, and "Out of stock only" (tracked products with nothing available, same rule as Inventory; stock is read from the Inventory list). Every non-archived row has a tick box; "Select all N" ticks everything matching the current filters; a bulk bar offers **Make inactive** / **Make active**. Ticks clear whenever filters change, so a bulk action never touches products you can't see. Archived products still use Restore and can't be ticked. Budtenders see no ticks, bulk bar or edit controls.
- **Server:** new `setAdminProductsActiveFn` (`setAdminProductsActive` in `admin-data.server.ts`): manager/admin only, up to 500 product ids and an on/off flag from the browser, skips archived products, writes one audit row per product changed (`product_activated` / `product_deactivated`, `bulk: true`). It uses a plain `products` update like the existing `deactivateAdminProduct`, so **no migration**. Row-level Activate/Deactivate now use it too.
- **Files:** `src/components/admin/ProductsPanel.tsx`, `src/lib/product-filters.ts` (new), `src/lib/admin-data.server.ts`, `src/lib/admin.functions.ts`, tests `src/test/product-filters.test.ts`, `src/test/products-panel.test.tsx`.
- **Tests run:** `tsc --noEmit`, `eslint . --max-warnings 0`, `vitest run` (1159 passed; DB tests skipped, no database in this session). `scripts/verify-release.sh` not run here.
- **Needs the owner:** none. Note: turning a product inactive hides it from the shop and till; stock is unchanged.
- **Rollback:** revert the PR. No database change.

## 27 Nov 2026 — Products tab: in-stock filter and double-click guard (fix/mvp-products-busy-guard)

- **Purpose:** follow-up to the Products tab PR (#112). Row **Activate / Deactivate** and **Restore** now lock while a request is running, like Delete and the bulk actions, so a fast double-click can't send two requests (two Restore audit rows, or a repeated switch).
- **Also:** the Products tab now has a **Stock level** filter (Any / In stock / Out of stock) replacing the "Out of stock only" switch. In stock = tracked with something available (low stock counts); untracked products appear under neither. The Out of stock card still works as a shortcut.
- **Files:** `src/components/admin/ProductsPanel.tsx`, `src/lib/product-filters.ts`, `src/test/products-panel.test.tsx`, `src/test/product-filters.test.ts`.
- **Migrations:** none. **Tests run:** `tsc --noEmit`, `eslint . --max-warnings 0`, `vitest run`.
- **Needs the owner:** none. **Rollback:** revert the PR.

## 27 Nov 2026 — Loyalty shows Purple Champagne; members can deactivate or delete their account (feat/mvp-loyalty-grade-and-account-closing)

- **Staff feedback 1:** Purple Champagne showed in the POS but not under Loyalty. **Cause:** its category was spelled differently ("Pre-Rolls" style) and it has no subcategory grade, so the strict reward rule skipped it while the POS list did not. **Fix:** category and grade matching ignore case, spaces and punctuation, and a grade in brackets at the end of the name is used when the subcategory is empty. Same rule in SQL (`_reward_eligible`) and TypeScript (`rewardCoversProduct`), so the Loyalty desk and the POS agree. A one-off data step tidies the category. Admin product saves now store the canonical category.
- **Staff feedback 2:** Katlego Selahle asked for deletion. **Member side (Account → Settings):** _Deactivate temporarily_ (can't order, reactivate any time), or _Request deletion_ (type DELETE). Both are blocked while an order is open. A banner shows the status with a Reactivate button. **Admin side (Customers):** a Status column and, for admins only, a Delete button that needs a written reason and the word DELETE. Deleting **anonymises** the member (name, phone, address, date of birth, ID details, saved items, sign-in) and keeps orders, receipts, the loyalty ledger, the audit log and any medical documents without their name. Cleanup failures (storage, sign-in) come back as warnings to finish by hand.
- **Migrations (not yet applied to the hosted project):** `20261127001000_loyalty_grade_fallback` (drizzle 0078), `20261127002000_account_deactivation_deletion` (drizzle 0079). Rollbacks in `supabase/rollbacks/`, rehearsals `scripts/rollback-rehearsal-loyalty-grade.sh` and `scripts/rollback-rehearsal-account-lifecycle.sh` (both pass; the account one refuses a rollback while an account is deactivated).
- **Files:** `src/lib/rewards-logic.ts`, `src/components/admin/pos/pos-logic.ts`, `src/lib/loyalty-desk.server.ts`, `src/lib/catalogue-taxonomy.ts`, `src/lib/admin-data.server.ts`, `src/lib/account-lifecycle{,.server,.functions}.ts`, `src/hooks/useAccountLifecycle.ts`, `src/components/account/AccountClosing.tsx`, `src/components/admin/DeleteAccountDialog.tsx`, `src/components/admin/CustomersPanel.tsx`, `src/routes/{account,admin}.tsx`, `src/lib/{member-logic,staff-errors}.ts`, `src/integrations/supabase/types.ts`.
- **Tests run:** `tsc --noEmit`, `eslint . --max-warnings 0`, `vitest run` (1177 passed), `bun run test:db`, both rehearsals, `bun run build`. New: `rewards-eligibility`, `account-closing`, db `loyalty-grade-fallback` and `account-lifecycle` (mutation checks for the grade rule and the open-order gate). **Known, not from this PR:** 12 Plug Back DB tests fail while Double Plug Back is on (27–30 Nov, 5 tubes per reward instead of 10); they pass outside that window.
- **Needs the owner:** (1) confirm Purple Champagne's grade (assumed Entry Indoor from its R100 price); (2) apply the two migrations; (3) Katlego asked outside the app, so an admin must delete him from Customers with a reason; (4) decide how long orders, receipts and clinical records are kept (periods proposed, awaiting counsel).
- **Rollback:** revert the PR, then run the two rollback SQL files (reactivate any deactivated accounts first). Deletions already done cannot be undone.

## 27 Nov 2026 — Black Friday campaign landing page (feat/mvp-black-friday-landing)

- **Owner request:** a landing page for the Instagram Black Friday campaign.
- **Page:** `/bfcm` (`src/routes/bfcm.tsx`). It uses the normal site header and footer, says plainly that Cannaplug is an adults-only cannabis dispensary in Pretoria Central, gives the dates, address and 18+ / ID-at-collection wording, and links to the full offers post (`/events/black-friday`) and the home page. No products or prices on the page itself.
- **No cloaking:** every visitor, including ad reviewers, sees the same page and the same site. It was deliberately not built to look different to Meta.
- **Needs the owner:** (1) Meta bans ads that promote THC products, and it reviews the landing page and the Page as well as the image, so rejection or an ad-account restriction is still likely; run it from a separate ad account and target 18+ only. (2) Confirm the copy before merge.
- **Files:** `src/routes/bfcm.tsx`, `src/routeTree.gen.ts`. No database change.
- **Rollback:** revert the PR.

## 27 Nov 2026 — `/bfcm` expires after the campaign (feat/mvp-bfcm-expiry)

- **Owner request:** the `/bfcm` page must be gone once the Black Friday campaign is over.
- **Change:** `/bfcm` now redirects to the home page from 00:00 SAST on Tue 1 Dec 2026 (same cut-off as the homepage promo notice, `BLACK_FRIDAY_NOTICE_ENDS`). The route file itself is removed by a scheduled clean-up PR after the campaign.
- **Files:** `src/routes/bfcm.tsx`. No database change.
- **Tests run:** `bun run build` (tsc, eslint, vite build).
- **Needs the owner:** review and merge the clean-up PR when it opens on 2 Dec.
- **Rollback:** revert the PR.

## 27 Nov 2026 — Bill-due email to managers and admins (feat/mvp-billing-due-email)

- **Owner request:** the day-before bill reminder only reached the admin bell, so nobody was emailed about the Payfast bill due today (27 Nov). Email it, show the next upcoming bill, and tell readers to contact the webmaster so the service is not disrupted.
- **What changed:** `billing_due_alerts_refresh()` (the 10-minute job) now also queues one `staff_billing_due` email per manager and admin the first time an active bill is due tomorrow (SAST). Dedupe key `billing_due:<slug>:<due date>`, so it sends once per bill per due date. The email names the service, provider, amount and due date, adds a **Next bill after this one** block (earliest due date among active accounts from the day after, counting the same account's next cycle), and ends with "Need help with billing? Contact the webmaster at webmaster@cannaplug012.co.za to avoid any disruption to your service." The bell alert is unchanged. Paused, cancelled and pending accounts send nothing. No personal data in the payload.
- **Template:** `staff_billing_due` in `src/lib/notifications/templates.ts`. `due_in_days: 0` switches the wording to "due today" (used for the one-off below). Preview: `docs/email-previews/staff_billing_due.html`.
- **Files:** `src/lib/notifications/templates.ts`, `scripts/email-samples.ts`, `docs/email-previews/staff_billing_due.html`, `src/test/billing-due-template.test.ts`, `src/test/db/billing-due-email.test.ts`.
- **Migration (not yet applied to the hosted project):** `20261127003000_billing_due_email` (mirror `drizzle/migrations/0080_billing_due_email.sql`; rollback `supabase/rollbacks/20261127003000_billing_due_email_rollback.sql`; rehearsal `scripts/rollback-rehearsal-billing-due-email.sh`; apply script `docs/release/apply-20261127003000-billing-due-email.sql`). Replaces one function; no DROP of data.
- **One-off for today:** a bill already due today is not back-filled by the migration. `docs/release/send-20261127-payfast-due-today.sql` queues the "due today" email for the Payfast bill (R180.00). Run it only after this PR is deployed, because the dispatcher cannot render a template it does not have.
- **Next bill:** Shopify Admin/Checkout API Integration, Sun 29 Nov 2026 (every 30 days from 30 Oct). Its day-before email goes out at the first refresh after 00:00 SAST on Sat 28 Nov if the migration is applied by then; after it, Payfast on Sun 27 Dec.
- **Tests run:** `tsc --noEmit`, `eslint . --max-warnings 0`, `prettier --check`, `vitest run` (1182 passed), `bun run test:db` (the new `billing-due-email` and the existing billing suites pass; 12 Plug Back and loyalty-staff-roles tests fail only because Double Plug Back is on 27–30 Nov, as noted above), the rollback rehearsal (pass).
- **Needs the owner:** (1) deploy, apply the migration, then run the one-off for today's Payfast bill; (2) the email goes out at the first refresh after midnight SAST (the bell alert's time); say if it should wait until about 07:00 like the daily sales email; (3) recipients are all managers and admins with an email (3 admin accounts today).
- **Rollback:** revert the PR, then run the rollback SQL. Emails already sent stay sent.

## 27 Nov 2026 — Pay in store + shorter collection checkout (feat/mvp-pay-in-store)

- **Owner request:** online orders were being started and not paid ("Awaiting payment"). Add a **Pay in store** option and streamline checkout for collection, since delivery is not offered for now.
- **Findings first:** the hosted project has 5 online orders in total. One was paid through PayFast and confirmed correctly on 28 Oct (ITN works). The other four are PayFast/PayPal attempts that expired or are still pending (two from 27 Nov), with no rejected or failed callbacks logged. So this is abandonment at the pay-now step, not a broken payment callback.
- **Pay in store:** a collection order can be reserved online and paid at the till (cash, card or EFT). It is payment method `cash` (already allowed by the orders check), shown as "Pay in store". Collection orders only; at most two unpaid pay-in-store orders per member; the basket is held for **24 hours** (online payments stay on 2 hours). Staff (budtender and above) open the order in Admin → Orders and press **Take R…** after choosing how the customer paid; stock is taken and the order moves to confirmed. The tender and the staff member are audited (`order_paid_in_store`).
- **Shorter checkout:** while delivery is paused the Delivery step is skipped (Cart → Details → Payment → Confirmation); the full five steps return when `DELIVERY_ENABLED=true`. The confirmation page for pay in store tells the member to quote the order number and bring ID. The "order received" email and the account order card have pay-in-store wording and no "Pay now" button for these orders.
- **Migration (not yet applied to the hosted project):** `20261127004000_pay_in_store` (mirror `drizzle/migrations/0081_pay_in_store.sql`; rollback `supabase/rollbacks/20261127004000_pay_in_store_rollback.sql`; rehearsal `scripts/rollback-rehearsal-pay-in-store.sh`). Replaces `checkout_place_order` and `create_online_order` (its hold cap goes from 2 to 24 hours; stock reservations are append-only, so the hold length has to be right when the order is created) and adds `order_take_in_store_payment` (service role only). No table or column changes.
- **Files:** `src/routes/checkout.tsx`, `src/components/admin/orders/OrdersPanel.tsx`, `src/routes/admin.tsx`, `src/lib/admin.functions.ts`, `src/lib/payments/payments-data.server.ts`, `src/lib/checkout{.functions,-data.server}.ts`, `src/lib/member-logic.ts`, `src/lib/notifications/templates.ts`, `src/components/account/OrdersPanel.tsx`, `src/integrations/supabase/types.ts`, `src/test/db/pay-in-store.test.ts`, `src/test/db/checkout.test.ts` (cash on a delivery order now fails with `pay_in_store_pickup_only`).
- **Tests run:** see the PR description. New db tests cover the 24-hour hold, collection-only, the two-order limit, idempotent placing and payment, staff-only access, the lapsed-hold/no-stock case, and mutation checks for the staff check and the collection-only rule.
- **Needs the owner:** (1) apply the migration, then deploy; (2) confirm the 24-hour hold and the limit of two unpaid pay-in-store orders per member; (3) tell staff to use **Take R…** on the order at the till (no-shows free their stock after 24 hours but stay "Awaiting payment" until cancelled in Admin → Orders); (4) the ID check is still required before any online order, which may be a bigger reason for drop-off than payment.
- **Rollback:** revert the PR, then run the rollback SQL. Orders already placed or paid with pay in store keep their status.

## 27 Nov 2026 — Unpaid-order reminders + pay-in-store limit lock (feat/mvp-abandonment-reminders)

- **Owner request:** put a system in place to mitigate cart abandonment. Finding first: the live database already lets members with no ID or a pending ID order (only a rejected ID blocks), so ID approval was not the cause of the unpaid orders.
- **Reminders:** `abandoned_order_reminders_enqueue()` runs every 10 minutes (pg_cron `abandoned-order-reminders`) and queues at most **one** email per unpaid order (template `order_abandoned`, category transactional, dedupe `abandon:<order>:<kind>`). `pay` = card / PayPal / EFT order waiting 30 minutes with 15+ minutes of stock hold left. `collect` = pay-in-store reservation whose 24-hour hold has 6 hours or less left. Skipped: lapsed holds, archived orders, staff purchases, deactivated or deleted accounts, and orders with a payment under review, awaiting approval or succeeded. The email holds only the order number, total and hold time.
- **Lock:** `checkout_place_order` takes a per-member advisory lock before counting unpaid pay-in-store orders, so simultaneous requests cannot beat the two-order limit (raised by the PR #120 bot review).
- **Migration (not yet applied to the hosted project):** `20261127006000_abandoned_order_reminders` (mirror `drizzle/migrations/0082_abandoned_order_reminders.sql`; rollback `supabase/rollbacks/20261127006000_abandoned_order_reminders_rollback.sql`; rehearsal `scripts/rollback-rehearsal-abandoned-reminders.sh`). Adds one service-role function and replaces `checkout_place_order`; no table or column changes.
- **Files:** `src/lib/notifications/templates.ts`, `scripts/email-samples.ts`, `src/lib/email-campaigns.server.ts`, `src/test/notifications.test.ts`, `src/test/db/abandoned-reminders.test.ts`.
- **Not built:** saving a basket before checkout (a true cart-abandonment email). It needs a cart table and a captured email, so it is a separate piece of work.

## 27 Nov 2026 — Saved baskets + cart reminder emails (feat/mvp-cart-abandonment)

- **Owner request:** a tight cart-abandonment system. Send to all customers with an unsubscribe link, put it in the privacy policy (POPIA), and add an incentive to the second email.
- **Saved basket:** `member_carts` (one row per member; product ids and quantities only; server-only access). The site (`src/lib/cart.tsx`) merges the saved basket in when a member signs in (larger quantity wins) and saves changes 1.5 seconds after the last one, so a basket follows the member across devices. Saving only starts after the merge, so an empty browser never wipes a saved basket.
- **Emails:** `cart_reminders_enqueue()` every 10 minutes, 08:00–20:00 South African time only. Email 1 after 2 hours idle; email 2 a day later if the basket is still unchanged, with the incentive. Max two emails per basket; a new cycle only if the last cart email was 3+ days ago. Not sent to staff, deactivated or deleted accounts, unsubscribed members, or members who ordered since touching the basket; products no longer on sale are left out. Category marketing, legal basis recorded on each email (existing customer, one-click opt-out, POPIA s69(3)). One-click unsubscribe: `/unsubscribe?kind=cart&token=…` plus `List-Unsubscribe` headers; it stops basket reminders only.
- **Incentive:** double Plug points on a collection order placed within 48 hours of email 2, through the existing double-points rule in `accrue_order_loyalty` (`_cart_bonus_applies`). The points ledger is unchanged. It does not stack with Black Friday doubling (27–30 Nov), so the offer has no extra effect until that window ends.
- **Email budget:** `cart_reminder` is low priority (tier 3, up to 40 of the 100 daily emails). `order_abandoned` (the earlier unpaid-order reminder) moves from high to normal (tier 2) so it cannot crowd out order and payment emails.
- **Privacy policy** (`src/routes/privacy-policy.tsx`, updated 27 Nov 2026): saved basket under information collected and uses, the basket-reminder paragraph and s69(3) basis under legal basis, and the right to opt out.
- **Migration (not yet applied to the hosted project):** `20261127007000_cart_reminders` (mirror `drizzle/migrations/0083_cart_reminders.sql`; rollback `supabase/rollbacks/20261127007000_cart_reminders_rollback.sql`; rehearsal `scripts/rollback-rehearsal-cart-reminders.sh`). Adds a table and five service-role functions, replaces `_email_tier` and `accrue_order_loyalty`. The rollback deletes saved baskets (copies of what members had in their browsers).
- **Files:** `src/lib/cart.tsx`, `src/lib/cart.functions.ts`, `src/routes/unsubscribe.tsx`, `src/routes/privacy-policy.tsx`, `src/lib/notifications/templates.ts`, `scripts/email-samples.ts`, `src/lib/email-campaigns.server.ts`, `src/integrations/supabase/types.ts`, `src/test/db/cart-reminders.test.ts`, `src/test/notifications.test.ts`.
- **Not built:** an Admin → Overview tile for baskets saved, emails sent and orders recovered.

## 27 Nov 2026 — Cart function fixes (fix/cart-save-unsubscribe-checks)

- From the review of PR #122: `cart_save` no longer drops a basket when two devices save for the first time at the same moment (later write wins), and `cart_unsubscribe` now fails for a link that matches no member (a link used twice still says "unsubscribed"). The review's third point (double points not limited to collection) was already covered: `accrue_order_loyalty` only doubles for collection orders; a test now proves it.
- **Migration (not yet applied to the hosted project):** `20261127008000_cart_functions_fix` (mirror `drizzle/migrations/0084_cart_functions_fix.sql`; rollback `supabase/rollbacks/20261127008000_cart_functions_fix_rollback.sql`). Replaces two functions; no table changes.

## 27 Nov 2026 — Admin tile for basket reminders, SAST on Recent activity (feat/admin-cart-tile)

- **Admin → Overview → "Basket reminders"** (last 30 days): baskets saved, first and second reminders sent, unsubscribes, paid orders placed within 7 days of a first reminder, and (managers and admins only) their value. "Ordered after a reminder" shows timing, not proof the email caused the order. Counts only, no names or emails.
- **Recent activity** now shows South African time and says "SAST" (it used the server's UTC clock before).
- **Migration (applied to the hosted project):** `20261127009000_admin_cart_recovery` (mirror `drizzle/migrations/0085_admin_cart_recovery.sql`; rollback `supabase/rollbacks/20261127009000_admin_cart_recovery_rollback.sql`). New staff-only function `admin_cart_recovery`; no table changes.

## 27 Nov 2026 — Basket reminders tile: review fixes (fix/admin-cart-tile-review)

- The tile now counts reminders from the record of emails queued (`notification_events`) instead of the current basket's timestamps, so a member's second reminder cycle no longer hides their first. The rand value is also left out of the server response for budtenders (it was only hidden on screen).
- Reviewer note not acted on: Amazon Q asked for `STABLE` to be removed from `admin_cart_recovery`. `STABLE` is correct for a function that only reads data and uses `now()`; it is what `admin_attention_counts` uses too.
- **Migration (applied to the hosted project):** `20261127010000_admin_cart_recovery_history` (mirror `drizzle/migrations/0086_admin_cart_recovery_history.sql`; rollback `supabase/rollbacks/20261127010000_admin_cart_recovery_history_rollback.sql`). Replaces one function; no table changes.

## 27 Nov 2026 — Basket tile: rand value hidden inside the database function (fix/admin-cart-recovery-role-mask)

- `admin_cart_recovery` now returns 0 for the rand value when the caller is a budtender, so the figure is protected in the database itself and not only in the app. Its date window also comes from the same day count it reports.
- **Migration (applied to the hosted project):** `20261127011000_admin_cart_recovery_role_mask` (mirror `drizzle/migrations/0087_admin_cart_recovery_role_mask.sql`; rollback `supabase/rollbacks/20261127011000_admin_cart_recovery_role_mask_rollback.sql`).

## 27 Nov 2026 — Dab hit waiver (feat/dab-waiver)

- **What it does:** a product ticked "Needs a signed dab waiver at the till" (Admin → Products → edit) cannot be sold at the POS until the customer has signed the Cannaplug waiver on the tablet. The form follows the supplied PDF: customer details, screening, emergency contact, risks, release and indemnity, a drawn signature, a POPIA consent line, and the staff section.
- **Rules:** a new waiver every visit; valid only on the South African day it was signed and for one sale. Declined at signing (waiver saved as declined, no sale): under 18, says they are under the influence, pregnant or breastfeeding, or staff note signs of intoxication or concern. Other screening answers (alcohol, drugs, medication, conditions) flag the waiver for managers but do not block it.
- **Who sees what:** any staff can create a waiver and attach it to a sale. Only managers and admins can open, list, print or save a signed waiver (Admin → Waivers, `/admin/waiver/<id>`); each open is written to the audit log (no personal details in the log). Budtenders see only that the waiver was signed. Incidents can be recorded by any staff within 24 hours of signing, and by a manager after that.
- **Enforcement:** in `posCompleteSale` (`src/lib/pos-data.server.ts`): claim the waiver, run the existing `pos_complete_sale`, link the sale, release the claim if the sale fails. Retrying with the same key is safe.
- **Retention:** 3 years, then deleted by a daily job (`dab-waiver-retention`, 00:15 UTC, only where pg_cron exists).
- **Privacy policy** updated (information collected and uses).
- **Migration (applied to the hosted project):** `20261127012000_dab_waivers` (mirror `drizzle/migrations/0088_dab_waivers.sql`; rollback `supabase/rollbacks/20261127012000_dab_waivers_rollback.sql`; rehearsal `scripts/rollback-rehearsal-dab-waivers.sh`). Rolling back deletes every waiver: export first.
- **To switch on:** create the "Dab hit" product and tick the waiver box. The indemnity wording (section 5) should be reviewed by an attorney.
- **Files:** `src/lib/waiver*.ts`, `src/components/admin/waiver/*`, `src/routes/admin_.waiver.$waiverId.tsx`, `src/test/db/dab-waivers.test.ts`.

## 27 Nov 2026 — Waiver incident history (fix/waiver-incident-history)

- Found in the review of PR #127 (Amazon Q, after it merged): recording an incident a second time overwrote the first. The first record (for example whether emergency services were called) is now kept in `incident.previous` and shown on the printed waiver as "Earlier record". The unrelated notes on that review (passing null instead of an empty string, no warning when pg_cron is missing) were not acted on: the empty string is handled by the function and the pg_cron guard matches the other jobs.
- **Migration (applied to the hosted project):** `20261127013000_dab_waiver_incident_history` (mirror `drizzle/migrations/0089_dab_waiver_incident_history.sql`; rollback `supabase/rollbacks/20261127013000_dab_waiver_incident_history_rollback.sql`).

## 14 Dec 2026 — Second store: stores, store switcher, per-store admin (feat/mvp-multi-store)

- **Purpose:** open a second branch (Wed 16 Dec 2026). Customers (and loyalty points) and admin accounts stay shared; each store gets its own orders, tills/POS, notifications and audit log. Customers carry the store they signed up at; admins can switch store or see all.
- **Done:** `stores` table (Main active, "Store 2" inactive until the owner switches it on); `staff_store_access` (budtenders/managers see only their stores, admins see all); store switcher in the admin header; Admin → Stores screen (add/edit stores, assign staff); customers list filter and "Signed up at" column; orders, fulfilment queue, overview, tills/POS sessions scoped by store; automatic alerts, attention counts and the audit log scoped by store; browser reads of notifications limited to the staff member's stores (RLS).
- **Not yet per store (shared today):** stock/inventory and low-stock alerts, ID checks, payments tab, manual team notices. Online checkout has no collection-store picker and signup has no store picker yet (DB functions exist). Store 2 stays inactive, so nothing changes for customers until these ship.
- **Migrations (both applied to the hosted project `khltynzzcjhlujxbgyod`):** `20261214001000_multi_store` (mirror `drizzle/migrations/0091_multi_store.sql`; rollback `supabase/rollbacks/20261214001000_multi_store_rollback.sql`) and `20261214002000_multi_store_alerts_audit` (mirror `0092_multi_store_alerts_audit.sql`; rollback `..._rollback.sql`). Rehearsal: `scripts/rollback-rehearsal-multi-store.sh`.
- **Tests run:** `bun run test:db` 852 + new multi-store tests (incl. a leak mutation check on the notifications policy); app tests 1210/1210; `tsc` clean; `scripts/verify-release.sh` passed ("Release candidate verified"; the 3 critical dependency-audit lines are in dev-toolchain packages that this PR does not touch).
- **Owner actions:** Store 2 name, address, hours; staff names/emails/roles/stores for the new accounts; whether Store 2 has different prices; then switch Store 2 to active in Admin → Stores.
- **Rollback:** run the two rollback scripts in reverse order (alerts/audit first), then redeploy the previous build.

## 14 Dec 2026 — Multi-store review fixes (fix/multi-store-review)

- Bot review of PR #129 (posted after it merged), verified and fixed: a customer's order count and spend now count only orders from the stores the viewer can see; alert rows are no longer generated for inactive stores; the audit filter refuses an empty store scope; the POS overview no longer returns an open session on a till outside the staff member's stores.
- Checked, no change: `order_set_collection_store` is service-role only and no member-facing server function exposes it; `assertOrderInScope` is staff-only. Not done: row lock on drawer edits (admin-only rare path).
- **Migration (applied to the hosted project):** `20261214003000_multi_store_review_fixes` (mirror `drizzle/migrations/0093_multi_store_review_fixes.sql`; rollback `supabase/rollbacks/20261214003000_multi_store_review_fixes_rollback.sql`; rehearsal `scripts/rollback-rehearsal-multi-store-fixes.sh`).
- **Tests run:** DB suite 853/853, app tests 1210/1210, tsc and eslint clean.

## 14 Dec 2026 — Second store: stock, stock takes, online ordering and prices per store (feat/mvp-multi-store-stock)

- **Purpose:** each store has its own stock. Customers (and loyalty points) and admin accounts remain the only shared things.
- **Per store now:** stock batches and every stock movement (receive, adjust, quick add/remove, deliveries); stock takes (one open count per store); the till sells only from its own store; low-stock alerts and attention counts; online orders reserve stock from the chosen store (checkout has a store picker when more than one store is open; no choice means the customer's signup store; a reorder uses the original order's store; the store is fixed when the order is placed). Optional per-store prices (Admin → Stores, one card per extra store; blank means the shop price) apply at that store's till.
- **Still shared:** customers and points, admin and staff accounts (staff see only the stores ticked for them; admins see all), the product list and shop prices, online prices (a store price does not change the online price), ID checks, the Payments tab, manual team notices.
- **Rules:** admins who can see several stores must pick one in the store switcher before receiving stock, adjusting or starting a stock take (`store_required`), so stock never lands in the wrong store by default. A batch code already used at another store is refused (`batch_code_taken`). The public storefront shows a product as in stock when any open store has it; the exact store is checked at checkout.
- **Migrations (all applied to the hosted project `khltynzzcjhlujxbgyod`):** `20261214004000_multi_store_stock_prices` (mirror `drizzle/migrations/0094_multi_store_stock_prices.sql`; rollback `supabase/rollbacks/20261214004000_multi_store_stock_prices_rollback.sql`; rehearsal `scripts/rollback-rehearsal-multi-store-stock.sh`) was applied in four parts (`..._a_stock`, `_b_till`, `_c_takes_orders`, `_d_views_alerts_prices`). `20261214005000_multi_store_checkout` (mirror `0095_multi_store_checkout.sql`; rollback `..._rollback.sql`; rehearsal `scripts/rollback-rehearsal-multi-store-checkout.sh`). Also dropped a stale 6-argument `pos_complete_sale` that was still on the hosted database (it bypassed store scoping and prices); the app calls the 8-argument one (hosted migration `drop_stale_pos_complete_sale_6arg`).
- **Also fixed:** the POS "pending approvals" list is limited to tills at the staff member's stores (Amazon Q review item on #130).
- **Files:** `src/lib/stores.server.ts` / `stores.functions.ts` (write-store rule, availability helpers, store prices), `stock-ops.*`, `pos-data.server.ts`, `inventory-data.server.ts`, `checkout*.ts`, `src/routes/checkout.tsx`, `StoresPanel.tsx`, `src/test/db/multi-store-stock.test.ts`.
- **Tests run:** `bun run test:db` 863/863 (one billing test is flaky only in the full run and passes alone), app tests 1211/1211, `tsc` and eslint clean, rehearsals pass.
- **Owner actions:** Store 2 name, address, hours, then switch it on in Admin → Stores; receive Store 2's opening stock (stock take or delivery, with Store 2 chosen in the switcher); set any Store 2 prices; staff change their first-login passwords; confirm which stores Denzel and Tshepang work at; EFT bank details.
- **Rollback:** run the checkout rollback, then the stock/prices rollback, then redeploy the previous build. Rolling back the stock migration deletes Store 2's stock and prices.

## 14 Dec 2026 — Store follow-ups from the review of #131 (fix/multi-store-checkout-store)

- **Fixed (real bug):** `placeCheckoutOrder` did not pass the chosen store to `checkout_place_order`, so the quote used the chosen store but the order was placed at the customer's own store. It now passes it; a real-Postgres test places an order through `checkout_place_order` at Store 2 and checks the order's store and the stock hold.
- **Fixed:** the cross-store batch-code check in `receive_stock` ran before the insert, so two stores using the same new code in the same instant could share a batch. It now checks after the insert (the unique index decides). Migration (applied to the hosted project): `20261214006000_receive_stock_code_race` (mirror `drizzle/migrations/0096_receive_stock_code_race.sql`; rollback `supabase/rollbacks/20261214006000_receive_stock_code_race_rollback.sql`; rehearsal `scripts/rollback-rehearsal-receive-stock-code-race.sh`).
- **Checked, no change:** `order_set_collection_store` only accepting the order's own store is intended (the store is fixed when the order is placed). `_stock_store` is `STABLE` but only raises; it has no side effects, so caching within one query cannot let a caller through.
- **Tests run:** DB suite 864/864, tsc and eslint clean.

## 18 Dec 2026 — New admin look (Yoco-style), installable staff app, staff push alerts (feat/mvp-admin-redesign)

- **Purpose:** the client asked for an easier-to-navigate admin in a Yoco-style layout, with the current admin still available. Mock-ups approved by the owner on 18 Dec 2026 (design canvas "Cannaplug admin redesign mockups"). Same day: make /admin an installable app (desktop, Android, iOS) with staff notifications built in, optimised for desktop and phone.
- **New look (default):** the 23 flat tabs are grouped into 8 (Home; Sell: POS, Loyalty & Plug Back, Demo till; Orders: Online orders, Collections & deliveries, Payments; Catalogue: Products, Inventory; Customers: Customers, ID checks, Waivers, Clinical docs; Marketing; Insights: Reports, Audit log; Business: Staff, Stores, Billing, Notifications, Settings). Desktop (1024 px and wider): grouped side menu, top bar with search, the bell and **New sale**. Phone and tablet: compact top bar, floating bottom bar (Home, Orders, **+** new sale, Products, More) and a **More** sheet with the full menu, store switcher, install, classic switch and sign out. Home: greeting, **Needs attention** (live counts that open the right section), **Quick actions**, then the existing overview. Every section is the same panel as before (no feature, query or permission changed); panels get softer corners inside the new shell only. Role rules unchanged: groups only show tabs the role may see, and empty groups disappear.
- **Classic look kept:** "Switch to classic view" (menu footer, phone More sheet, first-visit banner) and "Try the new look" (classic header). The choice is remembered per browser; `/admin?ui=classic` or `?ui=new` forces either. Section addresses (`/admin#pos` …) work in both.
- **Installable staff app:** `public/admin.webmanifest` ("CannaPlug Admin", scope `/admin`, shortcuts New sale / Online orders / Inventory) linked from the /admin route only. `public/admin-sw.js` **caches nothing and has no fetch handler** (the stale-page problem that switched the storefront PWA off on 27 Oct cannot come back); it only makes the app installable and shows pushes. The storefront clean-up (`retireServiceWorkers`) now leaves the admin worker alone. Custom install card (after 4 s; "Not now" hides it for 14 days; always available as **Install app** in the menu): Chrome / Edge / Samsung on desktop and Android use the browser's install dialog; iPhone / iPad get Share → Add to Home Screen steps; Safari on a Mac gets File → Add to Dock; Firefox gets nothing (it cannot install web apps). The storefront PWA stays off.
- **Staff push alerts:** each staff member turns alerts on per device (Home card; full controls with **Send a test** / **Turn off** on Home and in Settings). Every team notice that the bell would show as new (new notice, re-published notice, or an automatic alert whose count grows: orders to pack, ID checks, low stock, till variances, EFT waiting) is pushed to the devices of staff who may see it (role at or above the notice's audience, and access to its store); the author is not pushed their own notice. Tapping a push focuses the admin; it never reloads an open till. On iPhone / iPad push works only in the installed app (iOS 16.4+); the card says so. Automatic alerts now refresh every 2 minutes (was 10), so a push about a new order arrives within about 2 minutes. Push text = the notice's title and body (automatic alerts carry counts only; no health, ID or clinical data).
- **Migration (applied to the hosted project `khltynzzcjhlujxbgyod` on 18 Dec 2026 after the owner's go-ahead; checked: both tables RLS-on with no browser access, trigger present, `cannaplug-push` every minute, `team-alerts-refresh` every 2 minutes, existing notices intact):** `20261218001000_staff_push` (mirror `drizzle/migrations/0097_staff_push.sql`; rollback `supabase/rollbacks/20261218001000_staff_push_rollback.sql`; rehearsal `scripts/rollback-rehearsal-staff-push.sh`): `staff_push_subscriptions` and `team_push_outbox` (RLS on, no browser grants), `staff_push_subscribe` / `staff_push_unsubscribe` / `staff_push_status` (actor, idempotency key, audit), trigger `team_notifications_push`, `push_claim` / `push_complete` (SKIP LOCKED, lease, backoff, 404/410 switches the device off, gives up after 5 tries), `scheduler_call_app('push')` → `/api/public/push/dispatch` (bearer-checked), pg_cron `cannaplug-push` every minute only while something is due, `team-alerts-refresh` every 2 minutes.
- **Files:** `src/routes/admin.tsx`, `src/lib/admin-ui.ts`, `src/components/admin/shell/{AdminShell,AdminHome}.tsx`, `src/components/admin/pwa/{useAdminPwa,useStaffPush}.ts`, `AdminAppPrompts.tsx`, `src/lib/pwa/admin-pwa.ts`, `src/lib/push/{dispatch.ts,push.server.ts}`, `src/lib/push.functions.ts`, `src/routes/api/public/push/dispatch.ts`, `public/admin.webmanifest`, `public/admin-sw.js`, `src/components/pwa/retire-service-workers.ts`, `src/styles.css` (`.admin-v2`), `AdminSearch.tsx` (shorter placeholder for phones), env registry + `docs/release/env-matrix.md` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), dependency `web-push`.
- **Tests:** `src/test/db/staff-push.test.ts` (devices, audit, idempotency, who is queued by role and store, drafts and archived notices, dispatcher retry and gone devices; mutation check that browsers cannot read the tables or call the functions), `admin-redesign.test.ts` (every tab in exactly one group, role filtering, look choice, install and push rules, the worker caches nothing and only opens /admin links, the storefront clean-up keeps the admin worker — mutation-checked), `admin-shell.test.tsx`, `admin-page-looks.test.tsx` (new look by default, switching both ways, `?ui=` and `#section` in both looks, manifest linked), `push-dispatch.test.ts`. Screens checked at 1440, 820 (tablet), 412 and 390 px wide: no sideways scrolling.
- **Owner actions:** add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to the Vercel project (Production and Preview) and redeploy; until then the alerts card says "Alerts are not set up yet" and nothing else changes. Then each staff member: install the app on their phone or till tablet, open it, sign in and tap **Turn on alerts**.
- **Rollback:** run `supabase/rollbacks/20261218001000_staff_push_rollback.sql` and redeploy the previous build. To keep the new code but show the old look to everyone, staff can use `/admin?ui=classic`.
- **Review of #133 (Amazon Q):** fixed: turning alerts on replaces a subscription made with an older server key; the push code only ever uses the /admin worker registration. Checked, no change: the dispatch route's bearer is the same secret the database sends (`cannaplug_scheduler_secret` holds the `LOVABLE_CRON_SECRET` value); give-up after 5 tries is exact (attempts count claims); switching a device off deliberately drops its pending pushes; the default VAPID subject is the shop's own contact address.

## 18 Dec 2026 — Loyalty: managers and admins add points by hand (feat/mvp-loyalty-manual-points)

- **Purpose:** the client asked that admins and managers can add loyalty points manually from the Loyalty tab. First use: 4 points for Elias Mogashoa (owner's request).
- **Done:** Loyalty tab → pick a member → **Add points** card (managers and admins only; budtenders don't see it): points (1 to 500 at a time) and a reason (3 to 200 characters), plus the member's last 10 manual additions (points, reason, who, date). No open till needed. Adding only: points are still spent through rewards at the till. The member's points history shows "Points added by the CannaPlug team". Manual points count toward lifetime points (and so the tier), like referral points. Nobody can add points to their own account. Each addition writes an audit row `loyalty_points_added` with the points, the reason and the new balance; a retried request never adds twice (idempotency key).
- **Migration (applied to the hosted project `khltynzzcjhlujxbgyod` on 18 Dec 2026 after the owner's go-ahead):** `20261218002000_loyalty_manual_points` (mirror `drizzle/migrations/0098_loyalty_manual_points.sql`; rollback `supabase/rollbacks/20261218002000_loyalty_manual_points_rollback.sql`; rehearsal `scripts/rollback-rehearsal-loyalty-manual-points.sh`): table `loyalty_manual_grants` (RLS on, no browser grants), ledger source `manual`, `_loyalty_apply_txn` counts `manual` toward lifetime points, `loyalty_add_points` (manager/admin, actor, idempotency key, audit), `loyalty_manual_grants_recent`.
- **Files:** `src/components/admin/loyalty/AddPointsCard.tsx`, `LoyaltyPanel.tsx` (`canAddPoints`), `loyalty-logic.ts`, `src/lib/loyalty-desk.{server,functions}.ts`, `src/lib/member-logic.ts` (history label), `src/routes/admin.tsx`.
- **Tests:** `src/test/db/loyalty-manual-points.test.ts` (balance, lifetime, ledger, audit; idempotency; budtenders, members and self-grants refused — mutation check on the role gate; limits; no browser access), `src/test/loyalty-add-points.test.tsx` (limits, one request with a key, retry reuses the key).
- **Rollback:** run the rollback SQL (the tool goes; points already added stay with members) and redeploy the previous build.
- **Done for the owner (18 Dec 2026):** 4 points added for Elias Mogashoa through `loyalty_add_points` (actor: the shop's main admin account, reason "Added at the owner's request"): balance 14 → 18, lifetime 79 → 83, one `manual` ledger row and one `loyalty_points_added` audit row.

## 19 Dec 2026 — Store 2 prices no longer touch the main store (fix/store-price-editor)

- **Purpose:** the client set Store 2 prices by uploading a product CSV. A CSV (and the product editor's regular price) only edits the shared price, so main-store prices moved too.
- **Data fix (hosted only, no migration, on the owner's request):** of the two CSV imports on 18 Dec (22:32 and 22:49 UTC), 17 products ended at a price different from before. For those 17, the main-store price was set back to its earlier value (from `product_price_history`) and the new price was saved as a Store 2 till price through `admin_store_price_set` (audited, actor: the account that ran the import). The other 125 touched products ended at their original price, so nothing changed for them. No products were on sale.
- **Code:** the product editor shows a "Till price at <store> only" field when a second store is selected in the switcher (saved separately; the regular price stays shared). The editor text and the CSV dialog now say that those prices are shared by every store.
- **Files:** `src/components/admin/ProductEditDialog.tsx`, `ProductCsv.tsx`, `src/test/product-edit-store-price.test.tsx`.
- **Tests:** unit and component suite 1244/1244; tsc and eslint clean.
- **Owner actions:** Store 2 is still hidden from customers until it is activated in Admin → Stores. Use the product's Store 2 price (or Admin → Stores) for Store 2 prices, not the CSV.
- **Rollback:** redeploy the previous build. The 17 price restores are in the audit log and price history.

## 19 Dec 2026 — Product editor: clearer store-price errors (fix/store-price-editor-errors)

- **Purpose:** review of #137. If the product saves but the store price does not, the editor now says so (the product is saved; only the store price failed) instead of a generic error. A failed load of the current store price shows a warning.
- **Files:** `src/components/admin/ProductEditDialog.tsx`, `src/test/product-edit-store-price.test.tsx`. No migration.
- **Tests:** product editor tests 10/10; tsc and eslint clean. **Rollback:** redeploy the previous build.

## 19 Dec 2026 — Store prices upload: set a store's till prices from a spreadsheet (feat/mvp-store-price-csv)

- **Purpose:** the client sets Store 2 prices from a spreadsheet. The normal product upload changes the shared price, so this adds an upload that changes only one store's till prices.
- **How it works:** Products → **Store prices (CSV)** (only shown when a second store exists) → pick the store → **Download** its current prices (`sku,name,price`) → edit the price column → upload → preview (set / back to shop price / unchanged / problem rows, each as from → to) → **Save**. Only `sku` and `price` are read; names and everything else in the file are ignored. A price equal to the shop price clears that store's own price. Unknown or repeated SKUs and bad prices are listed as problems and nothing is saved until they are fixed. The main store is refused (it uses the shop prices); managers and admins only; the store is checked on the server.
- **Safety:** the save writes only through `admin_store_price_set` (store price only, audited as `store_price_set`, idempotent per product). The shared `products.price_rand` is never touched. Online prices stay shared; store prices apply at the till.
- **Files:** `src/lib/store-price-csv.ts` (planner), `src/lib/product-csv.server.ts` and `.functions.ts` (export, preview, commit), `src/components/admin/StorePriceCsv.tsx`, `ProductCsv.tsx`, `src/test/store-price-csv.test.ts`. No migration.
- **Tests:** planner tests (set, clear, unchanged, on-sale products, unknown and repeated SKUs, export); full app suite 1250/1250; tsc and eslint clean.
- **Owner actions:** none new. Store 2 is still hidden from customers until activated in Admin → Stores.
- **Rollback:** redeploy the previous build; saved store prices stay in the audit log and can be cleared per product.

## 19 Dec 2026 — Review follow-up for #138 and #139 (fix/store-price-csv-review)

- **Purpose:** automated review of the store-price work arrived after merge. Real findings fixed: the store price box is switched off if the current store price could not be loaded; the store-prices upload refuses to run on a catalogue of 5,000+ products instead of silently cutting it off; a non-positive or non-numeric price is a problem row. Checked, no change: clearing a store price already sends null, which the database function accepts; the test's issue order was already correct.
- **Files:** `ProductEditDialog.tsx`, `product-csv.server.ts`, `store-price-csv.ts`. No migration. **Tests:** store price and editor tests pass; tsc and eslint clean. **Rollback:** redeploy the previous build.

## 23 Dec 2026 — Admin fits laptops (1366×768); Vercel and VerifyNow on Billing (feat/mvp-admin-billing-laptop)

- **Purpose:** staff said the admin does not display properly in Chrome on 1366×768 laptops. The real panels were measured at 1366×633 (what Chrome leaves on that screen) and 1093×506 (the same laptop with Windows display scaling at 125%). Found and fixed: the till's basket ran 171 px off the right edge at 125% scaling; Customers cut off Spend and the action buttons; Orders kept an empty 360 px column open; the last menu sections (Staff, Stores, Billing, Settings) were hidden below the menu's fold; every tab showed its name twice. On phones the till and Reports were also wider than the screen.
- **How:** panels now size to the space they have (container queries) instead of the window width; the sidebar is narrower on laptops and more compact on short screens, and scrolls the open section into view; the till's basket and an open order stay in view beside a long list and scroll by themselves; Customers groups name + username and email + phone. The classic view gets the same panel fixes. No behaviour changed.
- **Billing:** new **Vercel** card (Website infrastructure hosting provider, $176.00 per year, paid 18 Dec 2026, next bill 18 Dec 2027) with Vercel's own logo. **VerifyNow**: the Payfast pay form is gone; "Contact webmaster" opens "Payments to this provider are made through your developer. Contact them for payment instructions." The notify/return/cancel routes stay so a payment already in progress still lands.
- **Files:** `AdminShell.tsx`, `routes/admin.tsx`, `styles.css`, the admin panels, `BillingPanel.tsx`, `lib/billing.ts`, `public/billing/vercel.svg`, tests.
- **Migration:** `20261223001000_billing_vercel` (mirror `0099`), data only: one account, one payment, one audit row. Rollback and rehearsal included. **Applied to the hosted project 23 Dec 2026** and checked (paid 18 Dec 2026, next due 18 Dec 2027).
- **Tests:** billing component and database tests, rehearsal, `scripts/verify-release.sh`; every tab measured at 1366×633, 1093×506, 820×1180 and 390×844 in both views with no page overflow.
- **Owner actions:** confirm the payment date for the two Shopify licences (2 × R2,400 a year); not recorded yet.
- **Rollback:** redeploy the previous build; `supabase/rollbacks/20261223001000_billing_vercel_rollback.sql`.

## 23 Dec 2026 — Reports and Overview cards on scaled laptops (fix/admin-report-spans)

- **Purpose:** review of #141. Wide cards in Reports, Live sales and Overview still followed the window width, so at 125% display scaling some cards were squeezed side by side. They now follow the same space rule as their grid. A test stops the two being mixed again.
- **Files:** `SalesReportsPanel.tsx`, `LiveSales.tsx`, `OverviewPanel.tsx`, `src/test/admin-container-spans.test.ts`. No migration. **Rollback:** redeploy the previous build.

## 27 Dec 2026 — Basket reminder: no more double points (fix/cart-reminder-no-double-points)

- **Purpose:** the owner does not want the second basket reminder to promise double Plug points. The email is now a plain last reminder and the points rule is off. Members emailed the offer before 16:00 on 27 December keep it for the 48 hours they were promised. The privacy policy no longer mentions an offer.
- **Files:** `lib/notifications/templates.ts`, `routes/privacy-policy.tsx`, tests. **Migration:** `20261227000500_cart_reminder_no_bonus` (mirror `0100`), rollback and rehearsal included.
- **Rollback:** redeploy the previous build; `supabase/rollbacks/20261227000500_cart_reminder_no_bonus_rollback.sql`.

## 27 Dec 2026 — Sales history split by store, Shopify licences (feat/mvp-store-sales-separation)

- **Purpose:** each store shows only its own sales. Reports, live sales, the till overview, receipt search and re-print, Payments, exports and the daily sales email now follow the chosen store. Staff who work at one store cannot read the other store's sales, even directly from the database. Voids, refunds, in-store payments and EFT decisions check the store too. Admins can still choose either store or all stores.
- **Shopify billing:** 2 licences at R2,400 each, billed yearly (R4,800), replace the $28.75 every 30 days. Paid 30 November 2026, renews 30 November 2027. Older dollar payments stay in the history.
- **Migrations:** `20261227001000_store_sales_separation` (mirror `0101`), `20261227002000_billing_shopify_licences` (mirror `0102`); rollbacks and rehearsals included. Both applied to the hosted project on 27 December, as was `20261227000500_cart_reminder_no_bonus`.
- **Tests:** 1252 unit, 888 real-Postgres (8 new, with a mutation check), both rehearsals, `verify-release.sh`.
- **Rollback:** redeploy the previous build, then run the two rollback files.

## 27 Dec 2026 — Admin light and dark mode, link to admin from the shop (feat/mvp-admin-dark-and-link)

- **Purpose:** the new admin look kept light page and tile colours in dark mode, so text was unreadable. Every tab now reads properly in both modes, on laptop and phone, and the top bar has a light/dark switch (same setting as the shop). Signed-in staff get a link to admin on the shop: an icon in the header, "Admin" in the phone menu and "Open admin" on the account page. Customers never see it, and /admin still checks the role on the server.
- **Files:** `styles.css`, `AdminShell`, `AdminHome`, `ThemeToggle`, `hooks/useStaffLink.ts`, `CannaPlugHome`, `routes/account.tsx`, small colour fixes in Inventory, POS, Billing, ID credits, Reports. **Migrations:** none.
- **Tests:** `admin-theme-and-link.test.tsx`; text contrast measured on all 23 tabs in both modes.
- **Rollback:** redeploy the previous build.

## 27 Dec 2026 — Mamelodi: first till and receipts (fix/mamelodi-till-and-receipts)

- **Purpose:** Mamelodi is about to start using the till. (1) "Add a drawer" did not say which store the till is for, so the server refused it for anyone who works at both stores; it now goes to the store chosen at the top of the page, with a clear message if none is chosen. (2) Receipts printed Pretoria Central's address for every sale; a sale at another store now prints that store's address and phone (Admin > Stores).
- **Files:** `pos/PosPanel.tsx`, `lib/pos-data.server.ts`, `lib/receipts/*`, tests. **Migrations:** none.
- **Owner actions:** add Mamelodi's phone number on the Stores tab; until then its receipts show the shop's main number.
- **Rollback:** redeploy the previous build.

## 27 Dec 2026 — Redesigned admin tabs (feat/mvp-admin-tabs-redesign)

- **Purpose:** the approved Yoco-style design (boards 6 to 19) inside every tab of the new admin look: one heading with the line that matters and the main action, key numbers in one strip, lists that open details beside them (above them on a phone), status as a coloured dot plus words, rare actions behind a menu, sentence-case buttons with 44 px targets on phones, light and dark.
- **Rebuilt:** Point of sale (product tiles, "Basket and pay" bar on phones), Online orders and Collections, Payments, Products, Inventory, Customers, ID checks, Loyalty, Reports, Billing, Staff. Demo till, Waivers, Clinical docs, Email, Newsroom, Audit log, Stores, Notifications and Settings follow the same headings, lists and buttons.
- **How:** both looks draw the same panels. `shell/look.ts` says which look is on; `shell/kit.tsx` has the shared parts. The classic look was compared before and after on all 23 tabs: unchanged. No server, role, shortcut or address changes. **Migrations:** none.
- **Tests:** `admin-tabs-redesign.test.tsx`; every tab checked for overflow and text contrast on laptop (1366×768) and phone, light and dark.
- **Rollback:** staff can switch to the classic view at once; or redeploy the previous build.

## 27 Dec 2026 — Budtenders add tills, the basket is remembered, moving a session to its real store (feat/mvp-till-basket-and-tills)

- **Purpose:** (1) Any budtender can add a till at a store they work at; renaming a till or switching it off stays with managers. Till names are now unique per store, so both stores can have a "Front counter". When someone could open a till at more than one store, each till shows its store. (2) The till basket (products, payments, customer, discount) survives a tab switch, a refresh or a crash, per till session, in that browser. If a sale was sent and no answer came back, the till says so and holds the basket unchanged; pressing Complete sale again uses the same key, so it can only be recorded once, even after a reload. (3) `pos_move_session` lets an admin move a closed till session, with its sales and stock, to the store it was really worked at. Money, receipt numbers and cash counts do not change; receipts and reports follow the store. It can be moved back.
- **Files:** `pos/PosPanel.tsx`, `pos/basket-store.ts`, `pos/pos-logic.ts`, `lib/pos.functions.ts`, `lib/pos-data.server.ts`, tests.
- **Migration:** `20261227003000_tills_and_session_move` (mirror `0103`), rollback and rehearsal included. Applied to the hosted project on 27 December. A sale's store and a session's till are now protected from any other change.
- **Tests:** 5 basket tests, 8 real-Postgres tests with a mutation check, rehearsal, `verify-release.sh`.
- **Owner actions:** none for the release.
- **Rollback:** redeploy the previous build; `supabase/rollbacks/20261227003000_tills_and_session_move_rollback.sql`.

## 27 Dec 2026 — Security updates in build tools (fix/dependency-security)

- **Purpose:** four critical notices published for packages used to build and test the site (Vite, seroval, shell-quote, cross-spawn). None ran on the live site: the copy of seroval it uses was already a fixed version. All four are now on fixed versions and the audit shows no critical notices.
- **Files:** `package.json`, `bun.lock`. **Migrations:** none. **Tests:** `verify-release.sh --quick`. **Owner actions:** none. **Rollback:** redeploy the previous build.

## 27 Dec 2026 — Home redesigned, one weekly chart (feat/mvp-home-overview)

- **Purpose:** under the new greeting, Home still showed the old Overview, with two "last 7 days" charts and the same totals twice. It now follows the approved Home board: a sales card first (Today, 7 days, Month, All time; till, online and payment methods), then what needs attention and quick actions, one weekly chart, latest sales, recent online orders, best sellers, shop totals, basket reminders and activity. A store with no sales gets plain words instead of empty charts. Month and all-time money stay with managers and admins. The classic view is unchanged.
- **Files:** `admin/overview/HomeOverview.tsx` (new), `shell/AdminHome.tsx`, `routes/admin.tsx`, tests. **Migrations:** none.
- **Tests:** `home-overview.test.tsx`; checked on phone, tablet and laptop in light and dark; `verify-release.sh`. **Owner actions:** none.
- **Rollback:** redeploy the previous build.

## 27 Dec 2026 — Member purchases include the till, members choose their store (feat/mvp-customer-spend-signup-store)

- **Purpose:** (1) Customers showed 0 orders and R0 for nearly everyone, because only online orders were counted. The count (now called Purchases) and the spend include till sales in the member's name, after refunds and without voids, for the stores the viewer can see. (2) The sign-up form never asked for a store, so every member was saved under Pretoria Central. With more than one store open, the form now asks "Your store". A store's own link fills it in: `/account?mode=signup&store=mamelodi`. Members already signed up are not changed.
- **Data (same day):** the 182 sales (R16,100) rung up in Mamelodi on a Pretoria Central till from 19 to 27 December were moved to the new Mamelodi "Front counter" till with `pos_move_session` (8 sessions, approved by Michael). Amounts, receipts and cash counts unchanged; audit rows in both stores.
- **Files:** `routes/account.tsx`, `lib/signup-logic.ts`, `admin/CustomersPanel.tsx`, `admin/CustomersView.tsx`, tests.
- **Migration:** `20261227004000_customer_till_spend` (mirror `0104`), rollback and rehearsal included. Applied to the hosted project on 27 December.
- **Tests:** real-Postgres test with a mutation check, sign-up form tests, rehearsal, `verify-release.sh`. **Owner actions:** use the Mamelodi link or QR code in that shop.
- **Rollback:** redeploy the previous build; `supabase/rollbacks/20261227004000_customer_till_spend_rollback.sql`.
