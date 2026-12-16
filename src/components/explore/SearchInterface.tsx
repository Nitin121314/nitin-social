"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Loader2, Hash, User as UserIcon } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VerificationBadge } from "@/components/ui/VerificationBadge";

export function SearchInterface() {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 500);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{ users: any[], hashtags: any[] }>({ users: [], hashtags: [] });
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchResults = async () => {
      if (!debouncedQuery) {
        setResults({ users: [], hashtags: [] });
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(debouncedQuery)}`);
        const data = await res.json();
        if (data.success) {
          setResults(data.data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [debouncedQuery]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = () => {
    setIsOpen(false);
  };

  const hasResults = results.users.length > 0 || results.hashtags.length > 0;

  return (
    <div className="relative w-full max-w-2xl mx-auto z-50" ref={containerRef}>
      <form 
        className="relative" 
        onSubmit={(e) => {
          e.preventDefault();
          if (query.startsWith("#")) {
            router.push(`/explore/tags/${query.slice(1)}`);
          }
        }}
      >
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-white/50" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Search users or #hashtags..."
          className="w-full glass-panel border border-white/10 rounded-full pl-12 pr-10 py-3 outline-none text-white placeholder-white/50 focus:border-white/30 transition-colors shadow-3d"
        />
        {loading && (
          <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-white/50" />
        )}
      </form>

      {isOpen && query.length > 0 && (
        <div className="absolute top-full mt-2 w-full glass-panel border border-white/10 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[60vh] overflow-y-auto no-scrollbar">
          {!loading && !hasResults ? (
            <div className="p-8 text-center text-white/50 text-sm">
              No results found
            </div>
          ) : (
            <div className="flex flex-col py-2">
              {/* Users */}
              {results.users.length > 0 && (
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-white/40 px-4 py-2 uppercase tracking-wider">Users</span>
                  {results.users.map(user => (
                    <Link 
                      key={user.id} 
                      href={`/${user.username}`} 
                      className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
                      onClick={handleSelect}
                    >
                      <Avatar className="h-10 w-10 border border-white/10">
                        <AvatarImage src={user.image || ""} />
                        <AvatarFallback className="bg-zinc-800"><UserIcon className="w-4 h-4 text-white/50" /></AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col overflow-hidden">
                        <span className="font-semibold text-white text-sm truncate flex items-center gap-1">
                          {user.username}
                          <VerificationBadge
                            isVerified={user.profile?.isVerified}
                            verificationTier={user.profile?.verificationTier}
                            size="xs"
                          />
                        </span>
                        <span className="text-xs text-white/50 truncate">{user.name}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {/* Hashtags */}
              {results.hashtags.length > 0 && (
                <div className="flex flex-col">
                  {results.users.length > 0 && <div className="h-px bg-white/5 my-2 mx-4" />}
                  <span className="text-xs font-semibold text-white/40 px-4 py-2 uppercase tracking-wider">Hashtags</span>
                  {results.hashtags.map(tag => (
                    <Link 
                      key={tag.id} 
                      href={`/explore/tags/${tag.name}`} 
                      className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
                      onClick={handleSelect}
                    >
                      <div className="h-10 w-10 rounded-full border border-white/10 bg-white/5 flex items-center justify-center shrink-0">
                        <Hash className="w-5 h-5 text-white/70" />
                      </div>
                      <div className="flex flex-col overflow-hidden">
                        <span className="font-semibold text-white text-sm truncate">#{tag.name}</span>
                        <span className="text-xs text-white/50">{tag._count.posts} {tag._count.posts === 1 ? 'post' : 'posts'}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
