const { createRemoteJWKSet, jwtVerify } = require("jose");

const jwksCache = new Map();

function getJwks(domain) {
  if (!jwksCache.has(domain)) {
    jwksCache.set(
      domain,
      createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`))
    );
  }
  return jwksCache.get(domain);
}

/**
 * Auth0 JWT verification — same audience/issuer/algorithm checks as Express middleware.
 */
async function requireAuth(c, next) {
  const domain = process.env.AUTH0_DOMAIN;
  const audience = process.env.AUTH0_AUDIENCE;

  if (!domain || !audience) {
    return c.json({ error: "Invalid or mismatched token" }, 401);
  }

  const header = c.req.header("Authorization") || "";
  if (!header.startsWith("Bearer ")) {
    return c.json({ error: "Invalid or mismatched token" }, 401);
  }

  const token = header.slice("Bearer ".length).trim();

  try {
    const { payload } = await jwtVerify(token, getJwks(domain), {
      audience,
      issuer: `https://${domain}/`,
      algorithms: ["RS256"],
    });

    const sub = payload?.sub;
    if (!sub) {
      return c.json({ error: "Unauthorized: missing sub claim" }, 401);
    }

    c.set("auth0Id", sub);
    c.set("auth", payload);
    await next();
  } catch (err) {
    console.error("JWT rejected:", err?.code || err?.name, err?.message);
    return c.json({ error: "Invalid or mismatched token" }, 401);
  }
}

module.exports = { requireAuth };
