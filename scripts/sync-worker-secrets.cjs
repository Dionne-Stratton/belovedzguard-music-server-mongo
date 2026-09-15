#!/usr/bin/env node
/**
 * Push secrets from .dev.vars (or a path you pass) to the Cloudflare Worker.
 * Does not print secret values.
 *
 * Usage: node scripts/sync-worker-secrets.mjs [.dev.vars]
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const file = path.resolve(process.argv[2] || ".dev.vars");
if (!fs.existsSync(file)) {
  console.error(`Missing ${file}. Copy .dev.vars.example and fill values.`);
  process.exit(1);
}

const SKIP = new Set([
  "PORT",
  "AUTH0_DOMAIN_DEV",
  "CLOUDFLARE_R2_ACCOUNT_ID",
  "NODE_ENV", // set via wrangler.toml [vars], not as a secret
]);

const entries = fs
  .readFileSync(file, "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((line) => {
    const i = line.indexOf("=");
    if (i === -1) return null;
    return { key: line.slice(0, i).trim(), value: line.slice(i + 1) };
  })
  .filter(Boolean)
  .filter(({ key }) => !SKIP.has(key));

console.log(`Syncing ${entries.length} secrets from ${path.basename(file)} (values hidden)...`);

for (const { key, value } of entries) {
  const result = spawnSync("npx", ["wrangler", "secret", "put", key], {
    input: value,
    encoding: "utf8",
    shell: true,
  });
  if (result.status !== 0) {
    console.error(`Failed to set ${key}`);
    console.error(result.stderr || result.stdout);
    process.exit(result.status || 1);
  }
  console.log(`  set ${key}`);
}

console.log("Done.");
