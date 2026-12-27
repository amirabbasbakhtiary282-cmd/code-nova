import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { Brand, BrandMark } from "./brand";

export function AuthShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="page-container">
      <div className="surface-card surface-card--raised mx-auto max-w-5xl overflow-hidden">
        <div className="grid lg:grid-cols-[.86fr_1.14fr]">
          <aside className="gradient-card m-3 flex min-h-64 flex-col justify-between p-5 sm:m-4 sm:p-7">
            <div>
              <BrandMark size={76} />
              <p className="eyebrow mt-6">کدنوا</p>
              <h2 className="text-2xl font-black leading-relaxed text-foreground">یادگیری را به یک عادت تبدیل کن.</h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">حساب کاربری، پیشرفت تو را در دستگاه‌های مختلف همراهت نگه می‌دارد.</p>
            </div>
            <ul className="mt-7 space-y-3 text-xs text-muted-foreground">
              {["ذخیره پیشرفت درس و تمرین", "یادداشت و نشانه شخصی", "همگام‌سازی با حساب کاربری"].map((item) => (
                <li key={item} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />{item}</li>
              ))}
            </ul>
          </aside>
          <section className="min-w-0 p-5 sm:p-8 lg:p-10">
            <div className="mb-6 lg:hidden"><Brand /></div>
            <p className="eyebrow">حساب کاربری</p>
            <h1 className="page-title">{title}</h1>
            <p className="page-description">{description}</p>
            <div className="mt-6">{children}</div>
            <Link href="/courses" className="mt-6 inline-flex text-xs text-muted-foreground hover:text-primary">ادامه بدون حساب و مرور دوره‌ها ←</Link>
          </section>
        </div>
      </div>
    </main>
  );
}
