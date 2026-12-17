const test = require("node:test");
const assert = require("node:assert/strict");
const {
  OpenRouter,
  OpenRouterText,
  catalog,
  routerRoot,
} = require("../app/openrouter");
const { checkKey } = require("../app/connections");
const { takeProviderEnvironment } = require("../app/providers");
const { selectProvider } = require("../app/headless/cli");

test("OpenRouter uses its EU address only when the region is eu", () => {
  assert.equal(routerRoot(), "https://openrouter.ai/api/v1");
  assert.equal(routerRoot(""), "https://openrouter.ai/api/v1");
  assert.equal(routerRoot("eu"), "https://eu.openrouter.ai/api/v1");
  assert.equal(routerRoot(" EU \n"), "https://eu.openrouter.ai/api/v1");
  // Anything else keeps the default, so a key never goes to another host.
  for (const other of ["us", "evil.example.com", "constructor", 1])
    assert.equal(routerRoot(other), "https://openrouter.ai/api/v1");
});

test("the model list, key check and requests all follow the region", async () => {
  const hosts = [];
  const request = async (url, init) => {
    hosts.push(new URL(url).host);
    assert.equal(init.redirect, "error");
    return Response.json({ data: [] });
  };
  await catalog(request, "eu");
  await catalog(request);
  await checkKey("openrouter", "mock/model", "synthetic-key", request, "eu");
  await checkKey("openrouter", "mock/model", "synthetic-key", request);
  assert.deepEqual(hosts, [
    "eu.openrouter.ai",
    "openrouter.ai",
    "eu.openrouter.ai",
    "openrouter.ai",
  ]);

  for (const Client of [OpenRouter, OpenRouterText]) {
    assert.equal(
      new Client("synthetic-key", { region: "eu" }).endpoint,
      "https://eu.openrouter.ai/api/v1/chat/completions",
    );
    assert.equal(
      new Client("synthetic-key", {}).endpoint,
      "https://openrouter.ai/api/v1/chat/completions",
    );
  }
});

test("the region is read from the environment by the app and the CLI", () => {
  const env = {
    OPENSKY_OPENROUTER_REGION: "eu",
    OPENROUTER_API_KEY: "sk-or-a",
  };
  assert.equal(
    takeProviderEnvironment({ ...env }).OPENSKY_OPENROUTER_REGION,
    "eu",
  );
  assert.deepEqual(selectProvider({}, env).options, { region: "eu" });
});
