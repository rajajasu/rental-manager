import { readStored, verifyToken } from "@/lib/files";

export const dynamic = "force-dynamic";

// Serves a private file when the link's signature is valid and has not expired.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const relPath = verifyToken(token);
  if (!relPath) return new Response("This link has expired. Go back and open the file again.", { status: 403 });

  const file = await readStored(relPath);
  if (!file) return new Response("File not found.", { status: 404 });

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
