import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";

const http = httpRouter();
auth.addHttpRoutes(http);

// GET /document?id=… with "Authorization: Bearer <session token>": streams the file to a signed-in member.
// The app fetches it and opens it from memory, so no file ever has a permanent public URL.
const cors = () => ({
  "Access-Control-Allow-Origin": process.env.SITE_URL ?? "",
  "Access-Control-Allow-Headers": "Authorization",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Expose-Headers": "Content-Disposition",
  Vary: "Origin",
});

http.route({
  path: "/document",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const doc = await ctx.runQuery(internal.documents.forDownload, { id });
    if (!doc) return new Response("Introuvable", { status: 404, headers: cors() });
    const blob = await ctx.storage.get(doc.storageId);
    if (!blob) return new Response("Introuvable", { status: 404, headers: cors() });
    return new Response(blob, {
      headers: {
        ...cors(),
        "Content-Type": doc.contentType,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }),
});

http.route({ path: "/document", method: "OPTIONS", handler: httpAction(async () => new Response(null, { status: 204, headers: cors() })) });

export default http;
