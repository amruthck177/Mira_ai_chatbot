# Mira AI Chatbot

A small, responsive AI chat app. The browser talks to a local Express server, which keeps the Gemini API key out of frontend code.

## Run locally

1. Install [Node.js 18 or newer](https://nodejs.org/).
2. Install dependencies with `npm install`.
3. On Windows, run `npm run secure-key`. The command always prompts for a new key without echoing it; it never reads or modifies the tracked example environment file. Keys are protected with Windows DPAPI for your account and saved in `.gemini-key.dpapi`.
4. If a key was committed or shared previously, revoke it in [Google AI Studio](https://aistudio.google.com/apikey) and create a replacement. Never reuse an exposed key.
5. Start the app with `npm start` and open `http://127.0.0.1:3000`.

The encrypted key file is ignored by Git and can only be decrypted by your Windows account on this machine. The key is decrypted in server memory when Mira starts. To rotate it, run `npm run secure-key` again and enter the replacement key. Restart Mira afterward. For non-Windows setups, supply `GEMINI_API_KEY` through a private process environment or secret manager. The server defaults to loopback. It uses an authentication header, not a URL query parameter, for provider requests and does not log provider error bodies. Do not expose the chatbot publicly with a live API key without authentication, rate limits, and a quota policy.

## Checks

Run the API smoke tests with `npm test`.

Set `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` in the process environment to select available models. The existing configured defaults are `gemini-3.8-flash` and `gemini-3.6-flash`; check access with your own authorized Gemini account. Tests use a fake provider and do not consume API quota.
