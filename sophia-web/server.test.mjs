import assert from "node:assert/strict";
import {after, before, describe, it} from "node:test";
import {createServer} from "./server.mjs";

const fixedNow = new Date("2025-01-01T00:00:00.000Z");
let server;
let origin;

async function startServer(options = {}) {
  const instance = createServer({now: () => fixedNow, ...options});
  await new Promise((resolve, reject) => {
    instance.once("error", reject);
    instance.listen(0, "127.0.0.1", resolve);
  });
  return {
    instance,
    origin: `http://127.0.0.1:${instance.address().port}`
  };
}

before(async () => {
  const running = await startServer();
  server = running.instance;
  origin = running.origin;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

describe("SOPHIA backend", () => {
  it("serves the PWA without exposing hidden files", async () => {
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    assert.match(await page.text(), /SOPHIA/);

    const hidden = await fetch(`${origin}/.env.example`);
    assert.equal(hidden.status, 404);
    const backendSource = await fetch(`${origin}/server.mjs`);
    assert.equal(backendSource.status, 404);
  });

  it("reports server and AI configuration status without exposing secrets", async () => {
    const response = await fetch(`${origin}/api/status`);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.server, "online");
    assert.equal(result.aiConfigured, false);
    assert.equal(result.provider, "none");
    assert.equal(result.model, null);
    assert.doesNotMatch(JSON.stringify(result), /OPENAI_API_KEY/);
  });

  it("answers date and time in the requested time zone without an AI key", async () => {
    const response = await fetch(`${origin}/api/time?timeZone=Asia%2FDhaka&locale=bn`);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.now, fixedNow.toISOString());
    assert.equal(result.timeZone, "Asia/Dhaka");
    assert.match(result.answer, /১ জানুয়ারি/u);
  });

  it("reports missing AI configuration without returning a secret", async () => {
    const response = await fetch(`${origin}/api/chat`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({messages: [{role: "user", content: "What is photosynthesis?"}]})
    });
    const result = await response.json();
    assert.equal(response.status, 503);
    assert.equal(result.error.code, "ai_not_configured");
    assert.doesNotMatch(JSON.stringify(result), /OPENAI_API_KEY=/);
  });

  it("forwards chat, approved memories, and the secret only from the backend", async () => {
    let providerRequest;
    const running = await startServer({
      env: {OPENAI_API_KEY: "server-test-secret", OPENAI_MODEL: "test-model"},
      fetchImpl: async (url, options) => {
        providerRequest = {url, options, body: JSON.parse(options.body)};
        return {
          ok: true,
          json: async () => ({choices: [{message: {content: "Photosynthesis turns light into chemical energy."}}]})
        };
      }
    });
    try {
      const response = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          messages: [{role: "user", content: "What is photosynthesis?"}],
          memories: ["The user prefers concise answers."],
          name: "Sam"
        })
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).answer, "Photosynthesis turns light into chemical energy.");
      assert.equal(providerRequest.url, "https://api.openai.com/v1/chat/completions");
      assert.equal(providerRequest.options.headers.Authorization, "Bearer server-test-secret");
      assert.equal(providerRequest.body.model, "test-model");
      assert.match(providerRequest.body.messages[0].content, /current server time/i);
      assert.match(providerRequest.body.messages[0].content, /concise answers/);
      assert.equal(providerRequest.body.messages[1].content, "What is photosynthesis?");
    } finally {
      await new Promise(resolve => running.instance.close(resolve));
    }
  });

  it("uses Gemini first and sends its key only to Google's backend endpoint", async () => {
    let providerRequest;
    const running = await startServer({
      env: {GEMINI_API_KEY: "gemini-test-secret", GEMINI_MODEL: "gemini-test-model", GROQ_API_KEY: "unused-groq-key"},
      fetchImpl: async (url, options) => {
        providerRequest = {url, options, body: JSON.parse(options.body)};
        return {
          ok: true,
          json: async () => ({candidates: [{content: {parts: [{text: "নমস্কার! আমি Sophia।"}]}}]})
        };
      }
    });
    try {
      const status = await fetch(`${running.origin}/api/status`);
      const statusBody = await status.json();
      assert.equal(statusBody.provider, "gemini");
      assert.equal(statusBody.model, "gemini-test-model");
      const response = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          messages: [
            {role: "user", content: "হ্যালো"},
            {role: "assistant", content: "নমস্কার"},
            {role: "user", content: "কেমন আছো?"}
          ],
          memories: ["বাংলায় উত্তর পছন্দ"]
        })
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).answer, "নমস্কার! আমি Sophia।");
      assert.match(providerRequest.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-test-model:generateContent/);
      assert.match(providerRequest.url, /key=gemini-test-secret/);
      assert.equal(providerRequest.options.headers.Authorization, undefined);
      assert.match(providerRequest.body.systemInstruction.parts[0].text, /বাংলায় উত্তর পছন্দ/);
      assert.deepEqual(providerRequest.body.contents.map(item => item.role), ["user", "model", "user"]);
      assert.equal(providerRequest.body.contents[2].parts[0].text, "কেমন আছো?");
    } finally {
      await new Promise(resolve => running.instance.close(resolve));
    }
  });

  it("shows a generic unavailable response when the AI provider fails", async () => {
    const running = await startServer({
      env: {OPENAI_API_KEY: "server-test-secret"},
      fetchImpl: async () => ({ok: false, status: 401})
    });
    try {
      const response = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({messages: [{role: "user", content: "Hello"}]})
      });
      const result = await response.json();
      assert.equal(response.status, 503);
      assert.equal(result.error.code, "ai_unavailable");
      assert.doesNotMatch(JSON.stringify(result), /server-test-secret/);
    } finally {
      await new Promise(resolve => running.instance.close(resolve));
    }
  });

  it("rejects malformed or oversized chat inputs", async () => {
    const running = await startServer({
      env: {OPENAI_API_KEY: "server-test-secret"},
      fetchImpl: async () => {
        throw new Error("The provider should not be called for invalid input.");
      }
    });
    try {
      const malformed = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: "not-json"
      });
      assert.equal(malformed.status, 400);

      const invalid = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({messages: [{role: "system", content: "forbidden"}]})
      });
      assert.equal(invalid.status, 400);
      assert.equal((await invalid.json()).error.code, "invalid_request");

      const oversized = await fetch(`${running.origin}/api/chat`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({messages: [{role: "user", content: "x".repeat(70_000)}]})
      });
      assert.equal(oversized.status, 413);
    } finally {
      await new Promise(resolve => running.instance.close(resolve));
    }
  });
});
