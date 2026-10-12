"use client";

import { useLanguage, LANGUAGES } from "@/components/providers/LanguageProvider";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

export function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button 
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-sm text-zinc-500 hover:text-white transition-colors py-2 px-3 rounded-lg border border-transparent hover:border-white/10"
      >
        {language}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute top-full mt-2 w-64 max-h-96 overflow-y-auto bg-zinc-900 border border-white/10 rounded-xl shadow-3d z-50 p-2 custom-scrollbar">
          <div className="px-3 py-2 text-xs font-bold text-white/50 uppercase tracking-wider mb-2 border-b border-white/10">
            {t("select_language")}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                onClick={() => {
                  setLanguage(lang);
                  setOpen(false);
                }}
                className={`text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                  language === lang 
                    ? "bg-blue-600 text-white font-medium" 
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
