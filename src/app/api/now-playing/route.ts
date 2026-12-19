import { NextResponse } from "next/server";
import { getNowPlaying } from "@/lib/spotify/api";

export async function GET() {
  try {
    const data = await getNowPlaying();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[now-playing]", err);
    // Not an empty answer: the page keeps showing what it already has.
    return NextResponse.json({ error: "spotify unavailable" }, { status: 503 });
  }
}
