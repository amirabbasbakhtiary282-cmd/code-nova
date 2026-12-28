import { Megaphone } from "lucide-react";

/**
 * Site-wide announcement bar. Renders the RAW TEXT set by the content team
 * (React escapes it — no HTML). Returns null when no banner is configured or
 * when the value is blank, so the layout stays identical to before.
 */
export function AnnouncementBanner({ text }: { text: string }) {
  const cleaned = text.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!cleaned) return null;
  return (
    <div
      role="status"
      className="border-b border-primary/30 bg-primary/10 px-4 py-2 text-center text-xs font-semibold text-foreground sm:text-sm"
    >
      <Megaphone className="me-1.5 inline h-3.5 w-3.5 align-[-0.15em] text-primary" aria-hidden />
      {cleaned}
    </div>
  );
}
