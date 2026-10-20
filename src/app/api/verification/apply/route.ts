import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { encryptDocumentBuffer } from "@/lib/encryption";

const ALLOWED_CATEGORIES = [
  "CREATOR",
  "ARTIST",
  "MUSICIAN",
  "ATHLETE",
  "EDUCATOR",
  "JOURNALIST",
  "GAMING",
  "PUBLIC_FIGURE",
  "ENTERTAINMENT",
  "OTHER_NOTABLE",
] as const;

const ALLOWED_DOCUMENT_TYPES = [
  "AADHAAR",
  "PAN",
  "PASSPORT",
  "VOTER_ID",
  "DRIVING_LICENSE",
] as const;

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024; // 3 MB max

function normalizeExternalUrl(input?: string | null, platform?: string): string | null {
  if (!input || typeof input !== "string") return null;
  const val = input.trim();
  if (!val) return null;

  // Reject dangerous schemes
  if (/^(javascript|data|vbscript):/i.test(val)) return null;

  // Already starts with http:// or https://
  if (/^https?:\/\//i.test(val)) return val;

  // Protocol-relative
  if (val.startsWith("//")) return `https:${val}`;

  const p = platform?.toLowerCase();
  if (p === "instagram") {
    if (/^(www\.)?instagram\.com\//i.test(val)) return `https://${val}`;
    const cleanHandle = val.replace(/^@/, "");
    return `https://www.instagram.com/${cleanHandle}`;
  }

  if (p === "youtube") {
    if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(val)) return `https://${val}`;
    const handle = val.startsWith("@") ? val : `@${val.replace(/^@/, "")}`;
    return `https://www.youtube.com/${handle}`;
  }

  if (p === "twitter" || p === "x") {
    if (/^(www\.)?(twitter\.com|x\.com)\//i.test(val)) return `https://${val}`;
    const cleanHandle = val.replace(/^@/, "");
    return `https://x.com/${cleanHandle}`;
  }

  if (p === "linkedin") {
    if (/^(www\.)?linkedin\.com\//i.test(val)) return `https://${val}`;
    const cleanHandle = val.replace(/^@/, "");
    return `https://www.linkedin.com/in/${cleanHandle}`;
  }

  return `https://${val}`;
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Check if user is already verified
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { isVerified: true },
    });
    if (profile?.isVerified) {
      return NextResponse.json(
        { success: false, error: "Your account is already verified." },
        { status: 400 }
      );
    }

    // Check if user has an application currently under review
    const pendingApp = await prisma.verificationApplication.findFirst({
      where: {
        userId,
        status: "UNDER_REVIEW",
      },
    });
    if (pendingApp) {
      return NextResponse.json(
        { success: false, error: "You already have a Blue Tick verification application under review." },
        { status: 400 }
      );
    }

    // Parse form data
    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ success: false, error: "Invalid form data" }, { status: 400 });
    }

    const fullName = (formData.get("fullName") as string)?.trim();
    const category = (formData.get("category") as string)?.trim().toUpperCase();
    const documentType = (formData.get("documentType") as string)?.trim().toUpperCase();
    const websiteUrlRaw = (formData.get("websiteUrl") as string)?.trim() || null;
    const websiteUrl = normalizeExternalUrl(websiteUrlRaw);
    const socialLinksRaw = formData.get("socialLinks") as string;
    const publicPresenceNotes = (formData.get("publicPresenceNotes") as string)?.trim() || null;
    const justificationReason = (formData.get("justificationReason") as string)?.trim() || null;
    const file = formData.get("documentFile") as File | null;

    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Full legal name is required (minimum 2 characters)." },
        { status: 422 }
      );
    }

    // Category validation - BUSINESS is strictly disallowed for Blue Tick
    if (category === "BUSINESS") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Blue Tick is exclusively for individuals and public figures. Business verification will be supported in the future under Red Tick.",
        },
        { status: 422 }
      );
    }

    if (!ALLOWED_CATEGORIES.includes(category as (typeof ALLOWED_CATEGORIES)[number])) {
      return NextResponse.json(
        { success: false, error: "Invalid Blue Tick category selected." },
        { status: 422 }
      );
    }

    if (!ALLOWED_DOCUMENT_TYPES.includes(documentType as (typeof ALLOWED_DOCUMENT_TYPES)[number])) {
      return NextResponse.json(
        { success: false, error: "Please select a valid government ID document type." },
        { status: 422 }
      );
    }

    // Server-side follower eligibility calculation
    const serverFollowerCount = await prisma.follow.count({
      where: {
        followingId: userId,
        status: "ACCEPTED",
      },
    });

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

    // Document file validation
    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json(
        { success: false, error: "Government ID document file is required." },
        { status: 422 }
      );
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      return NextResponse.json(
        { success: false, error: "Document file size exceeds 3MB limit. Please compress and re-upload." },
        { status: 422 }
      );
    }

    const normalizedMime = file.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.includes(normalizedMime)) {
      return NextResponse.json(
        {
          success: false,
          error: "Unsupported file type. Only JPEG, PNG, WebP images and PDF documents are accepted.",
        },
        { status: 422 }
      );
    }

    // Parse and normalize social links if provided
    let parsedSocialLinks: Record<string, string> | null = null;
    if (socialLinksRaw) {
      try {
        const rawJson = JSON.parse(socialLinksRaw);
        if (typeof rawJson === "object" && rawJson !== null) {
          parsedSocialLinks = {};
          for (const [platform, link] of Object.entries(rawJson)) {
            if (typeof link === "string" && link.trim()) {
              const normalized = normalizeExternalUrl(link, platform);
              if (normalized) {
                parsedSocialLinks[platform] = normalized;
              }
            }
          }
          if (Object.keys(parsedSocialLinks).length === 0) {
            parsedSocialLinks = null;
          }
        }
      } catch {
        parsedSocialLinks = null;
      }
    }

    // Read and encrypt document buffer using AES-256-GCM
    const fileBytes = await file.arrayBuffer();
    const fileBuffer = Buffer.from(fileBytes);
    const encrypted = encryptDocumentBuffer(fileBuffer);

    // Save atomically in database
    const result = await prisma.$transaction(async (tx) => {
      // 0. Safely clean up any prior abandoned, completely un-paid PAYMENT_PENDING drafts for this user.
      // Strict safety: Never delete or touch applications that are UNDER_REVIEW, APPROVED, REJECTED, or EXPIRED,
      // and never touch any application with a successful payment.
      const unpaidDrafts = await tx.verificationApplication.findMany({
        where: {
          userId,
          status: "PAYMENT_PENDING",
          payments: {
            none: {
              status: "SUCCESS",
            },
          },
        },
        select: { id: true },
      });

      if (unpaidDrafts.length > 0) {
        const draftIds = unpaidDrafts.map((d) => d.id);
        await tx.verificationApplication.deleteMany({
          where: { id: { in: draftIds } },
        });
      }

      // 1. Create application record
      const application = await tx.verificationApplication.create({
        data: {
          userId,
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

      // 2. Create document metadata record
      const document = await tx.verificationDocument.create({
        data: {
          applicationId: application.id,
          documentType,
          originalName: file.name.slice(0, 255),
          mimeType: normalizedMime,
          fileSizeBytes: file.size,
        },
      });

      // 3. Create private encrypted binary record
      await tx.verificationDocumentFile.create({
        data: {
          documentId: document.id,
          encryptedData: encrypted.encryptedData,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
        },
      });

      return application;
    });

    return NextResponse.json({
      success: true,
      data: {
        applicationId: result.id,
        applicantType: result.applicantType,
        followerCountAtSubmit: result.followerCountAtSubmit,
        status: result.status,
      },
    });
  } catch (error) {
    console.error("[POST /api/verification/apply Error]", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
