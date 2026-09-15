function isAdmin(auth0Id) {
  return Boolean(auth0Id) && auth0Id === process.env.ADMIN_AUTH0_ID;
}

module.exports = { isAdmin };
