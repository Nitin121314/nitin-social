import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { encryptDocumentBuffer } from "@/lib/encryption";
import {
  ALLOWED_VERIFICATION_MIME_TYPES,
  MAX_VERIFICATION_DOCUMENT_BYTES,
  VERIFICATION_TIER_CONFIG,
  getAllowedDocumentTypesForCategory,
  type ActiveVerificationTier,
} from "@/lib/verification-tiers";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ success: false, error: "Invalid form data." }, { status: 400 });
    }

    const applicationIdRaw = formData.get("applicationId");
    const documentTypeRaw = formData.get("documentType");
    const file = formData.get("documentFile") as File | null;

    const applicationId = typeof applicationIdRaw === "string" ? applicationIdRaw.trim() : "";
    const documentType =
      typeof documentTypeRaw === "string" ? documentTypeRaw.trim().toUpperCase() : "";

    if (!applicationId) {
      return NextResponse.json(
        { success: false, error: "applicationId is required." },
        { status: 422 }
      );
    }

    const application = await prisma.verificationApplication.findUnique({
      where: { id: applicationId },
      select: {
        id: true,
        userId: true,
        tier: true,
        category: true,
        status: true,
        _count: {
          select: { documents: true },
        },
      },
    });

    if (!application || application.userId !== userId) {
      return NextResponse.json(
        { success: false, error: "Verification draft application not found." },
        { status: 404 }
      );
    }

    if (application.tier !== "RED" && application.tier !== "GOLD") {
      return NextResponse.json(
        {
          success: false,
          error: "Additional supporting documents are supported only for Red Tick and Gold Tick drafts.",
        },
        { status: 400 }
      );
    }

    if (application.status !== "DRAFT") {
      return NextResponse.json(
        {
          success: false,
          error: "Documents can only be uploaded while the application is in DRAFT status.",
        },
        { status: 400 }
      );
    }

    const tier = application.tier as ActiveVerificationTier;
    const allowedDocTypes = getAllowedDocumentTypesForCategory(tier, application.category);
    if (!allowedDocTypes.includes(documentType as (typeof allowedDocTypes)[number])) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid supporting document type for this verification category.",
        },
        { status: 422 }
      );
    }

    const maxDocs = VERIFICATION_TIER_CONFIG[tier].maxDocuments;
    if (application._count.documents >= maxDocs) {
      return NextResponse.json(
        {
          success: false,
          error: `${VERIFICATION_TIER_CONFIG[tier].label} allows at most ${maxDocs} supporting documents.`,
        },
        { status: 400 }
      );
    }

    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json(
        { success: false, error: "Supporting document file is required." },
        { status: 422 }
      );
    }

    if (file.size > MAX_VERIFICATION_DOCUMENT_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: "Document file size exceeds 3MB limit. Please compress and re-upload.",
        },
        { status: 422 }
      );
    }

    const normalizedMime = file.type.split(";")[0].trim().toLowerCase();
    if (!(ALLOWED_VERIFICATION_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
      return NextResponse.json(
        {
          success: false,
          error: "Unsupported file type. Only JPEG, PNG, WebP images and PDF documents are accepted.",
        },
        { status: 422 }
      );
    }

    // Encrypt strictly into PostgreSQL binary storage — never Blob or filesystem
    const fileBytes = await file.arrayBuffer();
    const encrypted = encryptDocumentBuffer(Buffer.from(fileBytes));

    const created = await prisma.$transaction(async (tx) => {
      const currentApp = await tx.verificationApplication.findUnique({
        where: { id: applicationId },
        select: {
          userId: true,
          status: true,
          _count: { select: { documents: true } },
        },
      });

      if (!currentApp || currentApp.userId !== userId || currentApp.status !== "DRAFT") {
        throw new Error("STATE_CONFLICT");
      }

      if (currentApp._count.documents >= maxDocs) {
        throw new Error("DOC_LIMIT_EXCEEDED");
      }

      const document = await tx.verificationDocument.create({
        data: {
          applicationId,
          documentType,
          originalName: file.name.slice(0, 255),
          mimeType: normalizedMime,
          fileSizeBytes: file.size,
        },
      });

      await tx.verificationDocumentFile.create({
        data: {
          documentId: document.id,
          encryptedData: encrypted.encryptedData,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
        },
      });

      await tx.verificationAuditLog.create({
        data: {
          applicationId,
          actorId: userId,
          action: "DOCUMENT_ADDED",
          fromStatus: "DRAFT",
          toStatus: "DRAFT",
          note: `Added encrypted supporting document (${documentType}).`,
        },
      });

      return {
        document,
        documentCount: currentApp._count.documents + 1,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        applicationId,
        documentId: created.document.id,
        documentType: created.document.documentType,
        originalName: created.document.originalName,
        mimeType: created.document.mimeType,
        fileSizeBytes: created.document.fileSizeBytes,
        documentCount: created.documentCount,
        maxDocuments: maxDocs,
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "STATE_CONFLICT") {
        return NextResponse.json(
          { success: false, error: "Draft application is no longer editable." },
          { status: 409 }
        );
      }
      if (error.message === "DOC_LIMIT_EXCEEDED") {
        return NextResponse.json(
          { success: false, error: "Maximum document count for this tier has been reached." },
          { status: 400 }
        );
      }
    }
    console.error("[POST /api/verification/documents Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const { searchParams } = new URL(req.url);
    let applicationId = searchParams.get("applicationId")?.trim() || "";
    let documentId = searchParams.get("documentId")?.trim() || "";

    if (!applicationId || !documentId) {
      const body = await req.json().catch(() => null);
      if (body && typeof body === "object") {
        const obj = body as Record<string, unknown>;
        if (typeof obj.applicationId === "string") applicationId = obj.applicationId.trim();
        if (typeof obj.documentId === "string") documentId = obj.documentId.trim();
      }
    }

    if (!applicationId || !documentId) {
      return NextResponse.json(
        { success: false, error: "applicationId and documentId are required." },
        { status: 422 }
      );
    }

    const doc = await prisma.verificationDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        applicationId: true,
        application: {
          select: {
            userId: true,
            tier: true,
            status: true,
          },
        },
      },
    });

    if (!doc || doc.applicationId !== applicationId || doc.application.userId !== userId) {
      return NextResponse.json(
        { success: false, error: "Verification document not found." },
        { status: 404 }
      );
    }

    if (doc.application.tier !== "RED" && doc.application.tier !== "GOLD") {
      return NextResponse.json(
        { success: false, error: "Cannot delete Blue Tick document." },
        { status: 400 }
      );
    }

    if (doc.application.status !== "DRAFT") {
      return NextResponse.json(
        { success: false, error: "Documents can only be removed while the application is in DRAFT status." },
        { status: 400 }
      );
    }

    const remainingCount = await prisma.$transaction(async (tx) => {
      await tx.verificationDocument.delete({
        where: { id: documentId },
      });

      return tx.verificationDocument.count({
        where: { applicationId },
      });
    });

    return NextResponse.json({
      success: true,
      data: {
        applicationId,
        deletedDocumentId: documentId,
        documentCount: remainingCount,
      },
    });
  } catch (error) {
    console.error("[DELETE /api/verification/documents Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
