import { NextRequest } from "next/server";
import { getSession } from "@/lib/session-store";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string; npcId: string }> }
) {
  const { sessionId, npcId } = await params;

  const session = getSession(sessionId);
  if (!session) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  // Check if image is available
  const imageData = session.sceneImages?.get(npcId);

  if (imageData) {
    // Serve the base64 image as PNG
    const base64Data = imageData.replace(/^data:image\/png;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");

    return new Response(buffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
        "Content-Length": buffer.length.toString(),
      },
    });
  }

  // Image not ready yet — generate gradient placeholder
  if (!session.imageGenerationDone) {
    // Still generating — tell client to retry
    const svg = generatePlaceholderSVG(session, npcId);
    return new Response(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Retry-After": "5",
        "Cache-Control": "no-cache",
      },
    });
  }

  // Generation done but image failed — permanent placeholder
  const svg = generatePlaceholderSVG(session, npcId);
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

function generatePlaceholderSVG(
  session: { generatedWorld?: { theme_colors: { primary: string; bg_dark: string } }; generatedNpcs?: { id: string; name: string }[] },
  npcId: string
): string {
  const primary = session.generatedWorld?.theme_colors?.primary || "#4a6fa5";
  const bgDark = session.generatedWorld?.theme_colors?.bg_dark || "#0a0f1a";
  const npc = session.generatedNpcs?.find((n) => n.id === npcId);
  const name = npc?.name || npcId;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${primary}" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="${bgDark}"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <text x="512" y="512" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="48" fill="white" opacity="0.5">${escapeXml(name)}</text>
</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
