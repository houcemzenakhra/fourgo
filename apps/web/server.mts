/**
 * Local and self-hosted server: Next.js plus the WebSocket endpoint at /api/ws.
 * On Vercel this file is not used; app/api/ws/route.ts upgrades the socket inside a function instead.
 * Both paths call the same handleSocket(), so behaviour is identical.
 *
 *   pnpm dev    → this file in dev mode (Turbopack)
 *   pnpm start  → this file in production mode, after `pnpm build`
 * Run with `--conditions react-server` (set in package.json) so "server-only" modules load outside Next.
 */
import http from "node:http";
import { parse } from "node:url";
import next from "next";
import { WebSocketServer } from "ws";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const app = next({ dev, turbopack: dev, port, hostname: "localhost" });
const handle = app.getRequestHandler();

await app.prepare();
const { userIdFromToken } = await import("./src/lib/server/http.ts");
const { handleSocket } = await import("./src/lib/server/realtime.ts");
const upgradeNext = app.getUpgradeHandler();
// Next attaches its own "upgrade" listener on the first request and would close /api/ws sockets.
// We route upgrades ourselves (HMR and anything else still go to Next below), so turn that off.
(app as unknown as { didWebSocketSetup: boolean }).didWebSocketSetup = true;
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

const cookie = (header: string | undefined, name: string) =>
  header?.split(";").map((c) => c.trim().split("=")).find(([k]) => k === name)?.[1];

const server = http.createServer((req, res) => handle(req, res, parse(req.url ?? "/", true)));
server.on("upgrade", async (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/api/ws") return upgradeNext(req, socket, head);
  const auth = req.headers.authorization;
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : url.searchParams.get("token") ?? cookie(req.headers.cookie, "fg_session");
  const userId = await userIdFromToken(token).catch((e: Error) => { console.error("[ws] auth", e.message); return null; });
  if (!userId) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    handleSocket(ws, userId).catch((e: Error) => { console.error("[ws]", e.message); ws.close(1011); });
  });
});

server.listen(port, () => console.log(`▲ Fourgo ready on http://localhost:${port} (${dev ? "dev" : "production"})`));
