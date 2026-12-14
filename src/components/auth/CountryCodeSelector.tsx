"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Search, Check, X } from "lucide-react";
import { COUNTRIES, type Country } from "@/lib/countries";

interface CountryCodeSelectorProps {
  value: Country;
  onChange: (country: Country) => void;
  disabled?: boolean;
}

export function CountryCodeSelector({
  value,
  onChange,
  disabled = false,
}: CountryCodeSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const filteredCountries = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return COUNTRIES;

    const cleanDialQuery = trimmed.replace(/[^\d+]/g, "");
    const digitsOnlyQuery = trimmed.replace(/\D/g, "");

    return COUNTRIES.filter((country) => {
      if (country.name.toLowerCase().includes(trimmed)) return true;
      if (country.iso2.toLowerCase().includes(trimmed)) return true;
      if (cleanDialQuery && country.dialCode.toLowerCase().includes(cleanDialQuery)) {
        return true;
      }
      if (digitsOnlyQuery && country.dialCode.replace(/\D/g, "").includes(digitsOnlyQuery)) {
        return true;
      }
      return false;
    });
  }, [query]);

  useEffect(() => {
    if (!open) return;

    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    const next = !open;
    setOpen(next);
    if (next) {
      setQuery("");
      const currentIdx = COUNTRIES.findIndex((c) => c.iso2 === value.iso2);
      setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    }
  };

  const handleSelect = (country: Country) => {
    onChange(country);
    setOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        handleToggle();
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (filteredCountries.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev < filteredCountries.length - 1 ? prev + 1 : 0;
        scrollItemIntoView(next);
        return next;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev > 0 ? prev - 1 : filteredCountries.length - 1;
        scrollItemIntoView(next);
        return next;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filteredCountries[highlightedIndex] || filteredCountries[0];
      if (chosen) handleSelect(chosen);
    }
  };

  const scrollItemIntoView = (index: number) => {
    const listEl = listRef.current;
    if (!listEl) return;
    const item = listEl.children[index] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div ref={containerRef} className="relative shrink-0" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Selected country: ${value.name} (${value.dialCode}). Change country code`}
        title={`${value.name} (${value.dialCode})`}
        className="h-12 px-3 rounded-xl bg-black/20 border border-white/10 hover:border-white/30 focus:outline-none focus:border-white/40 text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
      >
        <span className="text-lg leading-none" aria-hidden="true">
          {value.flag}
        </span>
        <span className="text-xs font-semibold text-white/60 uppercase hidden sm:inline">
          {value.iso2}
        </span>
        <span className="text-sm font-semibold tabular-nums">{value.dialCode}</span>
        <ChevronDown
          className={`w-4 h-4 text-white/50 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-50 w-[min(340px,calc(100vw-3rem))] rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl overflow-hidden">
          <div className="p-2.5 border-b border-white/10 flex items-center gap-2 bg-zinc-900/70">
            <Search className="w-4 h-4 text-white/40 shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder="Search country, code, or +91..."
              aria-label="Search country"
              className="w-full bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none py-1"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setHighlightedIndex(0);
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="p-1 text-white/40 hover:text-white rounded-md"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <ul
            ref={listRef}
            role="listbox"
            aria-label="Countries"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-white/[0.04]"
          >
            {filteredCountries.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-white/40">
                No matching countries found
              </li>
            ) : (
              filteredCountries.map((country, idx) => {
                const isSelected = country.iso2 === value.iso2;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={country.iso2}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(country)}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-sm transition-colors ${
                      isHighlighted
                        ? "bg-white/10 text-white"
                        : "text-white/85 hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg leading-none shrink-0" aria-hidden="true">
                        {country.flag}
                      </span>
                      <span className="truncate font-medium">{country.name}</span>
                      <span className="text-[11px] text-white/40 uppercase shrink-0">
                        {country.iso2}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold text-white/70 tabular-nums">
                        {country.dialCode}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-400" />}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
