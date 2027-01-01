# CreatorKit web

React (Vite) client for CreatorKit, an AI content studio that turns one idea or transcript
into a week of posts, scripts, hooks, captions and a content calendar.

It talks to the CreatorKit API ([CreatorKit-api](https://github.com/hansikhagarine31/CreatorKit-api)).
Content jobs are processed by [CreatorKit-agents](https://github.com/hansikhagarine31/CreatorKit-agents);
the web app never calls the agents service directly, it polls `GET /jobs/:id` on the API.

## Setup

Requires Node.js 22 or later.

```sh
npm install
cp .env.example .env   # optional: the defaults work for local development
```

## Environment variables

Set in `.env` (see `.env.example`). Never commit `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:4000` | Base URL the browser uses for API calls. Unset, the browser calls the API directly, which must list this app's origin in its `CORS_ORIGIN`. Set to `/api` to go through the Vite dev proxy instead. Read at build time. |
| `API_PROXY_TARGET` | `http://localhost:4000` | Where the Vite dev proxy forwards `/api/*` requests (dev server only). |
| `VITE_CONTACT_EMAIL` | (empty) | Contact address on the privacy page. |

## Screens added in steps 9 to 13

- **Your identity** (`/settings/identity`): who you are, your topics, what never to post, your city.
- **Analytics**: whether your reach dropped, help recovering, and your best posting time in IST.
- **Instagram** (`/settings/instagram`, `/instagram/callback`): connect an account. Posting and
  results are inside a calendar entry, once an account is connected.

`Dockerfile` and `Caddyfile` build the site for production; see `docs/DEPLOY.md` in CreatorKit-api.

## Run

Start the API first, then:

```sh
npm run dev            # http://localhost:5173
npm run build          # production build in dist/
npm run preview        # serve the build locally
```

## Test and lint

```sh
npm test               # Vitest + Testing Library (tests run with VITE_API_URL=/api)
npm run test:watch
npm run lint           # oxlint
```
