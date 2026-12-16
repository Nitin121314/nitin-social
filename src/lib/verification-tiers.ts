// src/lib/verification-tiers.ts
// Centralized multi-tier verification policy definitions for Nitin Social.
// Supports NONE, BLUE (personal/notable), RED (business/professional), and GOLD (govt/enterprise/authoritative).
// Note: BLUE uses existing ₹299/30-day Razorpay checkout unchanged.
// RED (₹2,000/30d) and GOLD (₹5,000/30d) are informational prices only with no payment gateway calls.

export const VERIFICATION_TIERS = ["NONE", "BLUE", "RED", "GOLD"] as const;
export const ACTIVE_VERIFICATION_TIERS = ["BLUE", "RED", "GOLD"] as const;

export const ALLOWED_VERIFICATION_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const MAX_VERIFICATION_DOCUMENT_BYTES = 3 * 1024 * 1024; // 3 MB per file

export type VerificationTier = (typeof VERIFICATION_TIERS)[number];
export type ActiveVerificationTier = (typeof ACTIVE_VERIFICATION_TIERS)[number];

export const VERIFICATION_APPLICATION_STATUSES = [
  "DRAFT",
  "PAYMENT_PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
  "REVOKED",
] as const;

export type VerificationApplicationStatus = (typeof VERIFICATION_APPLICATION_STATUSES)[number];

export const VERIFICATION_AUDIT_ACTIONS = [
  "SUBMITTED",
  "DOCUMENT_ADDED",
  "PAYMENT_VERIFIED",
  "DOCUMENT_VIEWED",
  "APPROVED",
  "REJECTED",
  "REVOKED",
  "EXPIRED",
] as const;

export type VerificationAuditAction = (typeof VERIFICATION_AUDIT_ACTIONS)[number];

export interface VerificationTierConfig {
  tier: VerificationTier;
  label: string;
  badgeText: string;
  subtitle: string;
  priceInr: number;
  amountPaise: number;
  currency: "INR";
  durationDays: number;
  informationalOnly: boolean;
  requiresPayment: boolean;
  minDocuments: number;
  maxDocuments: number;
}

export const VERIFICATION_TIER_CONFIG: Record<VerificationTier, VerificationTierConfig> = {
  NONE: {
    tier: "NONE",
    label: "Unverified",
    badgeText: "Unverified",
    subtitle: "Standard unverified account",
    priceInr: 0,
    amountPaise: 0,
    currency: "INR",
    durationDays: 0,
    informationalOnly: false,
    requiresPayment: false,
    minDocuments: 0,
    maxDocuments: 0,
  },
  BLUE: {
    tier: "BLUE",
    label: "Blue Tick",
    badgeText: "Verified",
    subtitle: "Personal identity & public-figure notability verification",
    priceInr: 299,
    amountPaise: 29900,
    currency: "INR",
    durationDays: 30,
    informationalOnly: false,
    requiresPayment: true,
    minDocuments: 1,
    maxDocuments: 1,
  },
  RED: {
    tier: "RED",
    label: "Red Tick",
    badgeText: "Verified Business",
    subtitle: "Verified local shops, professionals, doctors, clinics & businesses",
    priceInr: 2000,
    amountPaise: 200000,
    currency: "INR",
    durationDays: 30,
    informationalOnly: true,
    requiresPayment: false,
    minDocuments: 1,
    maxDocuments: 3,
  },
  GOLD: {
    tier: "GOLD",
    label: "Gold Tick",
    badgeText: "Official Gold Verified",
    subtitle: "Government bodies, officials, major enterprises & national institutions",
    priceInr: 5000,
    amountPaise: 500000,
    currency: "INR",
    durationDays: 30,
    informationalOnly: true,
    requiresPayment: false,
    minDocuments: 2,
    maxDocuments: 5,
  },
};

export const BLUE_DOCUMENT_TYPES = [
  "AADHAAR",
  "PAN",
  "PASSPORT",
  "VOTER_ID",
  "DRIVING_LICENSE",
] as const;

