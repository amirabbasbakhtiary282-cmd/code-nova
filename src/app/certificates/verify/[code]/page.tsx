import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { PrintButton } from "@/components/certificates/print-button";
import { verifyCertificate } from "@/server/services/projects";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return {
    title: "تأیید گواهی CodeNova",
    description: "صفحهٔ عمومی بررسی اصالت گواهی دوره در CodeNova",
    // Verification codes are capability URLs; keep them out of search indexes.
    robots: { index: false, follow: false },
    alternates: { canonical: `/certificates/verify/${code}` },
  };
}

export default async function VerifyCertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const result = await verifyCertificate(code);

  const hdrs = await headers();
  const host = hdrs.get("host") ?? "localhost:3000";
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  const verifyUrl = `${proto}://${host}/certificates/verify/${code}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 220, margin: 1 }).catch(() => null);

  if (result.status === "not_found") {
    return (
      <main className="page-container page-container--narrow">
        <Card>
          <CardTitle>گواهی‌ای با این کد یافت نشد</CardTitle>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            کد <code dir="ltr" className="font-mono">{code}</code> در سامانهٔ CodeNova ثبت نشده است.
            ممکن است کد اشتباه وارد شده باشد.
          </p>
          <p className="mt-3 text-sm">
            <Link href="/certificates" className="text-primary hover:underline">
              گواهی‌نامه‌های من ←
            </Link>
          </p>
        </Card>
      </main>
    );
  }

  const valid = result.status === "valid";
  const issuedLabel = result.issuedAt
    ? new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" }).format(result.issuedAt)
    : "—";

  return (
    <main className="page-container page-container--narrow">
      <div className="certificate-print rounded-[1.75rem] border border-border bg-surface p-6 sm:p-8" dir="rtl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-wide text-muted-foreground">CodeNova — گواهی اتمام دوره</p>
            <h1 className="mt-2 text-2xl font-extrabold">گواهی تکمیل دوره</h1>
          </div>
          <Badge variant={valid ? "success" : "error"}>{valid ? "معتبر" : "باطل‌شده"}</Badge>
        </div>

        <p className="mt-6 text-sm leading-8">
          بدین‌وسیله گواهی می‌شود که <strong>{result.learnerName}</strong> دورهٔ{" "}
          <strong>«{result.courseTitle}»</strong> را در پلتفرم آموزشی CodeNova به‌طور کامل به پایان
          رسانده است.
        </p>

        <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-[1.35rem] border border-border px-4 py-3">
            <dt className="text-xs text-muted-foreground">نام دارنده</dt>
            <dd className="mt-1 font-semibold">{result.learnerName}</dd>
          </div>
          <div className="rounded-[1.35rem] border border-border px-4 py-3">
            <dt className="text-xs text-muted-foreground">دوره</dt>
            <dd className="mt-1 font-semibold">{result.courseTitle}</dd>
          </div>
          <div className="rounded-[1.35rem] border border-border px-4 py-3">
            <dt className="text-xs text-muted-foreground">تاریخ صدور</dt>
            <dd className="mt-1 font-semibold">{issuedLabel}</dd>
          </div>
          <div className="rounded-[1.35rem] border border-border px-4 py-3">
            <dt className="text-xs text-muted-foreground">کد تأیید</dt>
            <dd className="mt-1 font-mono text-xs font-semibold" dir="ltr" style={{ textAlign: "right" }}>
              {result.code}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          {qrDataUrl ? (
            <div className="rounded-[1.35rem] border border-border bg-white p-2">
              <Image src={qrDataUrl} alt="QR کد تأیید گواهی" width={132} height={132} unoptimized />
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs leading-6 text-muted-foreground">
              با اسکن QR یا مراجعه به نشانی زیر، اصالت این گواهی را بررسی کن:
            </p>
            <p className="mt-1 break-all font-mono text-xs" dir="ltr" style={{ textAlign: "right" }}>
              {verifyUrl}
            </p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              وضعیت: {valid ? "معتبر و در حال استفاده" : "این گواهی توسط CodeNova باطل شده است و دیگر معتبر نیست."}
            </p>
          </div>
        </div>

        <p className="mt-6 border-t border-border pt-4 text-xs leading-6 text-muted-foreground">
          این گواهی، گواهی داخلی پلتفرم CodeNova است و به‌عنوان مدرک رسمی مورد تأیید هیچ نهاد بیرونی
          معرفی نمی‌شود. اصالت آن فقط از طریق همین صفحهٔ تأیید و کد یکتای بالا قابل بررسی است.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <Link href="/certificates" className="text-sm text-primary hover:underline">
          همهٔ گواهی‌های من ←
        </Link>
      </div>
    </main>
  );
}
