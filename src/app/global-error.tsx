"use client";

/**
 * Last-resort boundary when the root layout itself fails. It renders outside
 * the normal layout, so global CSS may be unavailable — inline styles keep the
 * page readable and on-brand (dark base, Vazirmatn, RTL) even then.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fa" dir="rtl">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#080d1a",
          color: "#e6ebf5",
          fontFamily: "Vazirmatn, system-ui, sans-serif",
          textAlign: "center",
          padding: "2rem",
        }}
      >
        <div style={{ maxWidth: 480 }}>
          <p style={{ fontSize: 48, fontWeight: 800, color: "#7c9cff", margin: 0 }}>۵۰۰</p>
          <h1 style={{ fontSize: 22, fontWeight: 700, marginTop: 12 }}>مشکلی پیش آمد</h1>
          <p style={{ fontSize: 14, lineHeight: 1.9, color: "#9aa7bf", marginTop: 12 }}>
            بارگذاری صفحه با خطا مواجه شد. لطفاً دوباره تلاش کنید.
          </p>
          {error.digest ? (
            <p
              dir="ltr"
              style={{ fontSize: 12, color: "#9aa7bf", fontFamily: "monospace", marginTop: 8 }}
            >
              {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 24,
              padding: "10px 24px",
              borderRadius: 12,
              border: "1px solid #7c9cff",
              background: "#7c9cff",
              color: "#080d1a",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            تلاش دوباره
          </button>
        </div>
      </body>
    </html>
  );
}
