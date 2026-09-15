const { createApp } = require("./app");
const { applyEnv } = require("./env");

const app = createApp();

async function handle(request, env, ctx) {
  applyEnv(env);
  return app.fetch(request, env, ctx);
}

export default {
  fetch: handle,
};
