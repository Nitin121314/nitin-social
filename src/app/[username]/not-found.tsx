import Link from "next/link";
import { UserX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ProfileNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-panel p-10 rounded-3xl border border-white/10 shadow-3d max-w-sm w-full text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent z-0 pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center gap-6">
          <div className="p-4 bg-white/10 rounded-full border border-white/20">
            <UserX className="h-12 w-12 text-white/70" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">User Not Found</h2>
            <p className="text-white/60 text-sm leading-relaxed">
              This account doesn&apos;t exist or may have been removed.
            </p>
          </div>
          <Link href="/explore">
            <Button className="w-full bg-white text-black hover:bg-zinc-200 rounded-xl font-bold h-11">
              Explore People
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
