"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Lock, LogOut, CheckCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { useRouter } from "next/navigation";
import { BrandIcon } from "@/components/ui/BrandIcon";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const router = useRouter();
  
  const [step, setStep] = useState<"find" | "otp" | "reset" | "success">("find");
  const [identifier, setIdentifier] = useState("");
  const [maskedDest, setMaskedDest] = useState("");
  
  const [otp, setOtp] = useState("");
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes
  const [resetToken, setResetToken] = useState("");
  
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === "otp" && timeLeft > 0) {
      timer = setInterval(() => setTimeLeft((prev) => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [step, timeLeft]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/forgot-password/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "An error occurred");
      }
      
      if (data.maskedDestination) {
        setMaskedDest(data.maskedDestination);
      }
      setStep("otp");
      setTimeLeft(300);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 4) {
      setError("Please enter a valid 4-digit code.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/forgot-password/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, otp }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Sorry, invalid OTP.");
      }
      
      setResetToken(data.resetToken);
      setStep("reset");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToken, newPassword }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Failed to reset password");
      }
      
      setStep("success");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 relative">
      <div className="absolute top-4 right-4 z-50">
        <LanguageSelector />
      </div>

      <div className="w-full max-w-md glass-panel rounded-3xl border border-white/10 shadow-3d overflow-hidden p-8 relative z-10">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0" />
        
        <div className="relative z-10">
          <div className="flex justify-center mb-6">
            <BrandIcon size={48} />
          </div>
          
          {step === "find" && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                <Search className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-bold text-white">{t("find_your_account")}</h1>
              <p className="text-sm text-white/60">Enter your email, mobile number, or username.</p>
              
              <form onSubmit={handleRequestOtp} className="space-y-4 pt-2 text-left">
                {error && <div className="text-red-400 text-sm text-center">{error}</div>}
                <Input
                  type="text"
                  placeholder="Username, email or mobile number"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                <Button type="submit" disabled={loading} className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]">
                  {loading ? "Loading..." : t("continue")}
                </Button>
                <Link href="/login" className="block text-center text-sm text-blue-400 hover:text-blue-300 font-semibold mt-4">
                  Back to login
                </Link>
              </form>
            </div>
          )}

          {step === "otp" && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                <Lock className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-bold text-white">Enter verification code</h1>
              <p className="text-sm text-white/60">
                We sent a 4-digit verification code to {maskedDest || "your registered contact"}.
              </p>
              
              <form onSubmit={handleVerifyOtp} className="space-y-4 pt-2 text-left">
                {error && <div className="text-red-400 text-sm text-center">{error}</div>}
                <Input
                  type="text"
                  placeholder="4-digit OTP"
                  maxLength={4}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
                  required
                  className="bg-black/20 border-white/10 text-center text-2xl tracking-widest text-white placeholder:text-white/20 focus:border-white/30 h-14 rounded-xl"
                />
                
                <div className="text-center text-sm text-white/60 mb-2">
                  {timeLeft > 0 ? (
                    <span>Code expires in {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}</span>
                  ) : (
                    <span className="text-red-400">Code expired</span>
                  )}
                </div>

                <Button type="submit" disabled={loading || otp.length !== 4} className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]">
                  {loading ? "Verifying..." : "Verify"}
                </Button>
                
                <div className="flex flex-col gap-2 pt-2">
                  <Button 
                    type="button"
                    onClick={handleRequestOtp} 
                    disabled={loading || timeLeft > 270} 
                    variant="ghost" 
                    className="w-full text-sm text-white/60 hover:text-white"
                  >
                    Resend code
                  </Button>
                  <Button 
                    type="button"
                    onClick={() => setStep("find")} 
                    variant="ghost" 
                    className="w-full text-sm text-blue-400 hover:text-blue-300"
                  >
                    Change account
                  </Button>
                </div>
              </form>
            </div>
          )}

          {step === "reset" && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                <Lock className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-bold text-white">{t("create_new_password")}</h1>
              <p className="text-sm text-white/60">Your new password must be at least 8 characters and contain a letter and a number.</p>
              
              <form onSubmit={handleResetPassword} className="space-y-4 pt-2 text-left">
                {error && <div className="text-red-400 text-sm text-center">{error}</div>}
                
                <Input
                  type="password"
                  placeholder="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                
                <Input
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
                />
                
                <div className="flex flex-col gap-3 pt-4">
                  <Button type="submit" disabled={loading || !newPassword || !confirmPassword} className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold">
                    {loading ? "Updating..." : "Update Password"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {step === "success" && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                <CheckCircle className="h-8 w-8" />
              </div>
              <h1 className="text-2xl font-bold text-white">Password updated successfully</h1>
              <p className="text-sm text-white/60">You can now securely log in to your account with your new password.</p>
              
              <div className="pt-4">
                <Button onClick={() => router.push("/login")} className="w-full h-12 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-[0_0_15px_rgba(37,99,235,0.4)]">
                  Log in
                </Button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
