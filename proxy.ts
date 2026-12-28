// Flood protection (PHASE5_SPEC §5.1): generous for one person, but stops a script hammering saves.
import { NextResponse, type NextRequest } from "next/server";
import { allow, clientKey } from "@/lib/rate-limit";

export function proxy(req: NextRequest) {
  if (req.method === "POST" && !allow(`post:${clientKey(req.headers)}`, 120, 60_000)) {
    return new NextResponse("Too many requests. Please wait a minute.", { status: 429 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
