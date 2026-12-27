import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const LOGO_SRC = "/images/code-nova-logo.png";

export function BrandMark({ className, size = 40, priority = false }: { className?: string; size?: number; priority?: boolean }) {
  return (
    <Image
      src={LOGO_SRC}
      alt=""
      width={size}
      height={size}
      priority={priority}
      className={cn("brand-mark", className)}
      style={{ width: size, height: size }}
    />
  );
}

export function Brand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link href="/" className={cn("brand", className)} aria-label="کدنوا — صفحه اصلی">
      <BrandMark size={compact ? 32 : 38} priority />
      {!compact ? <span className="brand-word">کدنوا</span> : null}
    </Link>
  );
}
