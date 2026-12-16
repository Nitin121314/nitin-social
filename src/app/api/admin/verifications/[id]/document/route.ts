import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { decryptDocumentBuffer } from "@/lib/encryption";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Strict ADMIN authorization check
    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true },
    });

    if (currentUser?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only authorized ADMIN users may view verification documents." },
        { status: 403 }
      );
    }

    const { id: applicationId } = await params;
    const { searchParams } = new URL(req.url);
    const docId = searchParams.get("docId");

    // Fetch document metadata: either by specific docId or by applicationId
    let doc = null;
    if (docId) {
      doc = await prisma.verificationDocument.findUnique({
        where: { id: docId },
        include: {
          fileData: true,
        },
      });
    } else {
      doc = await prisma.verificationDocument.findFirst({
        where: { applicationId },
        include: {
          fileData: true,
        },
        orderBy: { createdAt: "desc" },
      });
    }

    if (!doc || doc.applicationId !== applicationId || !doc.fileData) {
      return NextResponse.json(
        { success: false, error: "Verification document not found." },
        { status: 404 }
      );
    }

    // Decrypt the private AES-256-GCM encrypted document buffer in serverless memory
    const decryptedBuffer = decryptDocumentBuffer(
      Buffer.from(doc.fileData.encryptedData),
      doc.fileData.iv,
      doc.fileData.authTag
    );

    // Record immutable audit trail entry for admin document inspection (never log file contents/secrets)
    await prisma.verificationAuditLog.create({
      data: {
        applicationId,
        actorId: session.user.id,
        action: "DOCUMENT_VIEWED",
        note: `Admin inspected verification document (${doc.documentType}, id: ${doc.id}).`,
      },
    });

    // Stream the decrypted file directly with strict privacy headers
    const safeFilename = doc.originalName.replace(/[^\w.-]/g, "_") || "document";
    const encodedFilename = encodeURIComponent(doc.originalName);

    return new Response(new Uint8Array(decryptedBuffer), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Length": decryptedBuffer.length.toString(),
        "Content-Disposition": `inline; filename="${safeFilename}"; filename*=UTF-8''${encodedFilename}`,
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[GET /api/admin/verifications/[id]/document Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
