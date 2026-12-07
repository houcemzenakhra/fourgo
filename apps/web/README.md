# @fourgo/web

Next.js app: customer web app, driver web app, ops console and the API. See the root README for setup, architecture and deployment.

- `pnpm dev`: Next.js plus the local WebSocket server (`server.mts`)
- `pnpm build && pnpm start`: production build, same server
- `pnpm seed`: migrations plus demo data
- `pnpm e2e`: end-to-end checks against a running server (`BASE=http://localhost:3000`)
