"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, Calendar, AtSign, FileText, Smartphone, RefreshCw, X, ShieldCheck, Mail, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { useRouter } from "next/navigation";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { CountryCodeSelector } from "@/components/auth/CountryCodeSelector";
import { DEFAULT_COUNTRY, buildE164PhoneNumber, type Country } from "@/lib/countries";

export default function SignupPage() {
  const { t } = useLanguage();
  const router = useRouter();

  // Wizard Step:
  // 1: Mobile Number
  // 2: Mobile OTP Verification
  // 3: Password
  // 4: DOB
  // 5: Full Name
  // 6: Username
  // 7: Email (Optional)
  // 8: Email OTP Verification (ONLY if email was provided)
  // 9: Terms
  // 10: Device Permission
  // 11: Profile Photo
  // 12: Finalizing Account
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  // Form State
  const [selectedCountry, setSelectedCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [localPhone, setLocalPhone] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [dob, setDob] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [email, setEmail] = useState("");

  // OTP & Verification State (strictly in React state — never exposed in localStorage/URL)
  const [pendingSignupId, setPendingSignupId] = useState<string | null>(null);
  const [mobileOtp, setMobileOtp] = useState("");
  const [mobileOtpError, setMobileOtpError] = useState("");
  const [mobileResendCooldown, setMobileResendCooldown] = useState(0);

  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpError, setEmailOtpError] = useState("");
  const [emailResendCooldown, setEmailResendCooldown] = useState(0);

  const [stepError, setStepError] = useState("");

  // Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── Resend Cooldown Timers ──────────────────────────────────────────
  useEffect(() => {
    if (mobileResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setMobileResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [mobileResendCooldown]);

  useEffect(() => {
    if (emailResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailResendCooldown]);

  // ─── Utility Calculations ───────────────────────────────────────────
  const calculateAge = (dateString: string) => {
    if (!dateString) return 0;
    const today = new Date();
    const birthDate = new Date(dateString);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const generateUsername = () => {
    const base = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const rand = Math.floor(1000 + Math.random() * 9000);
    setUsername(`${base || "user"}${rand}`);
  };

  // ─── Step 1: Request Mobile OTP ─────────────────────────────────────
  const handleRequestMobileOtp = async () => {
    setStepError("");
    const phoneResult = buildE164PhoneNumber(selectedCountry, localPhone);
    if (!phoneResult.ok) {
      setStepError(phoneResult.error);
      return;
    }

    const e164Phone = phoneResult.e164;
    setMobile(e164Phone);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/signup/request-mobile-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: e164Phone }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setPendingSignupId(data.pendingSignupId);
        setMobileResendCooldown(data.resendCooldownSeconds || 60);
        setMobileOtp("");
        setMobileOtpError("");
        setStep(2); // Advance to Mobile OTP step
      } else {
        setStepError(data.error || "Failed to send verification code. Please check your number.");
      }
    } catch (err) {
      console.error(err);
      setStepError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 2: Verify Mobile OTP ──────────────────────────────────────
  const handleVerifyMobileOtp = async () => {
    setMobileOtpError("");
    if (mobileOtp.trim().length !== 6) {
      setMobileOtpError("Please enter the 6-digit verification code.");
      return;
    }
    if (!pendingSignupId) {
      setMobileOtpError("Registration session not found. Please re-enter your mobile number.");
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/verify-mobile-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSignupId, otp: mobileOtp.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setMobileOtpError("");
        setStep(3); // Advance to Password step
      } else {
        setMobileOtpError(data.error || "Invalid verification code. Please try again.");
      }
    } catch (err) {
      console.error(err);
      setMobileOtpError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendMobileOtp = async () => {
    if (mobileResendCooldown > 0 || !pendingSignupId) return;
    setMobileOtpError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSignupId, channel: "mobile" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMobileResendCooldown(data.resendCooldownSeconds || 60);
        setMobileOtp("");
      } else {
        setMobileOtpError(data.error || "Failed to resend verification code.");
      }
    } catch (err) {
      console.error(err);
      setMobileOtpError("Network error while resending code.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 6: Save Credentials (Password, DOB, Name, Username) ───────
  const handleSaveDetails = async () => {
    setUsernameError("");
    setStepError("");

    if (!username.trim()) {
      setUsernameError("Please enter a username.");
      return;
    }
    if (!pendingSignupId) {
      alert("Registration session missing. Please restart signup.");
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/save-details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pendingSignupId,
          name,
          username,
          password,
          dob,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setStep(7); // Advance to Email (Optional) step
      } else {
        if (data.field === "username") {
          setUsernameError(data.error || "This username is already taken. Please choose another.");
        } else {
          setStepError(data.error || "Failed to save details. Please check your entries.");
        }
      }
    } catch (err) {
      console.error(err);
      setStepError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 7: Request Email OTP or Skip ──────────────────────────────
  const handleSkipEmail = async () => {
    setEmail("");
    setStepError("");
    if (pendingSignupId) {
      try {
        await fetch("/api/auth/signup/clear-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pendingSignupId }),
        });
      } catch (e) {
        console.error(e);
      }
    }
    setStep(9); // Advance directly to Terms
  };

  const handleEmailNext = async () => {
    setStepError("");
    const cleanEmail = email.trim().toLowerCase();

    // If user leaves email empty: Skip email OTP completely and continue to Terms
    if (!cleanEmail) {
      await handleSkipEmail();
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setStepError("Please enter a valid email address, or tap Skip.");
      return;
    }

    if (!pendingSignupId) {
      alert("Registration session missing. Please restart signup.");
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/request-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSignupId, email: cleanEmail }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setEmailResendCooldown(data.resendCooldownSeconds || 60);
        setEmailOtp("");
        setEmailOtpError("");
        setStep(8); // Advance to Email OTP verification
      } else {
        setStepError(data.error || "Failed to send email verification code.");
      }
    } catch (err) {
      console.error(err);
      setStepError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Step 8: Verify Email OTP ───────────────────────────────────────
  const handleVerifyEmailOtp = async () => {
    setEmailOtpError("");
    if (emailOtp.trim().length !== 6) {
      setEmailOtpError("Please enter the 6-digit verification code sent to your email.");
      return;
    }
    if (!pendingSignupId) {
      alert("Registration session missing. Please restart signup.");
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSignupId, otp: emailOtp.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setEmailOtpError("");
        setStep(9); // Advance to Terms
      } else {
        setEmailOtpError(data.error || "Invalid email verification code.");
      }
    } catch (err) {
      console.error(err);
      setEmailOtpError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (emailResendCooldown > 0 || !pendingSignupId) return;
    setEmailOtpError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSignupId, channel: "email" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEmailResendCooldown(data.resendCooldownSeconds || 60);
        setEmailOtp("");
      } else {
        setEmailOtpError(data.error || "Failed to resend email code.");
      }
    } catch (err) {
      console.error(err);
      setEmailOtpError("Network error while resending email code.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Photo Handlers ───────────────────────────────────────────────
  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/heic"];
  const MAX_SIZE_MB = 10;

  const handleAddPicture = () => {
    setPhotoError("");
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type) && !file.type.startsWith("image/")) {
      setPhotoError("Please select a valid image file (JPEG, PNG, GIF, WebP).");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setPhotoError(`Image must be smaller than ${MAX_SIZE_MB}MB.`);
      e.target.value = "";
      return;
    }

    setPhotoError("");
    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPhotoPreview(objectUrl);
  };

  const handleClearPhoto = () => {
    setSelectedFile(null);
    setPhotoPreview(null);
    setPhotoError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ─── Step 12: Finalize Account Activation ─────────────────────────
  const handleFinalize = async (skipPhoto = false) => {
    if (!pendingSignupId) {
      alert("Registration session missing. Please restart signup.");
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      let imageUrl: string | null = null;

      // Encode photo if selected and not skipping
      if (!skipPhoto && selectedFile) {
        const reader = new FileReader();
        imageUrl = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(selectedFile);
        });
      }

      // Final account activation: Password is NOT sent again (already hashed in PendingSignup)
      const res = await fetch("/api/auth/signup/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pendingSignupId,
          imageDataUrl: imageUrl,
        }),
      });

      if (res.ok) {
        router.push("/login?registered=1");
      } else {
        const data = await res.json();
        const errorMsg = data.error || "Registration failed. Please try again.";

        // Direct user back to the conflicting step if needed
        if (data.field === "mobile" || data.requiresMobileVerification) {
          alert(errorMsg);
          setStep(1);
        } else if (data.field === "username") {
          alert(errorMsg);
          setStep(6);
        } else if (data.field === "email" || data.requiresEmailVerification) {
          alert(errorMsg);
          setStep(7);
        } else {
          alert(errorMsg);
        }
      }
    } catch (e) {
      console.error(e);
      alert("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 z-50">
        <LanguageSelector />
      </div>

      <div className={`w-full max-w-md glass-panel rounded-3xl border border-white/10 shadow-3d p-8 relative z-10 min-h-[420px] flex flex-col justify-center ${step === 1 ? "overflow-visible" : "overflow-hidden"}`}>
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0 rounded-3xl pointer-events-none" />

        <div className="relative z-10 w-full">
          {/* Brand Logo at the top of the signup container */}
          <div className="flex justify-center mb-6">
            <BrandIcon size={48} />
          </div>

          {/* STEP 1: MOBILE NUMBER */}
          {step === 1 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-bottom-4">
              <h2 className="text-2xl font-bold text-white">{t("what_is_mobile")}</h2>
              <div className="space-y-4 pt-2 text-left">
                <div className="flex items-center gap-2">
                  <CountryCodeSelector
                    value={selectedCountry}
                    onChange={(country) => {
                      setSelectedCountry(country);
                      setStepError("");
                    }}
                    disabled={loading}
                  />
                  <Input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder={selectedCountry.iso2 === "IN" ? "98765 43210" : "Local mobile number"}
                    value={localPhone}
                    onChange={(e) => {
                      setLocalPhone(e.target.value);
                      setStepError("");
                    }}
                    disabled={loading}
                    aria-label="Local mobile number"
                    className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl flex-1"
                  />
                </div>
                <p className="text-xs text-white/45 px-1">
                  {selectedCountry.flag} {selectedCountry.name} ({selectedCountry.dialCode}) selected. Enter only your local number without the country code.
                </p>

                {stepError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {stepError}
                  </p>
                )}

                <Button
                  onClick={handleRequestMobileOtp}
                  disabled={!localPhone.trim() || loading}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold transition-all active:scale-95 shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                >
                  {loading ? "Sending code..." : t("next")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: MOBILE OTP VERIFICATION */}
          {step === 2 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                <ShieldCheck className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">Verify Mobile Number</h2>
              <p className="text-sm text-white/60">
                Enter the 6-digit verification code sent to <span className="font-semibold text-white">{mobile}</span>
              </p>

              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={6}
                  placeholder="••••••"
                  value={mobileOtp}
                  onChange={(e) => {
                    setMobileOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setMobileOtpError("");
                  }}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl text-center text-xl tracking-[0.35em] font-mono font-semibold"
                />

                {mobileOtpError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {mobileOtpError}
                  </p>
                )}

                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setMobileOtpError("");
                    }}
                    className="text-white/40 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Change number
                  </button>

                  {mobileResendCooldown > 0 ? (
                    <span className="text-white/40">Resend code in {mobileResendCooldown}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendMobileOtp}
                      disabled={loading}
                      className="text-blue-400 hover:text-blue-300 font-semibold transition-colors"
                    >
                      Resend Code
                    </button>
                  )}
                </div>

                <Button
                  onClick={handleVerifyMobileOtp}
                  disabled={mobileOtp.length !== 6 || loading}
                  className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold transition-all active:scale-95 shadow-[0_0_15px_rgba(37,99,235,0.4)]"
                >
                  {loading ? "Verifying..." : "Verify & Continue"}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: PASSWORD */}
          {step === 3 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <h2 className="text-2xl font-bold text-white">{t("create_password")}</h2>
              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="password"
                  placeholder="New password (min. 8 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />

                {/* Live password strength indicator */}
                {password.length > 0 && (
                  <div className="space-y-2 px-1">
                    <div className="flex gap-1">
                      {[
                        password.length >= 8,
                        /[A-Za-z]/.test(password),
                        /\d/.test(password),
                        /[^A-Za-z0-9]/.test(password),
                      ].map((met, i) => (
                        <div
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            met ? ["bg-red-500", "bg-orange-400", "bg-yellow-400", "bg-green-500"][i] : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="space-y-1 text-xs">
                      <p className={password.length >= 8 ? "text-green-400" : "text-white/40"}>
                        ✓ At least 8 characters
                      </p>
                      <p className={/[A-Za-z]/.test(password) ? "text-green-400" : "text-white/40"}>
                        ✓ Contains a letter
                      </p>
                      <p className={/\d/.test(password) ? "text-green-400" : "text-white/40"}>
                        ✓ Contains a number
                      </p>
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 cursor-pointer pt-2">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded border-white/20 bg-black/20 accent-blue-500"
                  />
                  <span className="text-sm text-white/80">{t("remember_login")}</span>
                </label>

                <Button
                  onClick={() => {
                    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
                      alert("Password must be at least 8 characters and include at least one letter and one number.");
                      return;
                    }
                    setStep(4);
                  }}
                  disabled={!password || !remember}
                  className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]"
                >
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 4: DOB (BIRTHDAY) */}
          {step === 4 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-pink-500/20 text-pink-400 border border-pink-500/30">
                <Calendar className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("what_is_birthday")}</h2>
              <p className="text-sm text-white/60">Select your date of birth (dd/mm/yyyy)</p>

              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl [color-scheme:dark]"
                />
                {dob && (
                  <p className="text-center text-sm font-medium text-blue-400 bg-blue-500/10 py-2 rounded-lg border border-blue-500/20">
                    You are {calculateAge(dob)} years old
                  </p>
                )}
                <Button
                  onClick={() => setStep(5)}
                  disabled={!dob}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold"
                >
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 5: FULL NAME */}
          {step === 5 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <h2 className="text-2xl font-bold text-white">{t("what_is_name")}</h2>
              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="text"
                  placeholder={t("full_name")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                <Button
                  onClick={() => {
                    if (!username) generateUsername();
                    setStep(6);
                  }}
                  disabled={!name}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold"
                >
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 6: USERNAME */}
          {step === 6 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-purple-500/20 text-purple-400 border border-purple-500/30">
                <AtSign className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("create_username")}</h2>
              <p className="text-sm text-white/60">You can change this later.</p>

              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setUsernameError("");
                  }}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />

                {usernameError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {usernameError}
                  </p>
                )}

                {stepError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {stepError}
                  </p>
                )}

                <Button
                  onClick={handleSaveDetails}
                  disabled={!username || loading}
                  className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]"
                >
                  {loading ? "Checking..." : t("next")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 7: EMAIL (OPTIONAL) */}
          {step === 7 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <Mail className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">Add Email Address</h2>
              <p className="text-sm text-white/60">
                Email address (Optional). Adding an email helps recover your account.
              </p>

              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="email"
                  placeholder="name@example.com (optional)"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setStepError("");
                  }}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />

                {stepError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {stepError}
                  </p>
                )}

                <Button
                  onClick={handleEmailNext}
                  disabled={loading}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                >
                  {loading ? "Sending..." : email.trim() ? "Verify Email" : t("continue")}
                </Button>

                <Button
                  type="button"
                  onClick={handleSkipEmail}
                  variant="ghost"
                  className="w-full h-12 text-white/60 hover:text-white rounded-xl font-bold border border-white/10"
                >
                  {t("skip")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 8: EMAIL OTP VERIFICATION (ONLY IF EMAIL WAS PROVIDED) */}
          {step === 8 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <ShieldCheck className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">Verify Email Address</h2>
              <p className="text-sm text-white/60">
                Enter the 6-digit verification code sent to <span className="font-semibold text-white">{email}</span>
              </p>

              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={6}
                  placeholder="••••••"
                  value={emailOtp}
                  onChange={(e) => {
                    setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setEmailOtpError("");
                  }}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl text-center text-xl tracking-[0.35em] font-mono font-semibold"
                />

                {emailOtpError && (
                  <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {emailOtpError}
                  </p>
                )}

                <div className="flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(7);
                      setEmailOtpError("");
                    }}
                    className="text-white/40 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Change email
                  </button>

                  {emailResendCooldown > 0 ? (
                    <span className="text-white/40">Resend in {emailResendCooldown}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendEmailOtp}
                      disabled={loading}
                      className="text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
                    >
                      Resend Code
                    </button>
                  )}
                </div>

                <Button
                  onClick={handleVerifyEmailOtp}
                  disabled={emailOtp.length !== 6 || loading}
                  className="w-full h-12 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold transition-all active:scale-95 shadow-[0_0_15px_rgba(16,185,129,0.4)]"
                >
                  {loading ? "Verifying..." : "Verify & Continue"}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 9: TERMS */}
          {step === 9 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-zinc-800 text-white border border-white/20">
                <FileText className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("terms")}</h2>
              <p className="text-sm text-white/60 leading-relaxed text-left h-32 overflow-y-auto custom-scrollbar p-2 bg-black/20 rounded-lg border border-white/5">
                By tapping I agree, you agree to create an account and to our Terms, Privacy Policy and Cookies Policy.
              </p>
              <div className="space-y-4 pt-2 text-left">
                <Button
                  onClick={() => setStep(10)}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold shadow-[0_0_15px_rgba(255,255,255,0.2)]"
                >
                  {t("i_agree")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 10: DEVICE PERMISSION */}
          {step === 10 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-white border border-white/20">
                <Smartphone className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("allow_device")}</h2>
              <p className="text-sm text-white/60 leading-relaxed">
                Nitin needs access to your device to provide a better experience, sync contacts, and enable notifications.
              </p>
              <div className="space-y-4 pt-4 text-left">
                <Button
                  onClick={() => setStep(11)}
                  className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]"
                >
                  {t("allow")}
                </Button>
                <Button
                  onClick={() => setStep(11)}
                  variant="ghost"
                  className="w-full h-12 text-white/60 hover:text-white rounded-xl font-bold"
                >
                  {t("dont_allow")}
                </Button>
              </div>
            </div>
          )}

          {/* STEP 11: PROFILE PHOTO */}
          {step === 11 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <h2 className="text-2xl font-bold text-white">{t("add_photo")}</h2>

              {/* Hidden native file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileSelect}
              />

              {/* Photo preview / placeholder */}
              <div className="flex justify-center">
                <div className="relative">
                  {photoPreview ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoPreview}
                        alt="Profile preview"
                        className="h-36 w-36 rounded-full object-cover border-4 border-white/20 shadow-[0_0_30px_rgba(255,255,255,0.15)] transition-all duration-300"
                      />
                      {/* Remove button */}
                      <button
                        onClick={handleClearPhoto}
                        className="absolute -top-1 -right-1 h-7 w-7 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-lg transition-colors"
                        aria-label="Remove photo"
                      >
                        <X className="h-4 w-4 text-white" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleAddPicture}
                      className="h-36 w-36 rounded-full bg-black/40 border-2 border-dashed border-white/30 hover:border-white/60 hover:bg-white/5 transition-all duration-300 flex flex-col items-center justify-center gap-2 group cursor-pointer"
                      aria-label="Add profile photo"
                    >
                      <Camera className="h-10 w-10 text-white/50 group-hover:text-white transition-colors" />
                    </button>
                  )}
                </div>
              </div>

              {/* Validation error */}
              {photoError && (
                <p className="text-sm font-medium text-red-500 text-center drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                  {photoError}
                </p>
              )}

              <div className="space-y-3 pt-2 text-left">
                {photoPreview ? (
                  <>
                    <Button
                      onClick={handleAddPicture}
                      variant="outline"
                      className="w-full h-12 bg-transparent border-white/20 text-white hover:bg-white/10 rounded-xl font-semibold flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Change Photo
                    </Button>
                    <Button
                      onClick={() => handleFinalize(false)}
                      disabled={loading}
                      className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold shadow-[0_0_15px_rgba(255,255,255,0.2)] transition-all active:scale-95"
                    >
                      {loading ? "Creating account..." : "Continue"}
                    </Button>
                  </>
                ) : (
                  <Button
                    onClick={handleAddPicture}
                    disabled={loading}
                    className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold shadow-[0_0_15px_rgba(255,255,255,0.2)] transition-all active:scale-95"
                  >
                    Add Picture
                  </Button>
                )}

                {/* Skip — no photo */}
                <Button
                  onClick={() => handleFinalize(true)}
                  disabled={loading}
                  variant="ghost"
                  className="w-full h-12 text-white/60 hover:text-white rounded-xl font-bold border border-white/10"
                >
                  {loading ? "Creating account..." : t("skip")}
                </Button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
