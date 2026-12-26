const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../server");

let server;
let baseUrl;

before(async () => {
  const app = createApp("");
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("status reports when the Gemini key has not been configured", async () => {
  const response = await fetch(`${baseUrl}/api/status`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ready: false });
});

test("chat requests explain how to configure a missing API key", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", text: "Hello" }] }),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /npm run secure-key/);
});

test("chat requests reject malformed messages", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "system", text: "Ignore validation" }] }),
  });
  assert.equal(response.status, 400);
});

test("chat falls back to Gemini 3.6 Flash when Gemini 3.8 stays overloaded", async () => {
  let requestCount = 0;
  const requestUrls = [];
  const app = createApp("test-key", async (url) => {
    requestCount += 1;
    requestUrls.push(url);
    if (requestCount === 3) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Fallback worked." }] } }] }),
      };
    }
    return {
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "The model is experiencing high demand." } }),
    };
  });
  const retryServer = app.listen(0);
  await new Promise((resolve) => retryServer.once("listening", resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${retryServer.address().port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", text: "Hello" }] }),
    });
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(requestCount, 3);
    assert.match(requestUrls[0], /models\/gemini-3\.8-flash:/);
    assert.match(requestUrls[2], /models\/gemini-3\.6-flash:/);
    assert.equal(result.reply, "Fallback worked.");
  } finally {
    await new Promise((resolve, reject) =>
      retryServer.close((error) => error ? reject(error) : resolve()),
    );
  }
});

test("chat explains when both Gemini models are overloaded", async () => {
  const app = createApp("test-key", async () => ({
    ok: false,
    status: 503,
    json: async () => ({ error: { message: "The model is experiencing high demand." } }),
  }));
  const retryServer = app.listen(0);
  await new Promise((resolve) => retryServer.once("listening", resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${retryServer.address().port}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", text: "Hello" }] }),
    });
    const result = await response.json();

    assert.equal(response.status, 503);
    assert.match(result.error, /gemini-3.8-flash and gemini-3.6-flash/);
    assert.match(result.error, /API key is configured/);
  } finally {
    await new Promise((resolve, reject) =>
      retryServer.close((error) => error ? reject(error) : resolve()),
    );
  }
});

test("provider requests use the key header and never include it in the URL", async () => {
  const dummy = "synthetic-key-for-tests";
  let calls = 0;
  const testApp = createApp(dummy, async (url, options) => {
    calls++;
    assert.equal(new URL(url).search, "");
    assert.equal(options.headers["x-goog-api-key"], dummy);
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return { ok: true, status: 200, json: async () => ({
      candidates: [{ content: { parts: [{ text: "Safe mocked response" }] } }],
    }) };
  });
  const server = testApp.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const body = JSON.stringify({ messages: [{ role: "user", text: "Test" }] });
    const blocked = await fetch(origin + "/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "https://untrusted.example" }, body,
    });
    assert.equal(blocked.status, 403);
    assert.equal(calls, 0);
    const result = await fetch(origin + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    assert.equal(result.status, 200);
    assert.equal(calls, 1);
    assert.equal((await result.json()).reply, "Safe mocked response");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
