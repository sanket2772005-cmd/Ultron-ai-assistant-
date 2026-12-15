# ULTRON — Personal AI Assistant

A royal-black and neon-violet personal AI command center built with React, TypeScript, Vite and an Express backend. The project starts with a working interface, local conversation archive, browser voice input/output, server-side AI adapter and a secure provider connection test.

## Requirements

- Node.js 20.11+ (Node 22 LTS recommended)
- npm 10+
- An API key for the provider you choose (optional for exploring the interface; required for live AI chat)

## Quick start

```bash
npm install
cp .env.example .env
```

Edit `.env` and add your own provider key:

```dotenv
PORT=8787
CLIENT_ORIGIN=http://localhost:5173
AI_PROVIDER=openai
OPENAI_API_KEY=your_real_key_here
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1
```

Then start the frontend and backend together:

```bash
npm run dev
```

Open **http://localhost:5173**.

## Production build

```bash
npm run build
```

The Vite frontend is emitted to `dist/`. The Express API is a separate Node process; start it with `npm start` (requires dependencies installed). Deploy the frontend and API behind HTTPS and set `CLIENT_ORIGIN` to the deployed frontend origin. Configure the server environment variables in your hosting provider's secret manager.

## AI provider configuration

The included AI adapter supports:

- `openai` — OpenAI API
- `openai-compatible` — endpoints that implement the OpenAI Chat Completions API shape

Set `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL` and optionally `OPENAI_BASE_URL` in the **server** `.env` file. The browser does not read or receive the saved key. Restart the backend after changing environment variables.

The API Connections screen also offers a one-time connection test. The key typed into that form is sent to the local backend for the test only and is not saved. Live chat uses the server-side `.env` key, not the temporary test field. The app deliberately does not store API keys in localStorage.

To add another provider, implement its request/response mapping in `server/services/ai.ts`, validate its configuration in `server/routes/api.ts`, and add the provider option in the API settings UI.

## Voice

The current browser adapter uses Web Speech APIs when supported by the browser:

- Speech-to-text: `SpeechRecognition` / `webkitSpeechRecognition`
- Text-to-speech: `speechSynthesis`

Voice recognition availability and microphone permissions depend on the browser and secure context (localhost or HTTPS). An external voice API is not configured. Integrate one by creating a voice adapter module and routing audio through the backend; do not put voice service secrets in frontend variables.

## Data and privacy

- Conversations are saved in this browser's `localStorage` under `ultron.conversations.v1`.
- There is no cloud memory or account sync in this starter.
- API credentials are read from server environment variables.
- The temporary connection-test key is not persisted or logged by the app.
- Do not commit `.env`; `.gitignore` excludes it.

## Project structure

```text
ultron/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.js
├── .env.example
├── server/
│   ├── index.ts
│   ├── routes/api.ts
│   └── services/ai.ts
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── styles.css
    ├── components/AICore.tsx
    ├── components/Sidebar.tsx
    ├── services/api.ts
    ├── services/storage.ts
    └── types/index.ts
```

## Notes

- Live chat is not available until a valid server-side provider key is configured.
- The current chat endpoint returns complete responses; token-by-token streaming is a future adapter enhancement.
- The core animation reflects application states (idle, listening, thinking, speaking, error).
- Always use HTTPS in production and restrict API origins appropriately.
