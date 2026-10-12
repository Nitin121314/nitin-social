"use client";

import { useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import Link from "next/link";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { LanguageSelector } from "@/components/layout/LanguageSelector";
import { BrandIcon } from "@/components/ui/BrandIcon";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useSession();
  const isAddAccount = searchParams.get("action") === "add_account";

  useEffect(() => {
    if (status === "authenticated" && !isAddAccount) {
      router.push("/feed");
    }
  }, [status, isAddAccount, router]);
  const { t } = useLanguage();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await signIn("credentials", {
        redirect: false,
        identifier: identifier,
        password,
      });

      if (res?.error) {
        setError(res.error);
      } else {
        try {
          await fetch("/api/auth/multi-account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "sync" })
          });
        } catch (e) {
          console.error("Failed to sync account", e);
        }
        window.location.href = "/feed";
      }
    } catch {
      setError(t("create_account_prompt"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="absolute top-4 right-4 z-50">
        <LanguageSelector />
      </div>

      <div className="w-full max-w-md glass-panel rounded-3xl border border-white/10 shadow-3d overflow-hidden p-8 relative z-10 group">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-600/5 z-0" />
        
        <div className="relative z-10 space-y-6 text-center">
          <div className="mx-auto flex items-center justify-center">
            <BrandIcon size={64} />
          </div>
          
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-white tracking-tight">{t("login_to_nitin")}</h1>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4 text-left">
            <div className="space-y-2">
              <Input
                id="identifier"
                type="text"
                placeholder={t("username_email_mobile")}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Input
                id="password"
                type="password"
                placeholder={t("password")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="bg-black/20 border-white/10 text-white placeholder:text-white/40 focus:border-white/30 h-12 rounded-xl"
              />
            </div>
            
            <div className="flex items-center justify-center pt-2">
              <Button type="submit" className="w-full h-12 bg-white text-black hover:bg-zinc-200 rounded-xl font-bold text-base shadow-[0_0_15px_rgba(255,255,255,0.2)] transition-all active:scale-95" disabled={loading}>
                {loading ? "..." : t("login")}
              </Button>
            </div>
            
            {/* The exact red text placement as requested by the user */}
            {error && (
              <p className="text-sm font-medium text-red-500 text-center mt-2 drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">
                {error === "Incorrect password. Try again" ? t("incorrect_password") : t("create_account_prompt")}
              </p>
            )}

            <div className="flex justify-center pt-4 pb-2 border-b border-white/10">
              <Link href="/forgot-password" className="text-sm text-white/60 hover:text-white transition-colors font-medium">
                {t("forgot_password")}
              </Link>
            </div>
            
            <div className="flex justify-center pt-4">
              <Link href="/signup">
                <Button variant="ghost" type="button" className="text-blue-400 hover:text-blue-300 hover:bg-blue-400/10 font-bold transition-all">
                  {t("create_new_account")}
                </Button>
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}


export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
