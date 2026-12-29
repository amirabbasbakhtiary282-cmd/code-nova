"use client";

import { useRouter } from "next/navigation";
import { Flag, Loader2, Swords, UserMinus, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { postNovaVerse } from "./api";

interface Friend {
  userId: number;
  name: string;
  weeklyXp: number;
}

/**
 * Friends, requests, blocks and duel challenges.
 *
 * Every list is read-only data from the server; every action re-checks the
 * relationship server-side (you cannot duel a stranger by editing ids, and a
 * blocked pair can never exchange requests).
 */
export function SocialPanel({
  friends,
  incoming,
  blocked,
  friendLimit,
}: {
  friends: Friend[];
  incoming: Array<{ requesterId: number; name: string }>;
  blocked: Array<{ userId: number; name: string }>;
  friendLimit: number;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState("spam");

  const run = async (key: string, path: string, body: Record<string, unknown>, okText: string) => {
    setPending(key);
    setMessage(null);
    const result = await postNovaVerse(path, body);
    setPending(null);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.message });
      return null;
    }
    setMessage({ tone: "ok", text: okText });
    router.refresh();
    return result.data as Record<string, unknown>;
  };

  return (
    <section className="surface-card p-5" aria-labelledby="nv-friends-heading">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="nv-friends-heading" className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
          <Users className="h-4 w-4 text-primary" aria-hidden /> دوستان
        </h2>
        <span className="text-[10px] text-muted-foreground" dir="ltr">
          {friends.length}/{friendLimit}
        </span>
      </div>

      <form
        className="mb-3 flex flex-wrap items-center gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!identifier.trim()) return;
          const data = await run("request", "/api/novaverse/social", { action: "request", identifier: identifier.trim() }, "درخواست دوستی ارسال شد.");
          if (data) setIdentifier("");
        }}
      >
        <label htmlFor="nv-friend-identifier" className="sr-only">ایمیل یا نام کاربری</label>
        <input
          id="nv-friend-identifier"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder="ایمیل یا نام کاربری دقیق"
          className="min-h-10 min-w-0 flex-1 rounded-full border border-border bg-surface px-3 text-[11px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          dir="ltr"
          maxLength={190}
        />
        <Button type="submit" size="sm" disabled={pending === "request" || !identifier.trim()}>
          {pending === "request" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <UserPlus className="h-3.5 w-3.5" aria-hidden />}
          درخواست
        </Button>
      </form>
      <p className="mb-3 text-[10px] text-muted-foreground">جست‌وجو دقیق است؛ هیچ فهرست عمومی از کاربران وجود ندارد.</p>

      {incoming.length > 0 ? (
        <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-3">
          <p className="mb-2 text-[11px] font-bold text-foreground">درخواست‌های دریافتی</p>
          <ul className="space-y-2">
            {incoming.map((request) => (
              <li key={request.requesterId} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-foreground">{request.name}</span>
                <span className="flex gap-1.5">
                  <Button size="sm" variant="secondary" disabled={pending === `accept-${request.requesterId}`} onClick={() => run(`accept-${request.requesterId}`, "/api/novaverse/social", { action: "respond", requesterId: request.requesterId, accept: true }, "دوست شدید.")}>
                    پذیرفتن
                  </Button>
                  <Button size="sm" variant="ghost" disabled={pending === `reject-${request.requesterId}`} onClick={() => run(`reject-${request.requesterId}`, "/api/novaverse/social", { action: "respond", requesterId: request.requesterId, accept: false }, "درخواست رد شد.")}>
                    رد
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {friends.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface/40 px-3 py-4 text-center text-[11px] text-muted-foreground">
          هنوز دوستی نداری. با دعوت هم‌مسیرت می‌توانی دوئل دوستانه بزنی.
        </p>
      ) : (
        <ul className="space-y-2">
          {friends.map((friend) => (
            <li key={friend.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface/50 px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-bold text-foreground">{friend.name}</span>
                <span className="block text-[10px] text-muted-foreground">
                  این هفته: <span dir="ltr">{friend.weeklyXp}</span> XP
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending === `duel-${friend.userId}`}
                  onClick={async () => {
                    const data = await run(`duel-${friend.userId}`, "/api/novaverse/duels", { opponentId: friend.userId }, "دوئل ساخته شد؛ به فهرست دوئل‌ها برو.");
                    if (data && typeof data.id === "number") {
                      window.location.hash = `duel-${data.id}`;
                    }
                  }}
                >
                  {pending === `duel-${friend.userId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Swords className="h-3.5 w-3.5" aria-hidden />}
                  دوئل
                </Button>
                <Button size="sm" variant="ghost" disabled={pending === `remove-${friend.userId}`} onClick={() => run(`remove-${friend.userId}`, "/api/novaverse/social", { action: "remove", userId: friend.userId }, "از فهرست دوستان حذف شد.")}>
                  <UserMinus className="h-3.5 w-3.5" aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(`block-${friend.userId}`, "/api/novaverse/social", { action: "block", userId: friend.userId }, "کاربر مسدود شد.")}>
                  مسدود
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setReportTarget(reportTarget === friend.userId ? null : friend.userId)} aria-expanded={reportTarget === friend.userId}>
                  <Flag className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </span>
              {reportTarget === friend.userId ? (
                <div className="flex w-full flex-wrap items-center gap-2 border-t border-border pt-2">
                  <label htmlFor={`report-reason-${friend.userId}`} className="text-[10px] text-muted-foreground">دلیل گزارش</label>
                  <select
                    id={`report-reason-${friend.userId}`}
                    value={reportReason}
                    onChange={(event) => setReportReason(event.target.value)}
                    className="min-h-9 rounded-full border border-border bg-surface px-2 text-[10px]"
                  >
                    <option value="spam">تبلیغ/اسپم</option>
                    <option value="harassment">آزار و اذیت</option>
                    <option value="cheating">تقلب</option>
                    <option value="other">موارد دیگر</option>
                  </select>
                  <Button size="sm" variant="danger" onClick={() => run(`report-${friend.userId}`, "/api/novaverse/social", { action: "report", userId: friend.userId, reason: reportReason }, "گزارش ثبت شد.")}>
                    ارسال گزارش
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {blocked.length > 0 ? (
        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-bold text-foreground">مسدودشده‌ها</p>
          <ul className="flex flex-wrap gap-1.5">
            {blocked.map((entry) => (
              <li key={entry.userId}>
                <Button size="sm" variant="ghost" onClick={() => run(`unblock-${entry.userId}`, "/api/novaverse/social", { action: "unblock", userId: entry.userId }, "رفع مسدودی انجام شد.")}>
                  <Badge variant="neutral">{entry.name}</Badge> رفع مسدودی
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {message ? (
        <p role="status" className={`mt-3 text-[11px] font-semibold ${message.tone === "ok" ? "text-success" : "text-error"}`}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