export const RED_DOCUMENT_TYPES = [
  "SHOP_ACT_REGISTRATION",
  "GST_CERTIFICATE",
  "UDYAM_REGISTRATION",
  "TRADE_LICENCE",
  "COI_PARTNERSHIP_DEED",
  "MEDICAL_COUNCIL_REG",
  "CLINICAL_ESTABLISHMENT_LICENCE",
  "PROFESSIONAL_PRACTICE_CERT",
  "FSSAI_LICENCE",
  "TRADEMARK_CERT",
  "OTHER_BUSINESS_PROOF",
] as const;

export const GOLD_DOCUMENT_TYPES = [
  "GOVT_GAZETTE_APPOINTMENT",
  "DEPT_AUTHORIZATION_LETTER",
  "OFFICIAL_SERVICE_ID",
  "MCA_INCORPORATION_FILING",
  "BOARD_AUTHORIZATION_LETTER",
  "STATUTORY_CHARTER_REG",
  "OWNERSHIP_DIRECTORSHIP_PROOF",
  "OTHER_AUTHORITATIVE_PROOF",
] as const;

export const ALL_VERIFICATION_DOCUMENT_TYPES = [
  ...BLUE_DOCUMENT_TYPES,
  ...RED_DOCUMENT_TYPES,
  ...GOLD_DOCUMENT_TYPES,
] as const;

export type VerificationDocumentType = (typeof ALL_VERIFICATION_DOCUMENT_TYPES)[number];

export const VERIFICATION_DOCUMENT_LABELS: Record<VerificationDocumentType, string> = {
  // Blue / Personal Identity
  AADHAAR: "Aadhaar Card",
  PAN: "PAN Card",
  PASSPORT: "Passport",
  VOTER_ID: "Voter ID Card",
  DRIVING_LICENSE: "Driving License",
  // Red / Business & Professional
  SHOP_ACT_REGISTRATION: "Shop & Establishment Certificate",
  GST_CERTIFICATE: "GST Registration Certificate",
  UDYAM_REGISTRATION: "Udyam / MSME Registration",
  TRADE_LICENCE: "Municipal Trade / Business Licence",
  COI_PARTNERSHIP_DEED: "Company Incorporation (COI) / LLP / Partnership Deed",
  MEDICAL_COUNCIL_REG: "Medical Council Registration (NMC / State Council)",
  CLINICAL_ESTABLISHMENT_LICENCE: "Clinical Establishment / Pharmacy / Lab Licence",
  PROFESSIONAL_PRACTICE_CERT: "Professional Practice Certificate (COA / Bar / ICAI / Degree)",
  FSSAI_LICENCE: "FSSAI Food Safety Registration / Licence",
  TRADEMARK_CERT: "Trademark Registration Certificate",
  OTHER_BUSINESS_PROOF: "Other Legitimate Business / Professional Proof",
  // Gold / Official & Institutional
  GOVT_GAZETTE_APPOINTMENT: "Official Government Gazette / Appointment / Posting Order",
  DEPT_AUTHORIZATION_LETTER: "Departmental / Institutional Authorization Letter (Letterhead)",
  OFFICIAL_SERVICE_ID: "Official Government / Service / Organization ID",
  MCA_INCORPORATION_FILING: "MCA / ROC Corporate Filing / Stock Exchange Record",
  BOARD_AUTHORIZATION_LETTER: "Board Resolution / Official Corporate Letterhead Authorization",
  STATUTORY_CHARTER_REG: "Statutory Charter / University Act / PSU Establishment Proof",
  OWNERSHIP_DIRECTORSHIP_PROOF: "Ownership / Directorship (DIN) / Executive Role Proof",
  OTHER_AUTHORITATIVE_PROOF: "Other Authoritative Verifiable Proof",
};

export interface CategoryDefinition {
  value: string;
  label: string;
  description: string;
}

