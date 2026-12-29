"use client";

import { useRouter } from "next/navigation";
import { Loader2, LogOut, Plus, Users2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { postNovaVerse } from "./api";

interface SquadData {
  name: string;
  code: string;
  members: Array<{ userId: number; name: string; role: string; weeklyXp: number; isSelf: boolean }>;
  weeklyXp: number;
  goal: number;
  percent: number;
  claimed: boolean;
  maxMembers: number;
}

export function SquadPanel({ initial }: { initial: SquadData | null }) {
  const router = useRouter();
  const [squad, setSquad] = useState(initial);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const call = async (key: string, body: Record<string, unknown>, okText: string) => {
    setPending(key);
    setMessage(null);
    const result = await postNovaVerse("/api/novaverse/squads", body);
    setPending(null);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.message });
      return false;
    }
    setMessage({ tone: "ok", text: okText });
    router.refresh();
    return true;
  };

  if (!squad) {
    return (
      <section className="surface-card p-5" aria-labelledby="nv-squad-heading">
        <h2 id="nv-squad-heading" className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
          <Users2 className="h-4 w-4 text-primary" aria-hidden /> گروه (Squad)
        </h2>
        <p className="mb-3 text-[11px] leading-5 text-muted-foreground">
          با دو تا پنج نفر یک گروه بساز؛ هدف هفتگی گروه از جمع XP اعضا ساخته می‌شود. پاداش گروه هم مثل بقیه
          فقط از فعالیت بررسی‌شده می‌آید.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <form
            className="flex flex-col gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (name.trim().length < 3) {
                setMessage({ tone: "error", text: "نام گروه باید دست‌کم ۳ نویسه باشد." });
                return;
              }
              const ok = await call("create", { action: "create", name: name.trim() }, "گروه ساخته شد.");
              if (ok) setName("");
            }}
          >
            <label htmlFor="nv-squad-name" className="text-[10px] font-semibold text-muted-foreground">نام گروه</label>
            <input
              id="nv-squad-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              className="min-h-10 rounded-full border border-border bg-surface px-3 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="مثلاً کدنویس‌های شب"
            />
            <Button type="submit" size="sm" disabled={pending === "create"}>
              {pending === "create" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
              ساخت گروه
            </Button>
          </form>
          <form
            className="flex flex-col gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!code.trim()) return;
              const ok = await call("join", { action: "join", code: code.trim().toUpperCase() }, "به گروه پیوستی.");
              if (ok) setCode("");
            }}
          >
            <label htmlFor="nv-squad-code" className="text-[10px] font-semibold text-muted-foreground">کد دعوت</label>
            <input
              id="nv-squad-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={10}
              dir="ltr"
              className="min-h-10 rounded-full border border-border bg-surface px-3 text-[11px] uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="ABC123"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={pending === "join" || !code.trim()}>
              {pending === "join" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
              پیوستن
            </Button>
          </form>
        </div>
        {message ? (
          <p role="status" className={`mt-3 text-[11px] font-semibold ${message.tone === "ok" ? "text-success" : "text-error"}`}>{message.text}</p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="surface-card p-5" aria-labelledby="nv-squad-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="nv-squad-heading" className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
          <Users2 className="h-4 w-4 text-primary" aria-hidden /> {squad.name}
        </h2>
        <Badge variant="info">
          کد دعوت: <span dir="ltr" className="font-mono">{squad.code}</span>
        </Badge>
      </div>
      <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
        <span>XP این هفتهٔ گروه</span>
        <span dir="ltr">{squad.weeklyXp} / {squad.goal}</span>
      </div>
      <Progress value={squad.percent} label="پیشرفت هفتگی گروه" />

      <ul className="mt-3 space-y-1.5">
        {squad.members.map((member) => (
          <li key={member.userId} className="flex items-center justify-between rounded-xl border border-border bg-surface/50 px-3 py-1.5 text-[11px]">
            <span className="font-semibold text-foreground">
              {member.name}
              {member.isSelf ? <span className="ml-1 text-[9px] text-primary">(تو)</span> : null}
            </span>
            <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
              <Badge variant="neutral">{member.role}</Badge>
              <span dir="ltr">{member.weeklyXp} XP</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {squad.claimed ? (
          <Badge variant="success">پاداش این هفته دریافت شد</Badge>
        ) : (
          <Button size="sm" disabled={pending === "claim" || squad.percent < 100} onClick={() => call("claim", { action: "claim" }, "پاداش گروه ثبت شد.")}>
            {pending === "claim" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
            دریافت پاداش گروه
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={pending === "leave"}
          onClick={async () => {
            const ok = await call("leave", { action: "leave" }, "از گروه خارج شدی.");
            if (ok) setSquad(null);
          }}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden /> خروج از گروه
        </Button>
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">
        ظرفیت گروه {squad.maxMembers} نفر است؛ هر عضو فقط یک گروه دارد.
      </p>
      {message ? (
        <p role="status" className={`mt-3 text-[11px] font-semibold ${message.tone === "ok" ? "text-success" : "text-error"}`}>{message.text}</p>
      ) : null}
    </section>
  );
}
