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

## Google Sign-In

To allow any visitor to sign in with their own Google account:

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen for external users.
2. Create an OAuth Client ID of type **Web application**.
3. Add the exact authorized JavaScript origin: `https://sophia-ai-2key.onrender.com`.
4. In Render, add `GOOGLE_CLIENT_ID` with the OAuth Client ID value (not the Gemini API key), then redeploy.

The app uses Google Identity Services to sign in. The backend verifies each Google ID token with Google's token-info endpoint, checks the audience against `GOOGLE_CLIENT_ID`, and requires a verified email. When Google sign-in is configured, chat API requests require a valid Google ID token. The browser stores chats, tasks, and memories locally under a key derived from the signed-in Google account; this separates accounts on the same browser, but does not sync data between devices or provide server-side cloud backups. A Google login does not grant access to the user's Gmail inbox.