export const BLUE_TICK_CATEGORIES: readonly CategoryDefinition[] = [
  { value: "CREATOR", label: "Digital Creator / Influencer", description: "Content creators and social personalities" },
  { value: "ARTIST", label: "Visual Artist / Designer", description: "Artists, illustrators, and designers" },
  { value: "MUSICIAN", label: "Musician / Singer / Producer", description: "Recording artists and composers" },
  { value: "ATHLETE", label: "Athlete / Sports Professional", description: "Competitive athletes and coaches" },
  { value: "EDUCATOR", label: "Educator / Scholar / Researcher", description: "Teachers, professors, and researchers" },
  { value: "JOURNALIST", label: "Journalist / News Reporter", description: "Accredited journalists and columnists" },
  { value: "GAMING", label: "Gaming / Esports Athlete", description: "Competitive gamers and streamers" },
  { value: "PUBLIC_FIGURE", label: "Public Figure", description: "Recognized public personalities" },
  { value: "ENTERTAINMENT", label: "Actor / Filmmaker / Performer", description: "Film, television, and stage talent" },
  { value: "OTHER_NOTABLE", label: "Other Notable Individual", description: "Other notable individuals" },
];

export const RED_TICK_CATEGORIES = [
  {
    value: "LOCAL_SHOP",
    label: "Local Shop / Retail Store",
    description: "Retail shops, showrooms, salons, and local storefronts",
  },
  {
    value: "RESTAURANT_FOOD",
    label: "Restaurant / Cafe / Food Business",
    description: "Restaurants, bakeries, cloud kitchens, and food outlets",
  },
  {
    value: "DOCTOR_MEDICAL",
    label: "Doctor / Medical Practitioner",
    description: "Licensed doctors, dentists, and healthcare practitioners",
  },
  {
    value: "CLINIC_HEALTHCARE",
    label: "Clinic / Lab / Healthcare Center",
    description: "Clinics, diagnostic centers, nursing homes, and pharmacies",
  },
  {
    value: "ENGINEER_ARCHITECT",
    label: "Engineer / Architect / Technical Practice",
    description: "Licensed engineers, architects, and technical consultancies",
  },
  {
    value: "LAWYER_CA_PROFESSIONAL",
    label: "Advocate / CA / CS / Licensed Professional",
    description: "Registered legal, accounting, and compliance professionals",
  },
  {
    value: "BUSINESSMAN_PROPRIETOR",
    label: "Business Owner / Sole Proprietor",
    description: "Proprietors, traders, wholesalers, and businesspersons",
  },
  {
    value: "PRIVATE_COMPANY_MSME",
    label: "Private Company / LLP / Startup / MSME",
    description: "Incorporated private companies, LLPs, and registered firms",
  },
  {
    value: "LOCAL_BRAND_MANUFACTURER",
    label: "Local Brand / D2C / Manufacturer",
    description: "Regional brands, studios, workshops, and manufacturers",
  },
  {
    value: "OTHER_PROFESSIONAL_BUSINESS",
    label: "Other Commercial / Professional Account",
    description: "Other legitimate registered businesses and professionals",
  },
] as const;

export type RedTickCategory = (typeof RED_TICK_CATEGORIES)[number]["value"];

export const GOLD_TICK_CATEGORIES = [
  {
    value: "GOVT_DEPARTMENT_AGENCY",
    label: "Government Department / Organization",
    description: "Central/State ministries, municipal bodies, police, and statutory agencies",
  },
  {
    value: "GOVT_OFFICIAL",
    label: "Government Official / Office Holder",
    description: "Constitutional, elected, and senior administrative/judicial officials",
  },
  {
    value: "GOVT_BANK_PSU",
    label: "Government Bank / PSU / Public Institution",
    description: "Public sector banks, PSUs, and national financial regulators",
  },
  {
    value: "MAJOR_ENTERPRISE",
    label: "Major National / International Enterprise",
    description: "Listed corporations, conglomerates, and nationally recognized enterprises",
  },
  {
    value: "PROMINENT_BUSINESS_LEADER",
    label: "Prominent Business Leader / Executive",
    description: "Verifiable conglomerate chairpersons, founders, and billionaire-tier leaders",
  },
  {
    value: "MAJOR_INSTITUTION",
    label: "Major Institution / University / Apex Body",
    description: "National universities, apex hospitals, and major research foundations",
  },
] as const;

