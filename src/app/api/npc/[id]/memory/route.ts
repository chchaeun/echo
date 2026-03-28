import { NextRequest } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // TODO: Return memories for this NPC from the session
  return Response.json({
    memories: [],
  });
}
