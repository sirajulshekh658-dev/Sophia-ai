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

Set `OPENAI_API_KEY` in the hosting provider's server-side environment/secrets settings, then restart or redeploy the service. Optionally set `OPENAI_MODEL` (default: `gpt-4o-mini`). Never add keys to frontend files, this repository, build arguments, URLs, or logs. No `.env` files are part of this source folder.

The backend sends chat messages and user-approved memories to OpenAI. Usage may incur charges. Date/time replies use the backend clock and do not require the AI key.

## Access control

The API key is only read by the backend, but the chat endpoint does not implement user login. The backend has basic per-IP rate limiting; that is not a substitute for authentication. Restrict access at the hosting layer or add authentication before exposing the service publicly.
