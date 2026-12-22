# SOPHIA Web Assistant

This directory contains the SOPHIA installable PWA and its Node.js backend. It is intended to be added to the existing `Sophia-ai` repository as a new `sophia-web/` directory; it does not replace the Android starter files or the repository's existing root files.

## Requirements and commands

- Node.js 20 or newer
- No third-party npm dependencies
- `npm test` runs backend API tests.
- `npm run check` checks JavaScript syntax.
- `npm start` starts the combined frontend/backend server. The server uses the host-provided `PORT` or defaults to 4173.

For deployment from the existing repository, set the hosting service's **Root Directory** to `sophia-web`, and its start command to `npm start`.

## Configure AI securely

Set `GEMINI_API_KEY` in the hosting provider's server-side environment/secrets settings, then restart or redeploy the service. The default model is `gemini-2.5-flash`; optionally set `GEMINI_MODEL` to another model available to your API key. Gemini is preferred when configured. The previous Groq and OpenAI integrations remain as fallback options if their server-side keys are present. Never add keys to frontend files, this repository, build arguments, URLs, or logs. No `.env` files are part of this source folder.

The backend sends chat messages and user-approved memories to the configured AI provider. Gemini free-tier availability and request limits depend on the model and current Google AI Studio quota. Date/time replies use the backend clock and do not require an AI key.

## Access control

The API key is only read by the backend, but the chat endpoint does not implement user login. The backend has basic per-IP rate limiting; that is not a substitute for authentication. Restrict access at the hosting layer or add authentication before exposing the service publicly.
