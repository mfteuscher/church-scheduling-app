import { toNextJsHandler } from "better-auth/next-js";
import { authConfigured, getAuth } from "@/lib/auth";
import { json } from "@/lib/http";
export const runtime = "nodejs";
async function handle(request: Request) {
  if (!authConfigured())
    return json({ error: "Sign-in is not available yet." }, 503);
  const handlers = toNextJsHandler(getAuth());
  return request.method === "GET"
    ? handlers.GET(request)
    : handlers.POST(request);
}
export { handle as GET, handle as POST };
