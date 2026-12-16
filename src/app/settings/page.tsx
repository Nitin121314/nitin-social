"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  User, Lock, Bell, Shield, Eye, Users, Activity,
  HelpCircle, Info, LogOut, Trash2, ChevronRight,
  Camera, Globe, Film, MessageSquare, Heart, UserCheck,
  UserX, VolumeX, AlertTriangle, CheckCircle2, X,
  Smartphone, BookOpen, FileText, Loader2, EyeOff, Palette, Mail, ShieldAlert
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog";
import { useTheme } from "next-themes";
import { VerificationBadge } from "@/components/ui/VerificationBadge";
import {
  getVerificationTierConfig,
  resolveEffectiveProfileTier,
} from "@/lib/verification-tiers";
import {
  changePasswordAction,
  deleteAccountAction,
  unblockUserAction,
  unmuteUserAction,
  unrestrictUserAction,
} from "@/app/actions/settings";

// ─── Types ─────────────────────────────────────────────────────────────────────
interface UserData {
  id: string;
  name: string | null;
  username: string | null;
  email: string | null;
  emailVerified: boolean;
  image: string | null;
  createdAt: string;
  profile: {
    bio: string | null;
    website: string | null;
    gender: string | null;
    isPrivate: boolean;
    isVerified: boolean;
    verificationTier?: string | null;
  } | null;
  settings: {
    pushNotifications: boolean;
    emailNotifications: boolean;
    activityStatus: boolean;
    readReceipts: boolean;
    autoplayVideos: boolean;
    theme: string;
    language: string;
    storyPrivacy: string;
    storyRepliesPrivacy: string;
  } | null;
  blocking: Array<{ blocked: { id: string; username: string | null; name: string | null; image: string | null } }>;
  muted: Array<{ muted: { id: string; username: string | null; name: string | null; image: string | null } }>;
  restricted: Array<{ id: string; username: string | null; name: string | null; image: string | null }>;
  _count: { posts: number; followers: number; following: number; savedPosts: number };
}

