import { upgradeWebSocket } from "@vercel/functions";
import { cookies, headers } from "next/headers";
import { userIdFromToken } from "@/lib/server/http";
import { handleSocket } from "@/lib/server/realtime";

// A socket lives until the function's max duration; clients reconnect with backoff.
export const maxDuration = 300; // Hobby maximum; raise to 800 on Pro

/** On Vercel: upgrade this request to a WebSocket. Locally the same handler is mounted by server.ts. */
export async function GET(req: Request) {
  const h = await headers();
  if (h.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a WebSocket upgrade", { status: 426 });
  const auth = h.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : new URL(req.url).searchParams.get("token") ?? (await cookies()).get("fg_session")?.value;
  const userId = await userIdFromToken(token);
  if (!userId) return new Response("Sign in to continue", { status: 401 });
  return upgradeWebSocket((ws) => handleSocket(ws, userId), { maxPayload: 16 * 1024 });
}
