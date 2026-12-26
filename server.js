const { execFileSync } = require("node:child_process");
const express = require("express");
const path = require("node:path");

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "127.0.0.1";
const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.6-flash";

function loadGeminiApiKey() {
  const configured = process.env.GEMINI_API_KEY?.trim();
  if (configured && configured !== "your_gemini_api_key_here") return configured;
  if (process.platform !== "win32") return "";

  try {
    return execFileSync(
      "pwsh.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        path.join(__dirname, "scripts", "read-gemini-key.ps1"),
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 },
    ).trim();
  } catch {
    return "";
  }
}

function createApp(apiKey = loadGeminiApiKey(), fetchImpl = fetch) {
  const app = express();

  app.use(express.json({ limit: "32kb" }));
  // A loopback service may be targeted by browser cross-origin or DNS rebinding
  // requests. Require a local Host and matching Origin in local mode.
  app.use("/api", (request, response, next) => {
    if (!["127.0.0.1", "localhost", "::1"].includes(host)) return next();
    try {
      const destination = new URL("http://" + request.get("host"));
      const origin = request.get("origin");
      if (!["127.0.0.1", "localhost", "[::1]"].includes(destination.hostname) ||
          (origin && new URL(origin).origin !== destination.origin)) {
        return response.status(403).json({ error: "Only same-origin local requests are allowed." });
      }
    } catch {
      return response.status(403).json({ error: "Invalid request origin." });
    }
    next();
  });
  app.use(express.static(path.join(__dirname, "public")));

  app.get("/api/status", (_request, response) => {
    response.json({ ready: Boolean(apiKey) });
  });

  app.post("/api/chat", async (request, response) => {
    const { messages } = request.body ?? {};
    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 40 ||
      messages.some(
        (message) =>
          !message ||
          !["user", "model"].includes(message.role) ||
          typeof message.text !== "string" ||
          message.text.length > 4000,
      )
    ) {
      return response.status(400).json({ error: "That message could not be sent." });
    }

    if (!apiKey) {
      return response.status(503).json({
        error: "Configure a Gemini key with npm run secure-key, then restart Mira.",
      });
    }

    try {
      const requestOptions = {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        redirect: "error",
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: "You are Mira, a thoughtful and capable AI assistant. Be clear, warm, and concise. Use markdown only when it makes an answer easier to read.",
              },
            ],
          },
          contents: messages.map(({ role, text }) => ({
            role,
            parts: [{ text }],
          })),
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      };

      const requestUrl = (modelName) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
      const askProvider = (modelName) => fetchImpl(requestUrl(modelName), { ...requestOptions, signal: AbortSignal.timeout(20000) });
      let geminiResponse;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        geminiResponse = await askProvider(model);
        if (geminiResponse.status !== 503 || attempt === 1) break;
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      if (geminiResponse.status === 503 && fallbackModel !== model) {
        console.warn(`Gemini model ${model} is overloaded; trying ${fallbackModel}.`);
        geminiResponse = await askProvider(fallbackModel);
      }

      const result = await geminiResponse.json();
      if (!geminiResponse.ok) {
        console.error(`Gemini request failed (HTTP ${geminiResponse.status}).`);

        if (geminiResponse.status === 503) {
          return response.status(503).json({
            error: `Gemini is temporarily overloaded. Mira tried ${model} and ${fallbackModel}; please try again shortly. Your API key is configured.`,
          });
        }
        if (geminiResponse.status === 429) {
          return response.status(429).json({
            error: "Gemini's usage limit was reached. Wait a little, then check your Google AI Studio quota if this continues.",
          });
        }
        if ([401, 403].includes(geminiResponse.status)) {
          return response.status(502).json({
            error: "Gemini rejected the API key or its permissions. Replace it with a valid key.",
          });
        }
        return response.status(502).json({
          error: "Gemini rejected the request. Check the model setting and try again.",
        });
      }

      const reply = result.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim();

      if (!reply) {
        return response.status(502).json({ error: "Mira returned an empty reply. Try again." });
      }

      return response.json({ reply });
    } catch (error) {
      console.error("Chat request failed.");
      return response.status(502).json({
        error: "Mira couldn't connect right now. Please try again in a moment.",
      });
    }
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  app.listen(port, host, () => {
    console.log(`Mira is ready at http://${host}:${port}`);
  });
}

module.exports = { createApp };