// ─── Toggle Component ───────────────────────────────────────────────────────────
function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? "bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.5)]" : "bg-zinc-700"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// ─── SettingRow Component ───────────────────────────────────────────────────────
function SettingRow({
  icon: Icon,
  title,
  description,
  right,
  onClick,
}: {
  icon?: React.ElementType;
  title: string;
  description?: string | React.ReactNode;
  right?: React.ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`flex items-center justify-between gap-4 p-4 rounded-2xl transition-colors w-full text-left ${
        onClick ? "hover:bg-white/5 cursor-pointer active:scale-[0.99]" : ""
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="flex-shrink-0 h-9 w-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
            <Icon className="h-4 w-4 text-white/60" />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">{title}</p>
          {description && <div className="text-xs text-white/50 mt-0.5 leading-relaxed">{description}</div>}
        </div>
      </div>
      <div className="flex-shrink-0">{right ?? (onClick && <ChevronRight className="h-4 w-4 text-white/30" />)}</div>
    </Tag>
  );
}

// ─── Section Card ───────────────────────────────────────────────────────────────
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="glass-panel rounded-3xl border border-white/10 shadow-3d overflow-hidden relative mb-4">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 pointer-events-none" />
      <div className="relative z-10">
        <div className="px-5 pt-5 pb-2">
          <h2 className="text-xs font-bold text-white/40 uppercase tracking-widest">{title}</h2>
        </div>
        <div className="divide-y divide-white/5">{children}</div>
      </div>
    </div>
  );
}

// ─── Nav Items ─────────────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { id: "account",      label: "Account",          icon: User },
  { id: "verification", label: "Verification (Blue Tick)", icon: CheckCircle2 },
  { id: "privacy",      label: "Privacy",           icon: Lock },
  { id: "security",     label: "Security",          icon: Shield },
  { id: "notifications",label: "Notifications",     icon: Bell },
  { id: "content",      label: "Content & Media",   icon: Film },
  { id: "messages",     label: "Messages",          icon: MessageSquare },
  { id: "connections",  label: "Blocked & Muted",   icon: Users },
  { id: "activity",     label: "Activity",          icon: Activity },
  { id: "appearance",   label: "Appearance",        icon: Palette },
  { id: "help",         label: "Help & Support",    icon: HelpCircle },
  { id: "about",        label: "About",             icon: Info },
];

// ─── Main Component ─────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("account");
  const [mobileView, setMobileView] = useState<"nav" | "section">("nav");
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // password change
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  // logout dialog
  const [logoutOpen, setLogoutOpen] = useState(false);

  // delete account dialog
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);

  // add / change email OTP dialog
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailStep, setEmailStep] = useState<"form" | "otp">("form");
  const [emailInput, setEmailInput] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = setTimeout(() => {
      setEmailCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [emailCooldown]);

  const fetchSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (json.success) setUserData(json.data);
    } catch {
      toast.error("Failed to load settings.");
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user?.id) fetchSettings();
  }, [session, fetchSettings]);

  // Auto-save a boolean setting
  const saveSetting = async (key: string, value: boolean | string) => {
    setSavingKey(key);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setUserData((prev) => {
        if (!prev) return prev;
        if (key === "isPrivate") return { ...prev, profile: { ...prev.profile!, isPrivate: value as boolean } };
        return { ...prev, settings: { ...prev.settings!, [key]: value } as unknown as UserData["settings"] };
      });
      toast.success("Setting saved.");
    } catch (e: unknown) {
      toast.error("Could not save setting. Please try again.");
    } finally {
      setSavingKey(null);
    }
  };

  const handleChangePassword = async () => {
    if (newPw !== confirmPw) { toast.error("New passwords do not match."); return; }
    if (newPw.length < 8) { toast.error("Password must be at least 8 characters."); return; }
    setPwLoading(true);
    try {
      await changePasswordAction(currentPw, newPw);
      toast.success("Password changed successfully!");
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to change password.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/login" });
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) { toast.error("Please enter your password."); return; }
    setDeleteLoading(true);
    try {
      await deleteAccountAction(deletePassword);
      toast.success("Account deleted.");
      await signOut({ callbackUrl: "/login" });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to delete account.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const hasVerifiedEmail = Boolean(userData?.email && userData?.emailVerified);

  const resetEmailDialogState = () => {
    setEmailStep("form");
    setEmailInput("");
    setEmailCurrentPassword("");
    setEmailOtp("");
    setEmailCooldown(0);
    setEmailError("");
  };

  const handleEmailDialogOpenChange = (open: boolean) => {
    setEmailDialogOpen(open);
    if (!open) {
      resetEmailDialogState();
    }
  };

  const handleOpenEmailDialog = () => {
    resetEmailDialogState();
    if (userData?.email && !userData.emailVerified) {
      setEmailInput(userData.email);
    }
    setEmailDialogOpen(true);
  };

  const handleRequestEmailOtp = async () => {
    const cleanedEmail = emailInput.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    if (hasVerifiedEmail && !emailCurrentPassword) {
      setEmailError("Please enter your current password.");
      return;
    }

    setEmailLoading(true);
    setEmailError("");
    try {
      const res = await fetch("/api/settings/email/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanedEmail,
          ...(hasVerifiedEmail ? { currentPassword: emailCurrentPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (typeof json.retryAfter === "number" && json.retryAfter > 0) {
          setEmailCooldown(json.retryAfter);
        }
        setEmailError(json.error || "Failed to send verification code.");
        return;
      }

      setEmailInput(cleanedEmail);
      setEmailOtp("");
      setEmailCooldown(typeof json.resendCooldownSeconds === "number" ? json.resendCooldownSeconds : 60);
      setEmailStep("otp");
      toast.success("Verification code sent to your email.");
    } catch {
      setEmailError("Network error while sending verification code.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!/^\d{6}$/.test(emailOtp.trim())) {
      setEmailError("Please enter the 6-digit verification code.");
      return;
    }

    setEmailLoading(true);
    setEmailError("");
    try {
      const res = await fetch("/api/settings/email/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: emailOtp.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setEmailError(json.error || "Failed to verify code.");
        return;
      }

      await fetchSettings();
      toast.success("Email verified and saved to your account.");
      handleEmailDialogOpenChange(false);
    } catch {
      setEmailError("Network error while verifying code.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleUnblock = async (blockedId: string, username: string) => {
    try {
      await unblockUserAction(blockedId);
      setUserData((prev) => prev ? {
        ...prev,
        blocking: prev.blocking.filter((b) => b.blocked.id !== blockedId)
      } : prev);
      toast.success(`@${username} unblocked.`);
    } catch { toast.error("Failed to unblock."); }
  };

  const handleUnmute = async (mutedId: string, username: string) => {
    try {
      await unmuteUserAction(mutedId);
      setUserData((prev) => prev ? {
        ...prev,
        muted: prev.muted.filter((m) => m.muted.id !== mutedId)
      } : prev);
      toast.success(`@${username} unmuted.`);
    } catch { toast.error("Failed to unmute."); }
  };

  const handleUnrestrict = async (restrictedId: string, username: string) => {
    try {
      await unrestrictUserAction(restrictedId);
      setUserData((prev) => prev ? {
        ...prev,
        restricted: prev.restricted.filter((r) => r.id !== restrictedId)
      } : prev);
      toast.success(`@${username} unrestricted.`);
    } catch { toast.error("Failed to unrestrict."); }
  };

  const navigateTo = (id: string) => {
    if (id === "verification") {
      router.push("/settings/verification");
      return;
    }
    setActiveSection(id);
    setMobileView("section");
  };

  if (!session) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-white/40" />
      </div>
    );
  }

  const profile = userData?.profile;
  const settings = userData?.settings;
  const displayName = userData?.name || userData?.username || "User";
  const initial = displayName[0]?.toUpperCase() ?? "U";

  // ─── Section Renderers ──────────────────────────────────────────────────────
  const renderAccount = () => (
    <div className="space-y-4">
      {loadingSettings ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/40" /></div>
      ) : (
        <>
          <SectionCard title="Profile">
            {/* Avatar + info */}
            <div className="p-5 flex items-center gap-4">
              <Avatar className="h-16 w-16 border-2 border-white/10 shadow-md">
                <AvatarImage src={userData?.image ?? ""} alt={displayName} />
                <AvatarFallback className="bg-zinc-800 text-white font-bold text-xl">{initial}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-bold text-white text-base truncate">{displayName}</p>
                {userData?.username && <p className="text-white/50 text-sm">@{userData.username}</p>}
                {profile?.bio && <p className="text-white/40 text-xs mt-1 line-clamp-2">{profile.bio}</p>}
              </div>
            </div>
            <SettingRow
              icon={Camera}
              title="Edit Profile"
              description="Update your name, bio, photo, and more"
              onClick={() => router.push(`/${userData?.username}`)}
            />
          </SectionCard>

          <SectionCard title="Account Info">
            <SettingRow icon={User} title="Username" description={userData?.username ? `@${userData.username}` : "Not set"} onClick={() => router.push(`/${userData?.username}`)} />
            <SettingRow
              icon={Mail}
              title="Email"
              description={
                userData?.email ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-white/70">{userData.email}</span>
                    {userData.emailVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-400 border border-amber-500/30">
                        Not verified
                      </span>
                    )}
                  </span>
                ) : (
                  "Not added"
                )
              }
              right={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleOpenEmailDialog}
                  className="bg-white/5 border-white/10 text-white hover:bg-white/10 rounded-xl text-xs font-semibold h-8 px-3"
                >
                  {hasVerifiedEmail ? "Change Email" : userData?.email ? "Verify Email" : "Add Email"}
                </Button>
              }
            />
            {profile?.website && <SettingRow icon={Globe} title="Website" description={profile.website} />}
            <SettingRow
              icon={Info}
              title="Member Since"
              description={userData?.createdAt ? new Date(userData.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "—"}
            />
            <SettingRow
              icon={CheckCircle2}
              title="Account Verification"
              description={
                profile?.isVerified
                  ? `${getVerificationTierConfig(resolveEffectiveProfileTier(profile)).label} • Active`
                  : "Apply for Blue, Red Business, or Gold Official verification"
              }
              right={
                profile?.isVerified ? (
                  <VerificationBadge
                    isVerified={profile.isVerified}
                    verificationTier={profile.verificationTier}
                    size="xs"
                    showLabel
                  />
                ) : (
                  <ChevronRight className="h-4 w-4 text-white/30" />
                )
              }
              onClick={() => router.push("/settings/verification")}
            />
          </SectionCard>

          <SectionCard title="Stats">
            <div className="grid grid-cols-3 gap-px">
              {[
                { label: "Posts", value: userData?._count.posts ?? 0 },
                { label: "Followers", value: userData?._count.followers ?? 0 },
                { label: "Following", value: userData?._count.following ?? 0 },
              ].map((s) => (
                <div key={s.label} className="flex flex-col items-center py-5">
                  <span className="text-2xl font-bold text-white">{s.value}</span>
                  <span className="text-xs text-white/40 mt-1">{s.label}</span>
                </div>
              ))}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );

  const renderPrivacy = () => (
    <div className="space-y-4">
      <SectionCard title="Account Privacy">
        <SettingRow
          icon={Lock}
          title="Private Account"
          description="Only approved followers can see your posts, reels and stories."
          right={
            <Toggle
              checked={profile?.isPrivate ?? false}
              onChange={(v) => saveSetting("isPrivate", v)}
              disabled={savingKey === "isPrivate"}
            />
          }
        />
        <SettingRow
          icon={Activity}
          title="Activity Status"
          description="Allow people you follow and people you message to see when you're active."
          right={
            <Toggle
              checked={settings?.activityStatus ?? true}
              onChange={(v) => saveSetting("activityStatus", v)}
              disabled={savingKey === "activityStatus"}
            />
          }
        />
        <SettingRow
          icon={CheckCircle2}
          title="Read Receipts"
          description="Show when you've read messages."
          right={
            <Toggle
              checked={settings?.readReceipts ?? true}
              onChange={(v) => saveSetting("readReceipts", v)}
              disabled={savingKey === "readReceipts"}
            />
          }
        />
      </SectionCard>
      
      <SectionCard title="Interactions & Safety">
        <div className="px-5 py-4">
          <p className="text-sm font-semibold text-white/70 mb-2">Notice</p>
          <p className="text-xs text-white/50 leading-relaxed mb-4">
            Features such as "Who can comment", "Who can mention me", and "Hidden words" require future database architecture upgrades before they can be configured here.
          </p>
        </div>
      </SectionCard>
    </div>
  );

  const renderSecurity = () => (
    <div className="space-y-4">
      <SectionCard title="Change Password">
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Current Password</Label>
            <div className="relative">
              <Input
                type={showCurrentPw ? "text" : "password"}
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Enter current password"
                className="bg-white/5 border-white/10 text-white placeholder:text-white/30 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors"
                aria-label={showCurrentPw ? "Hide password" : "Show password"}
              >
                {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">New Password</Label>
            <div className="relative">
              <Input
                type={showNewPw ? "text" : "password"}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Minimum 8 characters"
                className="bg-white/5 border-white/10 text-white placeholder:text-white/30 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors"
                aria-label={showNewPw ? "Hide password" : "Show password"}
              >
                {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-white/70 text-sm">Confirm New Password</Label>
            <Input
              type="password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              placeholder="Repeat new password"
              className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
            />
          </div>
          {newPw.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              {newPw.length >= 8
                ? <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                : <X className="h-3.5 w-3.5 text-red-400" />}
              <span className={newPw.length >= 8 ? "text-green-400" : "text-red-400"}>
                {newPw.length >= 8 ? "Strong enough" : "Must be 8+ characters"}
              </span>
            </div>
          )}
          <Button
            onClick={handleChangePassword}
            disabled={pwLoading || !currentPw || !newPw || !confirmPw}
            className="w-full bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-xl transition-all"
          >
            {pwLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {pwLoading ? "Changing..." : "Change Password"}
          </Button>
        </div>
      </SectionCard>

      <SectionCard title="Login Security">
        <SettingRow icon={Smartphone} title="Authentication" description="Password-based credentials via NextAuth" />
        <SettingRow icon={Shield} title="Session" description="Secure JWT session — expires automatically" />
      </SectionCard>

      <SectionCard title="Advanced Security">
        <div className="px-5 py-4">
          <p className="text-sm font-semibold text-white/70 mb-2">Notice: Active Sessions & 2FA</p>
          <p className="text-xs text-white/50 leading-relaxed">
            The current authentication architecture uses stateless JWTs. Logging out of all active devices or tracking session history requires upgrading the auth strategy to database-backed sessions. Two-Factor Authentication (2FA) is also planned for a future architecture upgrade.
          </p>
        </div>
      </SectionCard>
    </div>
  );

  const renderNotifications = () => (
    <div className="space-y-4">
      <SectionCard title="Push Notifications">
        <SettingRow
          icon={Bell}
          title="Push Notifications"
          description="Receive push notifications on your device."
          right={
            <Toggle
              checked={settings?.pushNotifications ?? true}
              onChange={(v) => saveSetting("pushNotifications", v)}
              disabled={savingKey === "pushNotifications"}
            />
          }
        />
        <SettingRow
          icon={MessageSquare}
          title="Email Notifications"
          description="Receive important alerts by email."
          right={
            <Toggle
              checked={settings?.emailNotifications ?? true}
              onChange={(v) => saveSetting("emailNotifications", v)}
              disabled={savingKey === "emailNotifications"}
            />
          }
        />
      </SectionCard>

      <SectionCard title="In-App Notification Types">
        {[
          { icon: Heart, label: "Likes", desc: "When someone likes your post or reel" },
          { icon: MessageSquare, label: "Comments", desc: "When someone comments on your content" },
          { icon: UserCheck, label: "Follows", desc: "When someone starts following you" },
          { icon: Bell, label: "Follow Requests", desc: "When someone requests to follow you" },
          { icon: MessageSquare, label: "Messages", desc: "When you receive a new message" },
          { icon: Film, label: "Reels", desc: "Activity on your reels" },
        ].map(({ icon: Icon, label, desc }) => (
          <SettingRow key={label} icon={Icon} title={label} description={desc}
            right={<span className="text-xs text-blue-400 font-semibold">On</span>}
          />
        ))}
        <div className="px-5 py-3">
          <p className="text-xs text-white/30 italic">Individual notification types are managed by the server based on your activity. Disable push/email above to reduce all alerts.</p>
        </div>
      </SectionCard>
    </div>
  );

  const renderContent = () => (
    <div className="space-y-4">
      <SectionCard title="Media Preferences">
        <SettingRow
          icon={Film}
          title="Autoplay Videos"
          description="Automatically play videos and reels as you scroll."
          right={
            <Toggle
              checked={settings?.autoplayVideos ?? true}
              onChange={(v) => saveSetting("autoplayVideos", v)}
              disabled={savingKey === "autoplayVideos"}
            />
          }
        />
      </SectionCard>

      <SectionCard title="Data & Quality">
        <div className="px-5 py-4">
          <p className="text-sm font-semibold text-white/70 mb-2">Notice</p>
          <p className="text-xs text-white/50 leading-relaxed mb-4">
            Upload quality and Data Saver preferences are not currently supported by the media pipeline. These settings will be available in a future storage upgrade.
          </p>
        </div>
      </SectionCard>
    </div>
  );

  const renderMessages = () => (
    <div className="space-y-4">
      <SectionCard title="Message Privacy">
        <SettingRow
          icon={Activity}
          title="Activity Status"
          description="Allow people you follow and people you message to see when you're active."
          right={
            <Toggle
              checked={settings?.activityStatus ?? true}
              onChange={(v) => saveSetting("activityStatus", v)}
              disabled={savingKey === "activityStatus"}
            />
          }
        />
        <SettingRow
          icon={CheckCircle2}
          title="Read Receipts"
          description="Show when you've read messages."
          right={
            <Toggle
              checked={settings?.readReceipts ?? true}
              onChange={(v) => saveSetting("readReceipts", v)}
              disabled={savingKey === "readReceipts"}
            />
          }
        />
      </SectionCard>

      <SectionCard title="Message Requests">
        <div className="px-5 py-4">
          <p className="text-sm font-semibold text-white/70 mb-2">Notice</p>
          <p className="text-xs text-white/50 leading-relaxed mb-4">
            Granular controls for who can send you message requests are not currently supported by the messaging architecture. This feature will be introduced in a future update.
          </p>
        </div>
      </SectionCard>
    </div>
  );

  const renderConnections = () => (
    <div className="space-y-4">
      {/* Blocked Users */}
      <SectionCard title={`Blocked Users (${userData?.blocking.length ?? 0})`}>
        {!userData?.blocking.length ? (
          <div className="py-10 text-center">
            <UserX className="h-8 w-8 text-white/20 mx-auto mb-3" />
            <p className="text-white/40 text-sm">You haven&apos;t blocked anyone.</p>
          </div>
        ) : (
          userData.blocking.map(({ blocked }) => (
            <div key={blocked.id} className="flex items-center gap-3 p-4">
              <Avatar className="h-10 w-10 border border-white/10">
                <AvatarImage src={blocked.image ?? ""} alt={blocked.username ?? ""} />
                <AvatarFallback className="bg-zinc-800 text-white text-sm">
                  {(blocked.name || blocked.username || "?")[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">{blocked.name || blocked.username}</p>
                {blocked.username && <p className="text-xs text-white/40">@{blocked.username}</p>}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleUnblock(blocked.id, blocked.username ?? "user")}
                className="bg-transparent border-white/10 hover:bg-white/10 text-white text-xs font-bold rounded-xl"
              >
                Unblock
              </Button>
            </div>
          ))
        )}
      </SectionCard>

      {/* Muted Users */}
      <SectionCard title={`Muted Users (${userData?.muted.length ?? 0})`}>
        {!userData?.muted.length ? (
          <div className="py-10 text-center">
            <VolumeX className="h-8 w-8 text-white/20 mx-auto mb-3" />
            <p className="text-white/40 text-sm">You haven&apos;t muted anyone.</p>
          </div>
        ) : (
          userData.muted.map(({ muted }) => (
            <div key={muted.id} className="flex items-center gap-3 p-4">
              <Avatar className="h-10 w-10 border border-white/10">
                <AvatarImage src={muted.image ?? ""} alt={muted.username ?? ""} />
                <AvatarFallback className="bg-zinc-800 text-white text-sm">
                  {(muted.name || muted.username || "?")[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">{muted.name || muted.username}</p>
                {muted.username && <p className="text-xs text-white/40">@{muted.username}</p>}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleUnmute(muted.id, muted.username ?? "user")}
                className="bg-transparent border-white/10 hover:bg-white/10 text-white text-xs font-bold rounded-xl"
              >
                Unmute
              </Button>
            </div>
          ))
        )}
      </SectionCard>

      {/* Restricted Users */}
      <SectionCard title={`Restricted Users (${userData?.restricted?.length ?? 0})`}>
        {!userData?.restricted?.length ? (
          <div className="py-10 text-center">
            <ShieldAlert className="h-8 w-8 text-white/20 mx-auto mb-3" />
            <p className="text-white/40 text-sm">You haven&apos;t restricted anyone.</p>
          </div>
        ) : (
          userData.restricted.map((restrictedUser) => (
            <div key={restrictedUser.id} className="flex items-center gap-3 p-4">
              <Avatar className="h-10 w-10 border border-white/10">
                <AvatarImage src={restrictedUser.image ?? ""} alt={restrictedUser.username ?? ""} />
                <AvatarFallback className="bg-zinc-800 text-white text-sm">
                  {(restrictedUser.name || restrictedUser.username || "?")[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">{restrictedUser.name || restrictedUser.username}</p>
                {restrictedUser.username && <p className="text-xs text-white/40">@{restrictedUser.username}</p>}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleUnrestrict(restrictedUser.id, restrictedUser.username ?? "user")}
                className="bg-transparent border-white/10 hover:bg-white/10 text-white text-xs font-bold rounded-xl"
              >
                Unrestrict
              </Button>
            </div>
          ))
        )}
      </SectionCard>
    </div>
  );

  const renderAppearance = () => (
    <div className="space-y-4">
      <SectionCard title="Theme">
        <div className="px-5 py-4 space-y-4">
          <p className="text-sm text-white/70">Customize the look and feel of the application.</p>
          <div className="flex gap-4">
            <Button
              variant="outline"
              onClick={() => setTheme("dark")}
              className={`flex-1 rounded-xl bg-transparent ${theme === "dark" ? "border-blue-500 text-blue-500" : "border-white/10 text-white hover:bg-white/5"}`}
            >
              Dark
            </Button>
            <Button
              variant="outline"
              onClick={() => setTheme("light")}
              className={`flex-1 rounded-xl bg-transparent ${theme === "light" ? "border-blue-500 text-blue-500" : "border-white/10 text-white hover:bg-white/5"}`}
            >
              Light
            </Button>
            <Button
              variant="outline"
              onClick={() => setTheme("system")}
              className={`flex-1 rounded-xl bg-transparent ${theme === "system" ? "border-blue-500 text-blue-500" : "border-white/10 text-white hover:bg-white/5"}`}
            >
              System
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );

  const renderActivity = () => (
    <div className="space-y-4">
      <SectionCard title="Your Activity">
        <SettingRow icon={Camera} title="Your Posts" description={`${userData?._count.posts ?? 0} posts shared`} onClick={() => router.push(`/${userData?.username}`)} />
        <SettingRow icon={BookOpen} title="Saved Posts" description={`${userData?._count.savedPosts ?? 0} posts saved`} onClick={() => router.push(`/${userData?.username}?tab=saved`)} />
        <SettingRow icon={Users} title="Following" description={`${userData?._count.following ?? 0} accounts`} onClick={() => router.push(`/${userData?.username}`)} />
        <SettingRow icon={UserCheck} title="Followers" description={`${userData?._count.followers ?? 0} followers`} onClick={() => router.push(`/${userData?.username}`)} />
      </SectionCard>

      <SectionCard title="Language">
        <div className="p-4 space-y-4">
          <div className="flex flex-col space-y-1">
            <label className="text-sm font-semibold text-white/80">Application Language</label>
            <select
              value={settings?.language ?? "en"}
              onChange={(e) => saveSetting("language", e.target.value)}
              disabled={savingKey === "language"}
              className="bg-zinc-800 text-white border border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-full max-w-xs"
            >
              <option value="en">English (US)</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>
        </div>
      </SectionCard>
    </div>
  );

  const renderHelp = () => (
    <div className="space-y-4">
      <SectionCard title="Support">
        <SettingRow icon={HelpCircle} title="Help Center" description="Find answers to common questions" onClick={() => toast.info("Help Center coming soon.")} />
        <SettingRow icon={AlertTriangle} title="Report a Problem" description="Report bugs or technical issues" onClick={() => toast.info("Problem reporting coming soon.")} />
        <SettingRow icon={FileText} title="Community Guidelines" description="Review our community standards" onClick={() => toast.info("Community Guidelines coming soon.")} />
      </SectionCard>
    </div>
  );

  const renderAbout = () => (
    <div className="space-y-4">
      <SectionCard title="App">
        <SettingRow icon={Info} title="Version" description="1.0.0 — Production Build" />
        <SettingRow icon={FileText} title="Terms of Service" onClick={() => toast.info("Terms coming soon.")} />
        <SettingRow icon={Lock} title="Privacy Policy" onClick={() => toast.info("Privacy Policy coming soon.")} />
        <SettingRow icon={BookOpen} title="Open Source Licenses" onClick={() => toast.info("Licenses coming soon.")} />
      </SectionCard>
    </div>
  );

  const SECTION_CONTENT: Record<string, () => React.ReactNode> = {
    account: renderAccount,
    privacy: renderPrivacy,
    security: renderSecurity,
    notifications: renderNotifications,
    content: renderContent,
    messages: renderMessages,
    connections: renderConnections,
    activity: renderActivity,
    appearance: renderAppearance,
    help: renderHelp,
    about: renderAbout,
  };

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? "Settings";

  return (
    <div className="min-h-screen pb-24">
      <div className="max-w-6xl mx-auto px-4 py-6 md:py-10">
        {/* Page header */}
        <div className="mb-8 flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.3)]">
            <Shield className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Settings</h1>
            <p className="text-white/40 text-sm">Manage your account and preferences</p>
          </div>
        </div>

        <div className="flex gap-6 items-start">
          {/* ── Sidebar (Desktop) / Mobile Nav ──────────────────────────── */}
          <aside className={`
            w-full md:w-64 lg:w-72 shrink-0 space-y-2
            ${mobileView === "section" ? "hidden md:block" : "block"}
          `}>
            <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 pointer-events-none rounded-3xl" />
              <div className="relative z-10 p-2">
                {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                  const active = activeSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => navigateTo(id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all text-sm font-semibold ${
                        active
                          ? "bg-blue-500/20 text-blue-300 border border-blue-500/20 shadow-[0_0_10px_rgba(59,130,246,0.15)]"
                          : "text-white/60 hover:bg-white/5 hover:text-white"
                      }`}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon className={`h-4 w-4 flex-shrink-0 ${active ? "text-blue-400" : "text-white/40"}`} />
                      <span className="flex-1">{label}</span>
                      {!active && <ChevronRight className="h-3 w-3 text-white/20 md:hidden" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Danger + Logout */}
            <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent pointer-events-none rounded-3xl" />
              <div className="relative z-10 p-2 space-y-1">
                <button
                  type="button"
                  onClick={() => setLogoutOpen(true)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white transition-all"
                >
                  <LogOut className="h-4 w-4 text-white/40" />
                  Log Out
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-sm font-semibold text-red-400/70 hover:bg-red-500/10 hover:text-red-400 transition-all"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Account
                </button>
              </div>
            </div>
          </aside>

          {/* ── Main Content ────────────────────────────────────────────── */}
          <main className={`flex-1 min-w-0 ${mobileView === "nav" ? "hidden md:block" : "block"}`}>
            {/* Mobile back button */}
            <div className="flex items-center gap-3 mb-5 md:hidden">
              <button
                type="button"
                onClick={() => setMobileView("nav")}
                className="flex items-center gap-2 text-white/60 hover:text-white transition-colors text-sm font-semibold"
              >
                <ChevronRight className="h-4 w-4 rotate-180" />
                Back
              </button>
              <span className="text-white font-bold">{activeLabel}</span>
            </div>

            {SECTION_CONTENT[activeSection]?.()}
          </main>
        </div>
      </div>

      {/* ── Logout Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="bg-zinc-900 border border-white/10 rounded-3xl max-w-sm text-center">
          <DialogHeader>
            <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
              <LogOut className="h-6 w-6 text-white/60" />
            </div>
            <DialogTitle className="text-white text-xl font-bold">Log Out?</DialogTitle>
            <DialogDescription className="text-white/50 text-sm">
              You will be returned to the login screen.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 mt-2">
            <Button variant="outline" onClick={() => setLogoutOpen(false)}
              className="flex-1 bg-transparent border-white/10 text-white hover:bg-white/10 rounded-xl">
              Cancel
            </Button>
            <Button onClick={handleLogout}
              className="flex-1 bg-white text-black hover:bg-zinc-200 font-bold rounded-xl">
              Log Out
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Delete Account Dialog ──────────────────────────────────────────── */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="bg-zinc-900 border border-red-500/20 rounded-3xl max-w-sm">
          <DialogHeader>
            <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6 text-red-400" />
            </div>
            <DialogTitle className="text-white text-xl font-bold text-center">Delete Account</DialogTitle>
            <DialogDescription className="text-white/50 text-sm text-center">
              This action is <strong className="text-red-400">permanent and irreversible.</strong> All your posts, reels, stories, messages, and followers will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-3">
            <div className="space-y-2">
              <Label className="text-white/70 text-sm">Confirm with your password</Label>
              <Input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your password"
                className="bg-white/5 border-red-500/20 text-white placeholder:text-white/30"
              />
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => { setDeleteOpen(false); setDeletePassword(""); }}
                className="flex-1 bg-transparent border-white/10 text-white hover:bg-white/10 rounded-xl"
                disabled={deleteLoading}>
                Cancel
              </Button>
              <Button onClick={handleDeleteAccount} disabled={deleteLoading || !deletePassword}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl">
                {deleteLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete Forever"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Add / Change Email Dialog ──────────────────────────────────────── */}
      <Dialog open={emailDialogOpen} onOpenChange={handleEmailDialogOpenChange}>
        <DialogContent className="bg-zinc-900 border border-white/10 rounded-3xl max-w-sm">
          <DialogHeader>
            <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
              <Mail className="h-5 w-5 text-blue-400" />
            </div>
            <DialogTitle className="text-white text-xl font-bold text-center">
              {hasVerifiedEmail ? "Change Email Address" : "Add Email Address"}
            </DialogTitle>
            <DialogDescription className="text-white/50 text-sm text-center">
              {emailStep === "form"
                ? "Enter an email address to receive a 6-digit verification code."
                : `Enter the 6-digit code sent to ${emailInput}.`}
            </DialogDescription>
          </DialogHeader>

          {emailStep === "form" ? (
            <div className="mt-2 space-y-3">
              {emailError && (
                <p className="text-xs text-red-400 text-center bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                  {emailError}
                </p>
              )}
              <div className="space-y-1.5">
                <Label className="text-white/70 text-sm">Email address</Label>
                <Input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  disabled={emailLoading}
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                />
              </div>

              {hasVerifiedEmail && (
                <div className="space-y-1.5">
                  <Label className="text-white/70 text-sm">Current password</Label>
                  <Input
                    type="password"
                    value={emailCurrentPassword}
                    onChange={(e) => setEmailCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    disabled={emailLoading}
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/30"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleEmailDialogOpenChange(false)}
                  disabled={emailLoading}
                  className="flex-1 bg-transparent border-white/10 text-white hover:bg-white/10 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleRequestEmailOtp}
                  disabled={emailLoading || !emailInput.trim() || (hasVerifiedEmail && !emailCurrentPassword)}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl"
                >
                  {emailLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Code"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-2 space-y-3">
              {emailError && (
                <p className="text-xs text-red-400 text-center bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                  {emailError}
                </p>
              )}
              <div className="space-y-1.5">
                <Label className="text-white/70 text-sm">6-digit verification code</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder="000000"
                  disabled={emailLoading}
                  className="bg-white/5 border-white/10 text-white text-center text-xl tracking-[0.35em] placeholder:text-white/20"
                />
              </div>

              <Button
                type="button"
                onClick={handleVerifyEmailOtp}
                disabled={emailLoading || emailOtp.length !== 6}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl"
              >
                {emailLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & Save Email"}
              </Button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEmailStep("form");
                    setEmailOtp("");
                    setEmailError("");
                  }}
                  disabled={emailLoading}
                  className="text-xs text-white/50 hover:text-white transition-colors"
                >
                  Edit email
                </button>
                <button
                  type="button"
                  onClick={handleRequestEmailOtp}
                  disabled={emailLoading || emailCooldown > 0}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 disabled:text-white/30 transition-colors"
                >
                  {emailCooldown > 0 ? `Resend in ${emailCooldown}s` : "Resend code"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
