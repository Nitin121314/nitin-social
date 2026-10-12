"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Loader2, Hash, User as UserIcon } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
                          {user.profile?.isVerified && (
                            <svg className="w-3.5 h-3.5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M10.15 1.55c1.13-.8 2.57-.8 3.7 0l1.24.88c.44.31 1 .43 1.53.31l1.48-.34c1.35-.31 2.65.65 2.8 2.03l.18 1.5c.06.53.35 1 .8 1.33l1.24.88c1.13.8 1.48 2.3.77 3.42l-.76 1.3c-.27.46-.35 1.02-.2 1.54l.43 1.46c.38 1.32-.4 2.68-1.74 3.03l-1.46.38c-.52.14-1 .47-1.31.91l-.8 1.25c-.75 1.16-2.25 1.46-3.4.7l-1.3-.86c-.46-.3-1.03-.35-1.55-.17l-1.42.48c-1.3.44-2.7-.4-3.05-1.74l-.38-1.46c-.14-.52-.47-1-.91-1.31l-1.25-.8c-1.16-.75-1.46-2.25-.7-3.4l.86-1.3c.3-.46.35-1.03.17-1.55l-.48-1.42c-.44-1.3.4-2.7 1.74-3.05l1.46-.38c.52-.14 1-.47 1.31-.91l.8-1.25c.75-1.16 2.25-1.46 3.4-.7l1.3.86z"/>
                              <path fill="#000" d="M10.2 15.6l-3.3-3.3 1.4-1.4 1.9 1.9 5.3-5.3 1.4 1.4z"/>
                            </svg>
                          )}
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
