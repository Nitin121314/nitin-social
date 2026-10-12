import Image from "next/image";

interface BrandIconProps {
  className?: string;
  size?: number;
}

export function BrandIcon({ className = "", size = 32 }: BrandIconProps) {
  return (
    <Image
      src="/brand/nitin-social-icon.jpg"
      alt="Nitin Social"
      width={size}
      height={size}
      className={`object-contain ${className}`}
      priority
      unoptimized
    />
  );
}
