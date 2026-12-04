# Dealbook

French web app for a businessman and his assistant: a deal pipeline where every deal has one dated next action,
plus (next phases) a property database, email digests and matching. Project plan: the "Deal Pipeline & Property
Database — Project Plan" doc.

Stack: React + Vite + Tailwind · Convex (database, auth, realtime) · Convex Auth (email + password, invitation only)
· Cloudflare Pages (frontend, and the build that deploys Convex).

## Built so far (phases 1–4)
- **Accounts:** invitation only, by email with a personal 7-day link (Resend); admin role; every Convex function is
  scoped to the caller's workspace.
- **Categories:** editable lists (deal types, stages with an open/won/lost/dormant flag, property types and statuses),
  "Créer cette catégorie" from any Type/Étape field, archive instead of delete when in use.
- **Deals:** Aujourd'hui (overdue, today, à relancer; mine / everyone), Pipeline board, Fiche affaire (next action with
  optional email reminder, "Noter un échange" that requires the next action, history, details, contacts, documents,
  proposed properties, notes).
- **Biens:** search and filters, quick entry, property page with photos (resized in the browser), documents, owner and
  referrer, linked deals. **Contacts:** list and contact page (deals, owned and referred properties).
- **Documents:** uploaded into Convex storage (owner's choice instead of external folder links), 25 MB max, served only
  through an authenticated route (`/document` on the Convex site URL); no permanent public URLs.
- **Email:** daily digest per person (settings in Paramètres, test button, last send status) and one-off reminders,
  sent by a cron every 15 minutes; one claim per person per day prevents double sends.
- **Mot de passe oublié:** an 8-digit code by email (valid 15 minutes, one use), then a new password; other
  sessions are signed out. An unknown address gets the same answer and no email.
- **Retirer une personne** (admin, Paramètres → Personnes): their deals go to someone chosen in the dialog; their
  account, password and sessions are deleted (signed out everywhere at once); their name stays on the history as
  "ancien membre"; the address can be invited again.
- **Supprimer** an affaire, a bien or a contact (any member, button at the bottom of its page): the dialog says what
  goes with it (history, documents and photos, files included) and what stays, only unlinked. Cannot be undone.
  Deleted seed entries are remembered, so re-running the seed import does not bring them back.
- **Security headers:** `public/_headers` plus a Content-Security-Policy generated at build time by `vite.config.ts`
  (only this site and this app's Convex deployment; no inline script; the splash `<style>` allowed by its hash).
- Seed import of the owner's portfolio from a private JSON file (not in git), safe to run twice.

## Commands
```bash
npm install
npm test            # business rules + backend (convex-test, in memory)
npm run typecheck
node scripts/codegen-offline.mjs   # regenerate convex/_generated without a deployment (deploy regenerates them too)
```
Design demo with fictional data and no backend: `npm run demo` (http://localhost:5180; never deployed).
Local dev against a dev deployment: `npx convex dev` (needs a Convex login) and `npm run dev` with `VITE_CONVEX_URL`.

## Deployment (Cloudflare Pages)
Pages project `dealbook` (`dealbook-1uq.pages.dev`, custom domain `dealbook.mbayediouf.com`), connected to this repo.
Convex production deployment: `enduring-beagle-460`. Pages serves `index.html` for unknown paths (no `_redirects` needed).

| Setting | Value |
|---|---|
| Build command | `npm run deploy` |
| Output directory | `dist` |
| `CONVEX_DEPLOY_KEY` | encrypted: production deploy key (Convex dashboard → Settings) |
| `SITE_URL` | `https://dealbook.mbayediouf.com` |
| `BOOTSTRAP_ADMIN_EMAIL` | the assistant's email: may create the first workspace, once |
| `RESEND_API_KEY` | encrypted: Resend key with sending access (domain `mbayediouf.com` verified) |
| `MAIL_FROM` | `Dealbook <notifications@mbayediouf.com>` |

`scripts/deploy.mjs` generates the Convex Auth signing keys on the first deploy (never printed, stored only on the
Convex deployment), syncs `SITE_URL` and `BOOTSTRAP_ADMIN_EMAIL`, then runs `convex deploy` and the Vite build.

## First use
1. The assistant opens the app → "Première connexion" with `BOOTSTRAP_ADMIN_EMAIL` → becomes admin of a new workspace.
2. Paramètres → Personnes: invite the owner. He receives an email with a personal link to create his password.
3. Paramètres → Données initiales: import the portfolio JSON. Run it again after the owner joins to hand him the
   deals nobody has planned yet.

## Not yet (later phases)
Matching and "new matching properties" in the digest, Revue hebdo, CSV export (5) · PWA install (6).
