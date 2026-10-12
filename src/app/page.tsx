import { Button } from "@/components/ui/button";
import Link from "next/link";
import { BrandIcon } from "@/components/ui/BrandIcon";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-6 dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-8 text-center">
        <div className="flex justify-center">
          <BrandIcon size={80} />
        </div>
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Nitin</h1>
          <p className="text-zinc-500 dark:text-zinc-400">
            Your new social experience.
          </p>
        </div>
        <div className="space-y-4 pt-4">
          <Link href="/signup">
            <Button className="w-full sm:w-auto text-lg px-8" size="lg">
              Create an account
            </Button>
          </Link>
          <Link href="/login">
            <Button variant="outline" className="w-full sm:w-auto text-lg px-8" size="lg">
              Log in
            </Button>
          </Link>
        </div>
        <p className="text-sm text-zinc-500">
          Phase 1 Environment Setup Complete.
        </p>
      </div>
    </div>
  );
}