export type GoldTickCategory = (typeof GOLD_TICK_CATEGORIES)[number]["value"];

/**
 * Each inner array is an OR-group (applicant must supply >=1 document matching that group).
 * Multiple groups represent AND requirements tailored strictly to each category.
 */
export interface CategoryDocumentRule {
  minDocuments: number;
  maxDocuments: number;
  requiredGroups: readonly (readonly VerificationDocumentType[])[];
  optionalTypes: readonly VerificationDocumentType[];
  requirementSummary: string;
}

const PERSONAL_ID_DOCS: readonly VerificationDocumentType[] = [
  "AADHAAR",
  "PAN",
  "PASSPORT",
  "VOTER_ID",
  "DRIVING_LICENSE",
];

export const RED_CATEGORY_DOCUMENT_RULES: Record<RedTickCategory, CategoryDocumentRule> = {
  LOCAL_SHOP: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["SHOP_ACT_REGISTRATION", "TRADE_LICENCE", "UDYAM_REGISTRATION", "GST_CERTIFICATE"],
    ],
    optionalTypes: [...PERSONAL_ID_DOCS, "OTHER_BUSINESS_PROOF"],
    requirementSummary:
      "At least 1 valid business registration (Shop & Establishment, Trade Licence, Udyam, or GST).",
  },
  RESTAURANT_FOOD: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["FSSAI_LICENCE"],
    ],
    optionalTypes: [
      "SHOP_ACT_REGISTRATION",
      "TRADE_LICENCE",
      "GST_CERTIFICATE",
      "UDYAM_REGISTRATION",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "FSSAI Food Safety Registration/Licence required (plus optional Shop Act, Trade Licence, or GST).",
  },
  DOCTOR_MEDICAL: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["MEDICAL_COUNCIL_REG"],
    ],
    optionalTypes: [
      "CLINICAL_ESTABLISHMENT_LICENCE",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "Medical Council Registration (NMC / State Council) required; business tax registrations not required.",
  },
  CLINIC_HEALTHCARE: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["CLINICAL_ESTABLISHMENT_LICENCE", "MEDICAL_COUNCIL_REG", "TRADE_LICENCE"],
    ],
    optionalTypes: [
      "GST_CERTIFICATE",
      "UDYAM_REGISTRATION",
      "SHOP_ACT_REGISTRATION",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "Clinical Establishment / Healthcare Licence or Medical Council Registration required.",
  },
  ENGINEER_ARCHITECT: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      [
        "PROFESSIONAL_PRACTICE_CERT",
        "UDYAM_REGISTRATION",
        "SHOP_ACT_REGISTRATION",
        "GST_CERTIFICATE",
        "COI_PARTNERSHIP_DEED",
      ],
    ],
    optionalTypes: [...PERSONAL_ID_DOCS, "OTHER_BUSINESS_PROOF"],
    requirementSummary:
      "COA/Engineering Practice Certificate or firm/business registration proof required.",
  },
  LAWYER_CA_PROFESSIONAL: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["PROFESSIONAL_PRACTICE_CERT"],
    ],
    optionalTypes: [
      "SHOP_ACT_REGISTRATION",
      "UDYAM_REGISTRATION",
      "GST_CERTIFICATE",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "Bar Council / ICAI / ICSI Certificate of Practice required.",
  },
  BUSINESSMAN_PROPRIETOR: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      [
        "GST_CERTIFICATE",
        "UDYAM_REGISTRATION",
        "SHOP_ACT_REGISTRATION",
        "TRADE_LICENCE",
        "COI_PARTNERSHIP_DEED",
      ],
    ],
    optionalTypes: [...PERSONAL_ID_DOCS, "OTHER_BUSINESS_PROOF"],
    requirementSummary:
      "At least 1 active commercial registration (GST, Udyam, Shop Act, Trade Licence, or Deed).",
  },
  PRIVATE_COMPANY_MSME: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["COI_PARTNERSHIP_DEED", "UDYAM_REGISTRATION", "GST_CERTIFICATE"],
    ],
    optionalTypes: [
      "TRADE_LICENCE",
      "TRADEMARK_CERT",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "Certificate of Incorporation / Partnership Deed, Udyam MSME, or GST Registration required.",
  },
  LOCAL_BRAND_MANUFACTURER: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      ["GST_CERTIFICATE", "UDYAM_REGISTRATION", "COI_PARTNERSHIP_DEED", "TRADEMARK_CERT"],
    ],
    optionalTypes: [
      "FSSAI_LICENCE",
      "SHOP_ACT_REGISTRATION",
      "TRADE_LICENCE",
      ...PERSONAL_ID_DOCS,
      "OTHER_BUSINESS_PROOF",
    ],
    requirementSummary:
      "Business/brand proof (GST, Udyam, COI, or Trademark Registration) required.",
  },
  OTHER_PROFESSIONAL_BUSINESS: {
    minDocuments: 1,
    maxDocuments: 3,
    requiredGroups: [
      [
        "SHOP_ACT_REGISTRATION",
        "UDYAM_REGISTRATION",
        "GST_CERTIFICATE",
        "TRADE_LICENCE",
        "COI_PARTNERSHIP_DEED",
        "PROFESSIONAL_PRACTICE_CERT",
        "OTHER_BUSINESS_PROOF",
      ],
    ],
    optionalTypes: [...PERSONAL_ID_DOCS],
    requirementSummary:
      "At least 1 valid commercial registration, licence, or professional proof required.",
  },
};

