"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Camera, Calendar, AtSign, FileText, Smartphone, RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { useRouter } from "next/navigation";
import { BrandIcon } from "@/components/ui/BrandIcon";

export default function SignupPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  // Form State
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [dob, setDob] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameError, setUsernameError] = useState(false);

  // Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1: Mobile
  // 2: Password
  // 3: Birthday
  // 4: Name
  // 5: Username
  // 6: Terms
  // 7: Device Permission
  // 8: Photo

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
    setUsername(`${base}${rand}`);
  };

  const handleUsernameNext = async () => {
    // Simulated uniqueness check
    if (username === "admin" || username === "test") {
      setUsernameError(true);
    } else {
      setUsernameError(false);
      setStep(6);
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
    if (!file) return; // user cancelled — do nothing

    // Validate type
    if (!ALLOWED_TYPES.includes(file.type) && !file.type.startsWith("image/")) {
      setPhotoError("Please select a valid image file (JPEG, PNG, GIF, WebP).");
      e.target.value = "";
      return;
    }

    // Validate size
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

  const handleFinalize = async (skipPhoto = false) => {
    setLoading(true);
    try {
      let imageUrl: string | null = null;

      // Upload photo if selected and not skipping
      if (!skipPhoto && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);

        // NOTE: /api/upload requires auth, so we use a public pre-register upload endpoint
        // Instead, we encode to base64 and send with register payload
        const reader = new FileReader();
        imageUrl = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(selectedFile);
        });
      }

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, username, mobile, password, dob, imageDataUrl: imageUrl }),
      });
      if (res.ok) {
        router.push("/login?registered=1");
      } else {
        const data = await res.json();
        const errorMsg = data.error || "Registration failed. Please try again.";
        // Navigate back to the relevant step so the user can fix the conflict
        if (data.field === "mobile") {
          alert(errorMsg);
          setStep(1); // back to mobile step
        } else if (data.field === "username") {
          alert(errorMsg);
          setStep(5); // back to username step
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

      <div className="w-full max-w-md glass-panel rounded-3xl border border-white/10 shadow-3d overflow-hidden p-8 relative z-10 min-h-[400px] flex flex-col justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0" />
        
        <div className="relative z-10 w-full">
          {/* Brand Logo at the top of the signup container */}
          <div className="flex justify-center mb-6">
            <BrandIcon size={48} />
          </div>
          
          {step === 1 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-bottom-4">
              <h2 className="text-2xl font-bold text-white">{t("what_is_mobile")}</h2>
              <div className="space-y-4 pt-2 text-left">
                <Input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                <p className="text-xs text-white/40 px-1">
                  Include your country code (e.g. +1, +91, +44). Only digits are accepted — no spaces or symbols.
                </p>
                <Button
                  onClick={() => {
                    const clean = mobile.trim().replace(/\s/g, "");
                    const ok = /^(\+|00)?[1-9]\d{6,14}$/.test(clean);
                    if (!ok) {
                      alert("Please enter a valid mobile number including country code (e.g. +919876543210).");
                      return;
                    }
                    setMobile(clean);
                    setStep(2);
                  }}
                  disabled={!mobile}
                  className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold"
                >
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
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
                            met ? ["bg-red-500","bg-orange-400","bg-yellow-400","bg-green-500"][i] : "bg-white/10"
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
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4 rounded border-white/20 bg-black/20 accent-blue-500" />
                  <span className="text-sm text-white/80">{t("remember_login")}</span>
                </label>

                <Button
                  onClick={() => {
                    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
                      alert("Password must be at least 8 characters and include at least one letter and one number.");
                      return;
                    }
                    setStep(3);
                  }}
                  disabled={!password || !remember}
                  className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold"
                >
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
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
                <Button onClick={() => setStep(4)} disabled={!dob} className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold">
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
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
                <Button onClick={() => { generateUsername(); setStep(5); }} disabled={!name} className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold">
                  {t("next")}
                </Button>
              </div>
            </div>
          )}

          {step === 5 && (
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
                  onChange={(e) => { setUsername(e.target.value); setUsernameError(false); }}
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                
                <Button onClick={handleUsernameNext} disabled={!username} className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold">
                  {t("next")}
                </Button>
                
                {usernameError && (
                  <p className="text-sm font-medium text-red-500 text-center mt-2 drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                    {t("change_username")}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-zinc-800 text-white border border-white/20">
                <FileText className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("terms")}</h2>
              <p className="text-sm text-white/60 leading-relaxed text-left h-32 overflow-y-auto custom-scrollbar p-2 bg-black/20 rounded-lg border border-white/5">
                By tapping I agree, you agree to create an account and to our Terms, Privacy Policy and Cookies Policy.
              </p>
              <div className="space-y-4 pt-2 text-left">
                <Button onClick={() => setStep(7)} className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold">
                  {t("i_agree")}
                </Button>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-6 text-center animate-in fade-in slide-in-from-right-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-white border border-white/20">
                <Smartphone className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-white">{t("allow_device")}</h2>
              <p className="text-sm text-white/60 leading-relaxed">
                Nitin needs access to your device to provide a better experience, sync contacts, and enable notifications.
              </p>
              <div className="space-y-4 pt-4 text-left">
                <Button onClick={() => setStep(8)} className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]">
                  {t("allow")}
                </Button>
                <Button onClick={() => setStep(8)} variant="ghost" className="w-full h-12 text-white/60 hover:text-white rounded-xl font-bold">
                  {t("dont_allow")}
                </Button>
              </div>
            </div>
          )}

          {step === 8 && (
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
                    {/* Change Photo button */}
                    <Button
                      onClick={handleAddPicture}
                      variant="outline"
                      className="w-full h-12 bg-transparent border-white/20 text-white hover:bg-white/10 rounded-xl font-semibold flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Change Photo
                    </Button>
                    {/* Continue with photo */}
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

                {/* Skip — no photo, no default avatar */}
                <Button
                  onClick={() => handleFinalize(true)}
                  disabled={loading}
                  variant="ghost"
                  className="w-full h-12 text-white/60 hover:text-white rounded-xl font-bold border border-white/10"
                >
                  {loading ? "..." : t("skip")}
                </Button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

