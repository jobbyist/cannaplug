# Running Cannaplug on Cloudflare

The site runs on Vercel today. This page is for the planned move to Cloudflare Workers. Nothing here changes the Vercel
site: Vercel ignores `cloudflare/` and the two `:cloudflare` scripts.

## What is different on Cloudflare

| Part                     | Vercel                                            | Cloudflare                                                                |
| ------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------- |
| Build                    | `bun run build` (preset picked automatically)     | `bun run build:cloudflare`                                                |
| Deploy                   | on every push                                     | `bun run deploy:cloudflare`, or Workers Builds with the same two commands |
| Settings                 | `vercel` project settings                         | Worker settings, Variables and secrets (runtime) and Build variables      |
| Visitor address          | `x-forwarded-for`                                 | `cf-connecting-ip` (`src/lib/client-ip.ts` picks the right one)           |
| Runs in                  | US East                                           | next to the database in Ireland (`placement`)                             |
| Scheduled jobs           | none on the host: Supabase pg_cron calls the site | the same                                                                  |
| Video in parts (iPhones) | built in                                          | `cloudflare/parts.mjs`                                                    |
| Release tag (monitoring) | `VERCEL_GIT_COMMIT_SHA`                           | `VITE_RELEASE_SHA`, set by the build script                               |

- The names of all settings are in `env-matrix.md`. The ones that start with `VITE_` are needed **when building**, the
  others **when running**. `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are needed for both.
- `cloudflare/wrangler.jsonc` must not move to the project root: Nitro would merge it into Lovable's builds.

## Before the switch, on the test address

- [ ] Build and deploy to the `workers.dev` address with **sandbox** PayFast and PayPal settings.
- [ ] Sign up, sign in, reset a password.
- [ ] Pay with PayFast sandbox, on PayFast's page and in the onsite window. The order must turn paid. This proves the
      source-address check (it looks up PayFast's hosts by DNS) and that PayFast's notifications arrive.
- [ ] Pay with PayPal sandbox and see the webhook verified.
- [ ] Open an account document as PDF, print a till receipt, send a push message.
- [ ] Ask The Plug a question as a visitor and as a member; the visitor limit must count per visitor.
- [ ] Play the store video on an iPhone.
- [ ] `GET /api/public/health` answers 200.

## The switch

1. The domain's DNS records, mail records included, are already copied to Cloudflare and compared one by one.
2. Point the domain at the Worker. In Supabase Vault, `cannaplug_app_url` keeps the same address, so the jobs follow.
3. Repeat the list above with one small live payment.
4. Way back: point the domain at Vercel again. The Vercel project stays in place, with its settings, until the owner
   says it can go.