export const GOLD_CATEGORY_DOCUMENT_RULES: Record<GoldTickCategory, CategoryDocumentRule> = {
  GOVT_DEPARTMENT_AGENCY: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["GOVT_GAZETTE_APPOINTMENT", "STATUTORY_CHARTER_REG"],
      ["DEPT_AUTHORIZATION_LETTER", "OFFICIAL_SERVICE_ID"],
    ],
    optionalTypes: ["OTHER_AUTHORITATIVE_PROOF", ...PERSONAL_ID_DOCS],
    requirementSummary:
      "Official Gazette/Establishment proof AND departmental authorization letter or official service ID required.",
  },
  GOVT_OFFICIAL: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["GOVT_GAZETTE_APPOINTMENT"],
      ["OFFICIAL_SERVICE_ID", "DEPT_AUTHORIZATION_LETTER", ...PERSONAL_ID_DOCS],
    ],
    optionalTypes: ["OTHER_AUTHORITATIVE_PROOF"],
    requirementSummary:
      "Official Gazette/appointment order AND official service/representative ID required.",
  },
  GOVT_BANK_PSU: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["STATUTORY_CHARTER_REG", "MCA_INCORPORATION_FILING"],
      ["DEPT_AUTHORIZATION_LETTER", "BOARD_AUTHORIZATION_LETTER"],
    ],
    optionalTypes: ["OFFICIAL_SERVICE_ID", "OTHER_AUTHORITATIVE_PROOF", ...PERSONAL_ID_DOCS],
    requirementSummary:
      "Statutory/PSU charter proof AND authorized official representation letter required.",
  },
  MAJOR_ENTERPRISE: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["MCA_INCORPORATION_FILING", "COI_PARTNERSHIP_DEED"],
      ["BOARD_AUTHORIZATION_LETTER", "OWNERSHIP_DIRECTORSHIP_PROOF"],
    ],
    optionalTypes: ["GST_CERTIFICATE", "TRADEMARK_CERT", "OTHER_AUTHORITATIVE_PROOF", ...PERSONAL_ID_DOCS],
    requirementSummary:
      "MCA/ROC corporate registration AND board/executive authorization or directorship proof required.",
  },
  PROMINENT_BUSINESS_LEADER: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["OWNERSHIP_DIRECTORSHIP_PROOF", "MCA_INCORPORATION_FILING"],
      [...PERSONAL_ID_DOCS, "OFFICIAL_SERVICE_ID"],
    ],
    optionalTypes: ["BOARD_AUTHORIZATION_LETTER", "OTHER_AUTHORITATIVE_PROOF"],
    requirementSummary:
      "Public regulatory/MCA directorship proof AND verified government ID required (self-claimed wealth alone is rejected).",
  },
  MAJOR_INSTITUTION: {
    minDocuments: 2,
    maxDocuments: 5,
    requiredGroups: [
      ["STATUTORY_CHARTER_REG", "MCA_INCORPORATION_FILING"],
      ["BOARD_AUTHORIZATION_LETTER", "DEPT_AUTHORIZATION_LETTER"],
    ],
    optionalTypes: ["OFFICIAL_SERVICE_ID", "OTHER_AUTHORITATIVE_PROOF", ...PERSONAL_ID_DOCS],
    requirementSummary:
      "Statutory recognition/charter proof AND registrar/head authorization letter required.",
  },
};

