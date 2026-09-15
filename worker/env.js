/**
 * Sync Worker env bindings into process.env so existing api/ code
 * (mongoose helpers, R2, Auth0 admin checks, nodemailer) keeps working.
 */
const SECRET_KEYS = [
  "MONGODB_URL",
  "AUTH0_DOMAIN",
  "AUTH0_AUDIENCE",
  "ADMIN_AUTH0_ID",
  "EMAIL_SERVICE",
  "EMAIL_USER",
  "EMAIL_PASSWORD",
  "CONTACT_EMAIL",
  "CLOUDFLARE_R2_ACCESS_KEY_ID",
  "CLOUDFLARE_R2_SECRET_ACCESS_KEY",
  "CLOUDFLARE_R2_BUCKET",
  "CLOUDFLARE_R2_ENDPOINT",
  "CLOUDFLARE_R2_PUBLIC_BASE_URL",
  "NODE_ENV",
];

function applyEnv(env = {}) {
  for (const key of SECRET_KEYS) {
    if (env[key] != null && env[key] !== "") {
      process.env[key] = String(env[key]);
    }
  }
}

module.exports = { applyEnv, SECRET_KEYS };
