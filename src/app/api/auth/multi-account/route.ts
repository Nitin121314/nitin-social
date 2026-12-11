import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { decode } from "next-auth/jwt";
import { db } from "@/server/db/prisma";

async function getActiveTokenString() {
  const cookieStore = await cookies();
  return cookieStore.get("__Secure-next-auth.session-token")?.value || cookieStore.get("next-auth.session-token")?.value;
}

function getSessionCookieName() {
  return process.env.NODE_ENV === "production" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
}

const PREFIX = "nitin_acc_";
const SECRET = process.env.NEXTAUTH_SECRET || "";

export async function GET() {
  const cookieStore = await cookies();
  const allCookies = cookieStore.getAll();
  
  const activeRawToken = await getActiveTokenString();
  let activeDecoded = null;

  if (activeRawToken) {
    try {
      activeDecoded = await decode({ token: activeRawToken, secret: SECRET });
    } catch (e) {
      console.error("Failed to decode active token", e);
    }
  }

  const accounts: any[] = [];
  const response = NextResponse.json({ accounts });

  // Sync active token to its fragment cookie
  if (activeDecoded && activeDecoded.id && !activeDecoded.revoked) {
    response.cookies.set(`${PREFIX}${activeDecoded.id}`, activeRawToken!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });
  }

  // Find all saved accounts
  for (const cookie of allCookies) {
    if (cookie.name.startsWith(PREFIX)) {
      try {
        const decoded = await decode({ token: cookie.value, secret: SECRET });
        if (decoded && decoded.id && !decoded.revoked) {
          const isCurrent = activeDecoded?.id === decoded.id;
          // Avoid pushing duplicates if we are syncing the active token right now
          if (!accounts.some(a => a.id === decoded.id)) {
            accounts.push({
              id: decoded.id,
              username: decoded.username,
              name: decoded.name,
              image: decoded.picture || (decoded as any).image,
              isCurrent,
            });
          }
        } else {
          // Invalid/expired token, clear it
          response.cookies.delete(cookie.name);
        }
      } catch (e) {
        // Clear corrupt cookie
        response.cookies.delete(cookie.name);
      }
    }
  }

  // Update response payload to contain all gathered accounts
  // (We modify the json body after processing cookies)
  return NextResponse.json({ accounts });
}

export async function POST(req: Request) {
  try {
    const { action, userId } = await req.json();
    const cookieStore = await cookies();
    const response = NextResponse.json({ success: true });

    if (action === "sync") {
      const activeRawToken = await getActiveTokenString();
      if (activeRawToken) {
        const activeDecoded = await decode({ token: activeRawToken, secret: SECRET });
        if (activeDecoded?.id && !activeDecoded.revoked) {
          response.cookies.set(`${PREFIX}${activeDecoded.id}`, activeRawToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            path: "/",
            sameSite: "lax",
            maxAge: 30 * 24 * 60 * 60,
          });
        }
      }
      return response;
    }

    if (action === "switch") {
      if (!userId || typeof userId !== "string") {
        return NextResponse.json({ error: "Missing userId" }, { status: 400 });
      }
      const savedToken = cookieStore.get(`${PREFIX}${userId}`)?.value;
      if (!savedToken) return NextResponse.json({ error: "Saved account not found" }, { status: 404 });

      // Verify it's still valid
      const decoded = await decode({ token: savedToken, secret: SECRET });
      if (!decoded || typeof decoded.id !== "string" || !decoded.id || decoded.revoked) {
        const invalidRes = NextResponse.json({ error: "Token expired or invalid" }, { status: 401 });
        invalidRes.cookies.delete(`${PREFIX}${userId}`);
        return invalidRes;
      }

      // Verify target user exists and is not BANNED before restoring session
      const targetUser = await db.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, role: true },
      });

      if (!targetUser || targetUser.role === "BANNED") {
        const bannedRes = NextResponse.json({ error: "Unable to switch account" }, { status: 403 });
        bannedRes.cookies.delete(`${PREFIX}${userId}`);
        return bannedRes;
      }

      // Overwrite active session
      response.cookies.set(getSessionCookieName(), savedToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        path: "/",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60,
      });

      return response;
    }

    if (action === "remove") {
      if (!userId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });
      response.cookies.delete(`${PREFIX}${userId}`);
      
      const activeRawToken = await getActiveTokenString();
      if (activeRawToken) {
        const activeDecoded = await decode({ token: activeRawToken, secret: SECRET });
        if (activeDecoded?.id === userId) {
          response.cookies.delete(getSessionCookieName());
        }
      }
      return response;
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Multi-account POST error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
