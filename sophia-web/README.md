# SOPHIA Web Assistant

This directory contains the SOPHIA installable PWA and its Node.js backend. It is intended to be added to the existing `Sophia-ai` repository as a new `sophia-web/` directory; it does not replace the Android starter files or the repository's existing root files.

## Requirements and commands

- Node.js 20 or newer
- No third-party npm dependencies
- `npm test` runs backend API tests.
- `npm run check` checks JavaScript syntax.
- `npm start` starts the combined frontend/backend server. The server uses the host-provided `PORT` or defaults to 4173.

For deployment from the existing repository, set the hosting service's **Root Directory** to `sophia-web`, and its start command to `npm start`.

## Configure Gemini AI securely

SOPHIA already supports Gemini on the server. To turn on its AI chat, create a Gemini API key in [Google AI Studio](https://aistudio.google.com/app/apikey), then add it in Render under the service's **Environment** settings:

- `GEMINI_API_KEY` = the secret key copied from Google AI Studio
- `GEMINI_MODEL` = `gemini-2.5-flash` (optional; this is the default)

Save the changes and let Render redeploy. The backend checks for `GEMINI_API_KEY` first, so Gemini is preferred when configured. The previous Groq and OpenAI integrations remain as fallback options if their server-side keys are present.

**Important:** `GOOGLE_CLIENT_ID` is only for Google sign-in. It is not an AI key and cannot power chat. Keep the Gemini API key only in Render's server-side Environment settings. Never add it to frontend files, this repository, build arguments, URLs, screenshots, or logs. Do not send the key to anyone.

The backend sends chat messages and user-approved memories to the configured AI provider. Gemini free-tier availability and request limits depend on the model, region, account and current Google AI Studio quota; free use is not unlimited and may be rate-limited. Date/time replies use the backend clock and do not require an AI key.

## Google Sign-In

To allow visitors to sign in with their own Google accounts:

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen for **External** users.
2. Create an OAuth Client ID of type **Web application**.
3. Add the exact authorized JavaScript origin: `https://sophia-ai-2key.onrender.com`.
4. In Render, add `GOOGLE_CLIENT_ID` with the OAuth Client ID value (not the Gemini API key), then redeploy.

The app uses Google Identity Services to sign in. The backend verifies each Google ID token with Google's token-info endpoint, checks the audience against `GOOGLE_CLIENT_ID`, and requires a verified email. When Google sign-in is configured, chat API requests require a valid Google ID token. The browser stores chats, tasks, and memories locally under a key derived from the signed-in Google account; this separates accounts on the same browser, but does not sync data between devices or provide server-side cloud backups. A Google login does not grant access to the user's Gmail inbox.

## Confirm that SOPHIA is ready

1. Open `https://sophia-ai-2key.onrender.com/api/status`. It should report `server: "online"`, `aiConfigured: true`, and `provider: "gemini"`.
2. Sign in to SOPHIA and send a short message such as `বাংলায় উত্তর দাও: তোমার নাম কী?`.
3. A real answer confirms the key works. If the status reports Gemini but chat fails, check the Render logs and the AI Studio quota/key permissions. The status endpoint reports configuration presence; the successful chat test confirms an actual provider response.
