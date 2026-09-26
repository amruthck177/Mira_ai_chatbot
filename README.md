# Mira AI Chatbot

A small, responsive AI chat app. The browser talks to a local Express server, which keeps the Gemini API key out of frontend code.

## Run locally

1. Install [Node.js 18 or newer](https://nodejs.org/).
2. Install dependencies with `npm install`.
3. On Windows, run `npm run secure-key`. The command encrypts the current key from `.env.example` if present; otherwise it prompts for a key without echoing it. Keys are protected with Windows DPAPI for your account and saved in `.gemini-key.dpapi`.
4. Create a key in [Google AI Studio](https://aistudio.google.com/apikey) if you need to replace the exposed key.
5. Start the app with `npm start` and open `http://localhost:3000`.

The encrypted key file is ignored by Git and can only be decrypted by your Windows account on this machine. The key is decrypted in server memory when Mira starts. To rotate it, run `npm run secure-key` again and enter the replacement key. Restart Mira afterward. For non-Windows deployments, provide `GEMINI_API_KEY` through the hosting platform's secret manager.

## Checks

Run the API smoke tests with `npm test`.

Set `GEMINI_MODEL` in `.env` to use another Gemini model. The default is `gemini-2.5-flash`.