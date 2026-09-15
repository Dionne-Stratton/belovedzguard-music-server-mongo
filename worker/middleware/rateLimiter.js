/**
 * Contact form rate limit: 3 submissions per IP per hour (same contract as Express limiter).
 * In-memory per isolate — matches express-rate-limit behavior on a single Node process.
 */
const WINDOW_MS = 60 * 60 * 1000;
const MAX = 3;

const hits = new Map();

function contactFormLimiter(c, next) {
  const ip =
    c.req.header("cf-connecting-ip") ||
    (c.req.header("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown";

  const now = Date.now();
  let entry = hits.get(ip);

  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    entry = { windowStart: now, count: 0 };
  }

  if (entry.count >= MAX) {
    return c.json(
      {
        error: "Too many contact form submissions. Please try again in an hour.",
        retryAfter: "1 hour",
        limit: 3,
        windowMs: "1 hour",
      },
      429
    );
  }

  entry.count += 1;
  hits.set(ip, entry);
  return next();
}

module.exports = { contactFormLimiter };