export function isValidVerificationTier(value: unknown): value is VerificationTier {
  return typeof value === "string" && (VERIFICATION_TIERS as readonly string[]).includes(value);
}

export function isActiveVerificationTier(value: unknown): value is ActiveVerificationTier {
  return (
    typeof value === "string" &&
    (ACTIVE_VERIFICATION_TIERS as readonly string[]).includes(value)
  );
}

export function getVerificationTierConfig(tier: VerificationTier): VerificationTierConfig {
  return VERIFICATION_TIER_CONFIG[tier];
}

export function isPaymentRequiredForTier(tier: ActiveVerificationTier): boolean {
  return VERIFICATION_TIER_CONFIG[tier].requiresPayment;
}

/**
 * Safely resolves the effective display tier for a Profile record, keeping
 * legacy Blue Tick accounts (`isVerified: true` with `NONE`/null tier) as `BLUE`.
 */
export function resolveEffectiveProfileTier(profile?: {
  isVerified?: boolean | null;
  verificationTier?: string | null;
} | null): VerificationTier {
  if (!profile) return "NONE";
  if (isActiveVerificationTier(profile.verificationTier)) {
    return profile.verificationTier;
  }
  if (profile.isVerified) {
    return "BLUE";
  }
  return "NONE";
}

const TIER_RANK: Record<VerificationTier, number> = {
  NONE: 0,
  BLUE: 1,
  RED: 2,
  GOLD: 3,
};

/**
 * Allows fresh applications from `NONE` to any tier, and upgrades strictly upward
 * (`BLUE -> RED|GOLD`, `RED -> GOLD`). Same-tier or downgrade applies are disallowed while active.
 */
export function canUpgradeVerificationTier(
  currentTier: VerificationTier,
  targetTier: ActiveVerificationTier
): boolean {
  return TIER_RANK[targetTier] > TIER_RANK[currentTier];
}

export function getCategoryDefinitionsForTier(
  tier: ActiveVerificationTier
): readonly CategoryDefinition[] {
  if (tier === "BLUE") return BLUE_TICK_CATEGORIES;
  if (tier === "RED") return RED_TICK_CATEGORIES;
  return GOLD_TICK_CATEGORIES;
}

export function getCategoryRule(
  tier: ActiveVerificationTier,
  category: string
): CategoryDocumentRule | null {
  if (tier === "BLUE") {
    const validBlue = BLUE_TICK_CATEGORIES.some((c) => c.value === category);
    if (!validBlue) return null;
    return {
      minDocuments: 1,
      maxDocuments: 1,
      requiredGroups: [BLUE_DOCUMENT_TYPES],
      optionalTypes: [],
      requirementSummary: "One valid government-issued photo ID is required.",
    };
  }

  if (tier === "RED") {
    if (!(category in RED_CATEGORY_DOCUMENT_RULES)) return null;
    return RED_CATEGORY_DOCUMENT_RULES[category as RedTickCategory];
  }

  if (!(category in GOLD_CATEGORY_DOCUMENT_RULES)) return null;
  return GOLD_CATEGORY_DOCUMENT_RULES[category as GoldTickCategory];
}

