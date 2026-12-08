# CreatorKit web

React (Vite) client for CreatorKit.

```sh
cp .env.example .env   # optional; defaults work for local dev
npm install
npm run dev            # http://localhost:5173, proxies /api to the API on :4000
npm test               # Vitest + Testing Library
npm run lint           # oxlint
npm run build
```

Start the API (`npm run dev` in `../api`) first; the dev server forwards `/api/*` to it.
