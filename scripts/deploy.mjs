#!/usr/bin/env node
// Cloudflare Pages build command: `npm run deploy`.
// Runs with these Pages variables:
//   CONVEX_DEPLOY_KEY      (encrypted) production deploy key from the Convex dashboard
//   SITE_URL               e.g. https://dealbook.mbayediouf.com
//   BOOTSTRAP_ADMIN_EMAIL  the email allowed to create the first workspace (the assistant)
//   RESEND_API_KEY         (encrypted, optional) sends invitation emails; without it the admin copies the link
//   MAIL_FROM              (optional) e.g. "Dealbook <notifications@mbayediouf.com>", on a domain verified in Resend
// Steps: make sure Convex Auth has its signing keys (generated once, here, never printed or stored elsewhere),
// sync SITE_URL and BOOTSTRAP_ADMIN_EMAIL to the deployment, then `convex deploy` (functions + schema) and build.
import { spawnSync } from "node:child_process";
import { exportJWK, exportPKCS8, generateKeyPair } from "jose";

const fail = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(1); };
if (!process.env.CONVEX_DEPLOY_KEY) fail("CONVEX_DEPLOY_KEY is not set. Add it as an encrypted variable on the Cloudflare Pages project.");
for (const name of ["SITE_URL", "BOOTSTRAP_ADMIN_EMAIL"]) if (!process.env[name]) fail(`${name} is not set on the Cloudflare Pages project.`);

const convex = (args, { quiet = false } = {}) => {
  const r = spawnSync("npx", ["convex", ...args], { encoding: "utf8", stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit", env: process.env });
  return r;
};

// 1. Auth signing keys: only if missing, so existing sessions stay valid across deploys.
const existing = convex(["env", "get", "JWKS"], { quiet: true });
if (/deploy key|CONVEX_DEPLOY_KEY/i.test(existing.stderr ?? "")) {
  fail("Convex rejected CONVEX_DEPLOY_KEY. Generate a new Production deploy key in the Convex dashboard and paste it exactly (it starts with \"prod:\", no quotes or spaces).");
}
if (existing.status === 0 && existing.stdout.trim()) {
  console.log("✔ Convex Auth keys already set");
} else {
  const keys = await generateKeyPair("RS256", { extractable: true });
  const privateKey = (await exportPKCS8(keys.privateKey)).trimEnd().replace(/\n/g, " ");
  const jwks = JSON.stringify({ keys: [{ use: "sig", ...(await exportJWK(keys.publicKey)) }] });
  for (const [name, value] of [["JWT_PRIVATE_KEY", privateKey], ["JWKS", jwks]]) {
    const r = convex(["env", "set", name, "--", value], { quiet: true });
    if (r.status !== 0) fail(`Could not set ${name} on the Convex deployment: ${r.stderr.split("\n")[0]}`);
  }
  console.log("✔ Convex Auth keys generated and stored on the deployment");
}

// 2. Non-secret settings the backend reads.
for (const name of ["SITE_URL", "BOOTSTRAP_ADMIN_EMAIL"]) {
  const r = convex(["env", "set", name, process.env[name]], { quiet: true });
  if (r.status !== 0) fail(`Could not set ${name}: ${r.stderr.split("\n")[0]}`);
}
console.log("✔ SITE_URL and BOOTSTRAP_ADMIN_EMAIL synced");
for (const name of ["RESEND_API_KEY", "MAIL_FROM"]) {
  if (!process.env[name]) { console.log(`• ${name} not set: invitation emails stay off`); continue; }
  const r = convex(["env", "set", name, "--", process.env[name]], { quiet: true });
  if (r.status !== 0) fail(`Could not set ${name}: ${r.stderr.split("\n")[0]}`);
  console.log(`✔ ${name} synced`);
}

// 3. Push functions + schema, then build the frontend with VITE_CONVEX_URL pointing at this deployment.
const r = convex(["deploy", "--cmd", "npm run build", "--cmd-url-env-var-name", "VITE_CONVEX_URL"]);
process.exit(r.status ?? 1);