export function getAllowedDocumentTypesForCategory(
  tier: ActiveVerificationTier,
  category: string
): VerificationDocumentType[] {
  const rule = getCategoryRule(tier, category);
  if (!rule) return [];

  const set = new Set<VerificationDocumentType>();
  for (const group of rule.requiredGroups) {
    for (const docType of group) set.add(docType);
  }
  for (const opt of rule.optionalTypes) set.add(opt);
  return Array.from(set);
}

export function validateCategoryDocuments(
  tier: ActiveVerificationTier,
  category: string,
  submittedDocumentTypes: readonly string[]
): { valid: boolean; error?: string } {
  const rule = getCategoryRule(tier, category);
  if (!rule) {
    return { valid: false, error: `Invalid category "${category}" for ${tier} verification.` };
  }

  if (submittedDocumentTypes.length < rule.minDocuments) {
    return {
      valid: false,
      error: `${VERIFICATION_TIER_CONFIG[tier].label} requires at least ${rule.minDocuments} supporting document(s).`,
    };
  }

  if (submittedDocumentTypes.length > rule.maxDocuments) {
    return {
      valid: false,
      error: `${VERIFICATION_TIER_CONFIG[tier].label} accepts at most ${rule.maxDocuments} supporting documents.`,
    };
  }

  const allowed = new Set<string>(getAllowedDocumentTypesForCategory(tier, category));
  for (const docType of submittedDocumentTypes) {
    if (!allowed.has(docType)) {
      return {
        valid: false,
        error: `Document type "${docType}" is not supported for this verification category.`,
      };
    }
  }

  const submittedSet = new Set<string>(submittedDocumentTypes);
  for (const group of rule.requiredGroups) {
    const satisfied = group.some((allowedType) => submittedSet.has(allowedType));
    if (!satisfied) {
      return {
        valid: false,
        error: rule.requirementSummary,
      };
    }
  }

  return { valid: true };
}

export function getEligibleUpgradeTiers(
  currentTier: VerificationTier
): ActiveVerificationTier[] {
  return ACTIVE_VERIFICATION_TIERS.filter((tier) =>
    canUpgradeVerificationTier(currentTier, tier)
  );
}

