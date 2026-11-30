# Dealbook

French web app for a businessman and his assistant: a deal pipeline where every deal has one dated next action,
plus (next phases) a property database, email digests and matching. Project plan: the "Deal Pipeline & Property
Database — Project Plan" doc.

Stack: React + Vite + Tailwind · Convex (database, auth, realtime) · Convex Auth (email + password, invitation only)
· Cloudflare Pages (frontend, and the build that deploys Convex).

## Built so far (phases 1–2)
- Workspaces, invitation-only accounts, admin role; every Convex function is scoped to the caller's workspace.
- Editable category lists (deal types, stages with an open/won/lost/dormant flag, property types and statuses),
  "Créer cette catégorie" from any Type/Étape field, archive instead of delete when in use.
- Aujourd'hui (overdue, today, à relancer; mine / everyone), Pipeline board (drag, or the select on each card),
  Fiche affaire (next action, "Noter un échange" that requires the next action, history, details, contacts, notes),
  Paramètres (profile, workspace, people and invitations, categories, seed import).
- Seed import of the owner's portfolio from a private JSON file (not in git), safe to run twice.

## Commands
```bash
npm install
npm test            # business rules + backend (convex-test, in memory)
npm run typecheck
node scripts/codegen-offline.mjs   # regenerate convex/_generated without a deployment (deploy regenerates them too)
```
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

`scripts/deploy.mjs` generates the Convex Auth signing keys on the first deploy (never printed, stored only on the
Convex deployment), syncs `SITE_URL` and `BOOTSTRAP_ADMIN_EMAIL`, then runs `convex deploy` and the Vite build.

## First use
1. The assistant opens the app → "Première connexion" with `BOOTSTRAP_ADMIN_EMAIL` → becomes admin of a new workspace.
2. Paramètres → Personnes: invite the owner (no email is sent yet; he uses "Première connexion" with that address).
3. Paramètres → Données initiales: import the portfolio JSON. Run it again after the owner joins to hand him the
   deals nobody has planned yet.

## Not yet (later phases)
Properties, photos, Dossier links and the Contacts screen (3) · email digests, reminders and password reset (4) ·
matching, Revue hebdo, CSV export (5) · PWA install (6).
