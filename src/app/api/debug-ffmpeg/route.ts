import { NextResponse } from 'next/server';
import ffmpegPath from 'ffmpeg-static';
import { existsSync } from 'fs';
export async function GET() {
  return NextResponse.json({
    path: ffmpegPath,
    exists: ffmpegPath ? existsSync(ffmpegPath as string) : false
  });
}