export function normalizeVerificationExternalUrl(
  input?: string | null,
  platform?: string
): string | null {
  if (!input || typeof input !== "string") return null;
  const val = input.trim();
  if (!val) return null;

  if (/^(javascript|data|vbscript):/i.test(val)) return null;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith("//")) return `https:${val}`;

  const p = platform?.toLowerCase();
  if (p === "instagram") {
    if (/^(www\.)?instagram\.com\//i.test(val)) return `https://${val}`;
    return `https://www.instagram.com/${val.replace(/^@/, "")}`;
  }
  if (p === "youtube") {
    if (/^(www\.)?(youtube\.com|youtu\.be)\//i.test(val)) return `https://${val}`;
    const handle = val.startsWith("@") ? val : `@${val.replace(/^@/, "")}`;
    return `https://www.youtube.com/${handle}`;
  }
  if (p === "twitter" || p === "x") {
    if (/^(www\.)?(twitter\.com|x\.com)\//i.test(val)) return `https://${val}`;
    return `https://x.com/${val.replace(/^@/, "")}`;
  }
  if (p === "linkedin") {
    if (/^(www\.)?linkedin\.com\//i.test(val)) return `https://${val}`;
    return `https://www.linkedin.com/in/${val.replace(/^@/, "")}`;
  }

  return `https://${val}`;
}

export interface RedTierDetails {
  description: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  businessPhone: string;
  businessEmail: string;
  registrationType: string | null;
  registrationNumber: string | null;
}

export interface GoldTierDetails {
  description: string;
  officialDesignation: string;
  officialDomain: string | null;
  officialEmail: string | null;
  registryId: string | null;
  representativeDeclaration: string;
}

const EMAIL_BASIC_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRedTierDetails(
  raw: unknown
): { ok: true; data: RedTierDetails } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Business/professional details are required for Red Tick verification." };
  }

  const obj = raw as Record<string, unknown>;
  const str = (k: string, max = 300) =>
    typeof obj[k] === "string" ? obj[k].trim().slice(0, max) : "";

  const description = str("description", 1000);
  const address = str("address", 300);
  const city = str("city", 100);
  const state = str("state", 100);
  const postalCode = str("postalCode", 30);
  const country = str("country", 100) || "India";
  const businessPhone = str("businessPhone", 30);
  const businessEmail = str("businessEmail", 254).toLowerCase();
  const registrationType = str("registrationType", 80) || null;
  const registrationNumber = str("registrationNumber", 100) || null;

  if (description.length < 20) {
    return {
      ok: false,
      error: "Business/professional description must be at least 20 characters.",
    };
  }
  if (address.length < 5 || city.length < 2 || state.length < 2 || postalCode.length < 3) {
    return {
      ok: false,
      error: "Complete business address (street/shop, city, state, and postal code) is required.",
    };
  }
  if (!/^[+\d\s\-()]{7,25}$/.test(businessPhone)) {
    return { ok: false, error: "Please provide a valid business/professional contact phone number." };
  }
  if (!EMAIL_BASIC_REGEX.test(businessEmail)) {
    return { ok: false, error: "Please provide a valid business/professional contact email." };
  }

  return {
    ok: true,
    data: {
      description,
      address,
      city,
      state,
      postalCode,
      country,
      businessPhone,
      businessEmail,
      registrationType,
      registrationNumber,
    },
  };
}

export function validateGoldTierDetails(
  raw: unknown,
  category: string,
  websiteUrl: string | null,
  publicPresenceNotes: string | null
): { ok: true; data: GoldTierDetails } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Official authority and entity details are required for Gold Tick." };
  }

  const obj = raw as Record<string, unknown>;
  const str = (k: string, max = 300) =>
    typeof obj[k] === "string" ? obj[k].trim().slice(0, max) : "";

  const description = str("description", 1200);
  const officialDesignation = str("officialDesignation", 150);
  const officialDomain = str("officialDomain", 253).toLowerCase() || null;
  const officialEmailRaw = str("officialEmail", 254).toLowerCase();
  const officialEmail = officialEmailRaw || null;
  const registryId = str("registryId", 120) || null;
  const representativeDeclaration = str("representativeDeclaration", 600);

  if (description.length < 20) {
    return {
      ok: false,
      error: "Official organization/leadership description must be at least 20 characters.",
    };
  }
  if (officialDesignation.length < 2) {
    return {
      ok: false,
      error: "Official role, rank, or designation is required for Gold Tick verification.",
    };
  }
  if (officialEmail && !EMAIL_BASIC_REGEX.test(officialEmail)) {
    return { ok: false, error: "Official contact email format is invalid." };
  }
  if (representativeDeclaration.length < 15) {
    return {
      ok: false,
      error: "Authorized representative/official role statement (minimum 15 characters) is required.",
    };
  }
  if (category !== "PROMINENT_BUSINESS_LEADER" && !websiteUrl && !officialDomain) {
    return {
      ok: false,
      error: "An official website URL or official domain is required for government/institutional Gold Tick accounts.",
    };
  }
  if (!publicPresenceNotes || publicPresenceNotes.trim().length < 20) {
    return {
      ok: false,
      error: "Authoritative public verification links/records (minimum 20 characters) are required for Gold Tick.",
    };
  }

  return {
    ok: true,
    data: {
      description,
      officialDesignation,
      officialDomain,
      officialEmail,
      registryId,
      representativeDeclaration,
    },
  };
}
