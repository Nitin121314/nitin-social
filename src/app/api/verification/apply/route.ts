import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { encryptDocumentBuffer } from "@/lib/encryption";
import { Prisma } from "@prisma/client";
import {
  ALLOWED_VERIFICATION_MIME_TYPES,
  BLUE_DOCUMENT_TYPES,
  MAX_VERIFICATION_DOCUMENT_BYTES,
  canUpgradeVerificationTier,
  getCategoryRule,
  getVerificationTierConfig,
  isActiveVerificationTier,
  normalizeVerificationExternalUrl,
  validateGoldTierDetails,
  validateRedTierDetails,
  type ActiveVerificationTier,
  type VerificationTier,
} from "@/lib/verification-tiers";
import { syncUserVerificationExpiry } from "@/server/verification";

function parseSocialLinks(raw: unknown): Record<string, string> | null {
  if (!raw) return null;

  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return null;
  }

  const normalizedMap: Record<string, string> = {};
  for (const [platform, link] of Object.entries(obj)) {
    if (typeof link === "string" && link.trim()) {
      const normalized = normalizeVerificationExternalUrl(link, platform);
      if (normalized) {
        normalizedMap[platform] = normalized;
      }
    }
  }

  return Object.keys(normalizedMap).length > 0 ? normalizedMap : null;
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Sync any expired 30-day subscription and resolve current active tier
    const verificationState = await syncUserVerificationExpiry(userId);

    // Block concurrent UNDER_REVIEW applications
    const pendingApp = await prisma.verificationApplication.findFirst({
      where: {
        userId,
        status: "UNDER_REVIEW",
      },
      select: { id: true, tier: true },
    });
    if (pendingApp) {
      const tierLabel =
        pendingApp.tier === "BLUE"
          ? "Blue Tick "
          : pendingApp.tier === "RED"
            ? "Red Tick "
            : pendingApp.tier === "GOLD"
              ? "Gold Tick "
              : "";
      return NextResponse.json(
        {
          success: false,
          error: `You already have a ${tierLabel}verification application under review.`,
        },
        { status: 400 }
      );
    }

    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    const isJsonRequest = contentType.includes("application/json");

    let jsonBody: Record<string, unknown> | null = null;
    let formData: FormData | null = null;

    if (isJsonRequest) {
      const parsed = await req.json().catch(() => null);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ success: false, error: "Invalid JSON payload." }, { status: 400 });
      }
      jsonBody = parsed as Record<string, unknown>;
    } else {
      formData = await req.formData().catch(() => null);
      if (!formData) {
        return NextResponse.json({ success: false, error: "Invalid form data" }, { status: 400 });
      }
    }

    const getField = (name: string): string | null => {
      if (jsonBody) {
        const val = jsonBody[name];
        return typeof val === "string" ? val : null;
      }
      const val = formData?.get(name);
      return typeof val === "string" ? val : null;
    };

    const requestedTierRaw = (getField("tier")?.trim().toUpperCase() || "BLUE");
    if (!isActiveVerificationTier(requestedTierRaw)) {
      return NextResponse.json(
        { success: false, error: "Invalid verification tier specified." },
        { status: 422 }
      );
    }
    const targetTier: ActiveVerificationTier = requestedTierRaw;

    // Enforce upgrade-only eligibility while verified
    if (!canUpgradeVerificationTier(verificationState.verificationTier, targetTier)) {
      const currentCfg = getVerificationTierConfig(verificationState.verificationTier as VerificationTier);
      const targetCfg = getVerificationTierConfig(targetTier);
      if (verificationState.verificationTier === targetTier) {
        return NextResponse.json(
          {
            success: false,
            error:
              targetTier === "BLUE"
                ? "Your account is already verified."
                : `Your account already holds ${currentCfg.label} verification.`,
          },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          success: false,
          error: `Your account currently holds ${currentCfg.label} verification and cannot apply for ${targetCfg.label}.`,
        },
        { status: 400 }
      );
    }

    // Server-side follower count snapshot
    const serverFollowerCount = await prisma.follow.count({
      where: {
        followingId: userId,
        status: "ACCEPTED",
      },
    });

    const fullName = getField("fullName")?.trim() || "";
    const category = getField("category")?.trim().toUpperCase() || "";
    const websiteUrl = normalizeVerificationExternalUrl(getField("websiteUrl"));
    const parsedSocialLinks = parseSocialLinks(
      jsonBody ? jsonBody.socialLinks : formData?.get("socialLinks")
    );
    const publicPresenceNotes = getField("publicPresenceNotes")?.trim() || null;
    const justificationReason = getField("justificationReason")?.trim() || null;

    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Full legal name is required (minimum 2 characters)." },
        { status: 422 }
      );
    }

    // =========================================================================
    // BLUE TICK BRANCH (Preserves single-document FormData + Razorpay flow)
    // =========================================================================
    if (targetTier === "BLUE") {
      if (!formData) {
        return NextResponse.json(
          { success: false, error: "Blue Tick applications require multipart form data with an ID document." },
          { status: 400 }
        );
      }

      if (category === "BUSINESS") {
        return NextResponse.json(
          {
            success: false,
            error:
              "Blue Tick is exclusively for individuals and public figures. Business and professional accounts should apply for Red Tick.",
          },
          { status: 422 }
        );
      }

      if (!getCategoryRule("BLUE", category)) {
        return NextResponse.json(
          { success: false, error: "Invalid Blue Tick category selected." },
          { status: 422 }
        );
      }

      const documentType = (getField("documentType") || "").trim().toUpperCase();
      if (!(BLUE_DOCUMENT_TYPES as readonly string[]).includes(documentType)) {
        return NextResponse.json(
          { success: false, error: "Please select a valid government ID document type." },
          { status: 422 }
        );
      }

      let applicantType = "STANDARD_FOLLOWER_THRESHOLD";
      if (serverFollowerCount < 20000) {
        applicantType = "NOTABLE_PUBLIC_FIGURE";
        if (!justificationReason || justificationReason.length < 20) {
          return NextResponse.json(
            {
              success: false,
              error:
                "Applicants with fewer than 20,000 followers must provide public-figure justification (minimum 20 characters).",
            },
            { status: 422 }
          );
        }
        if (!publicPresenceNotes || publicPresenceNotes.length < 10) {
          return NextResponse.json(
            {
              success: false,
              error:
                "Applicants with fewer than 20,000 followers must provide verifiable public-presence links or media coverage.",
            },
            { status: 422 }
          );
        }
      }

      const file = formData.get("documentFile") as File | null;
      if (!file || typeof file === "string" || file.size === 0) {
        return NextResponse.json(
          { success: false, error: "Government ID document file is required." },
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

      const fileBytes = await file.arrayBuffer();
      const encrypted = encryptDocumentBuffer(Buffer.from(fileBytes));

      const result = await prisma.$transaction(async (tx) => {
        const unpaidDrafts = await tx.verificationApplication.findMany({
          where: {
            userId,
            status: { in: ["DRAFT", "PAYMENT_PENDING"] },
            payments: { none: { status: "SUCCESS" } },
          },
          select: { id: true },
        });

        if (unpaidDrafts.length > 0) {
          await tx.verificationApplication.deleteMany({
            where: { id: { in: unpaidDrafts.map((d) => d.id) } },
          });
        }

        const application = await tx.verificationApplication.create({
          data: {
            userId,
            tier: "BLUE",
            applicantType,
            followerCountAtSubmit: serverFollowerCount,
            fullName,
            category,
            websiteUrl,
            socialLinks: parsedSocialLinks ?? undefined,
            publicPresenceNotes,
            justificationReason,
            status: "PAYMENT_PENDING",
          },
        });

        const document = await tx.verificationDocument.create({
          data: {
            applicationId: application.id,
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
            applicationId: application.id,
            actorId: userId,
            action: "DOCUMENT_ADDED",
            fromStatus: null,
            toStatus: "PAYMENT_PENDING",
            note: "Blue Tick draft and encrypted identity document created awaiting payment.",
          },
        });

        return application;
      });

      return NextResponse.json({
        success: true,
        data: {
          applicationId: result.id,
          tier: result.tier,
          applicantType: result.applicantType,
          followerCountAtSubmit: result.followerCountAtSubmit,
          status: result.status,
          requiresPayment: true,
        },
      });
    }

    // =========================================================================
    // RED & GOLD TICK BRANCH (Draft creation -> /documents -> /submit; NO PAYMENT)
    // =========================================================================
    const rule = getCategoryRule(targetTier, category);
    if (!rule) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid category selected for ${getVerificationTierConfig(targetTier).label}.`,
        },
        { status: 422 }
      );
    }

    const entityName = getField("entityName")?.trim() || "";
    if (entityName.length < 2 || entityName.length > 160) {
      return NextResponse.json(
        {
          success: false,
          error:
            targetTier === "RED"
              ? "Business, clinic, or professional practice name is required (2-160 characters)."
              : "Official organization, institution, or leader entity name is required (2-160 characters).",
        },
        { status: 422 }
      );
    }

    let rawTierDetails: unknown = jsonBody ? jsonBody.tierDetails : null;
    if (!jsonBody && formData) {
      const rawStr = getField("tierDetails");
      if (rawStr) {
        try {
          rawTierDetails = JSON.parse(rawStr);
        } catch {
          return NextResponse.json(
            { success: false, error: "Invalid tierDetails JSON format." },
            { status: 422 }
          );
        }
      }
    }

    let validatedTierDetails: Record<string, unknown>;
    if (targetTier === "RED") {
      const validated = validateRedTierDetails(rawTierDetails);
      if (!validated.ok) {
        return NextResponse.json({ success: false, error: validated.error }, { status: 422 });
      }
      validatedTierDetails = { ...validated.data };
    } else {
      const validated = validateGoldTierDetails(
        rawTierDetails,
        category,
        websiteUrl,
        publicPresenceNotes
      );
      if (!validated.ok) {
        return NextResponse.json({ success: false, error: validated.error }, { status: 422 });
      }
      validatedTierDetails = { ...validated.data };
    }

    const applicantType =
      targetTier === "RED" ? "BUSINESS_PROFESSIONAL" : "OFFICIAL_INSTITUTIONAL";

    const result = await prisma.$transaction(async (tx) => {
      const unpaidDrafts = await tx.verificationApplication.findMany({
        where: {
          userId,
          status: { in: ["DRAFT", "PAYMENT_PENDING"] },
          payments: { none: { status: "SUCCESS" } },
        },
        select: { id: true },
      });

      if (unpaidDrafts.length > 0) {
        await tx.verificationApplication.deleteMany({
          where: { id: { in: unpaidDrafts.map((d) => d.id) } },
        });
      }

      const application = await tx.verificationApplication.create({
        data: {
          userId,
          tier: targetTier,
          applicantType,
          followerCountAtSubmit: serverFollowerCount,
          fullName,
          entityName,
          category,
          websiteUrl,
          socialLinks: parsedSocialLinks ?? undefined,
          publicPresenceNotes,
          justificationReason,
          tierDetails: validatedTierDetails as Prisma.InputJsonValue,
          status: "DRAFT",
        },
      });

      return application;
    });

    return NextResponse.json({
      success: true,
      data: {
        applicationId: result.id,
        tier: result.tier,
        applicantType: result.applicantType,
        entityName: result.entityName,
        category: result.category,
        followerCountAtSubmit: result.followerCountAtSubmit,
        status: result.status,
        documentCount: 0,
        minDocuments: rule.minDocuments,
        maxDocuments: rule.maxDocuments,
        requiresPayment: false,
      },
    });
  } catch (error) {
    console.error("[POST /api/verification/apply Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
