import Link from "next/link";
import { Brand } from "./brand";

const courseLinks = [
  { href: "/courses/html-basics", label: "HTML از صفر" },
  { href: "/courses/css-fundamentals", label: "CSS و طراحی" },
  { href: "/courses/js-intro", label: "JavaScript مقدماتی" },
];

const productLinks = [
  { href: "/lab", label: "آزمایشگاه" },
  { href: "/exercises", label: "تمرین‌ها" },
  { href: "/nova", label: "Nova AI" },
  { href: "/path", label: "مسیر یادگیری" },
  { href: "/projects", label: "پروژه‌های من" },
  { href: "/portfolio", label: "نمونه‌کارها" },
  { href: "/certificates", label: "گواهی‌نامه‌ها" },
  { href: "/search", label: "جست‌وجو" },
  { href: "/blog", label: "رسانهٔ کدنوا" },
  { href: "/dashboard", label: "داشبورد" },
];

export function Footer() {
  return (
    <footer className="app-footer">
      <div className="footer-inner">
        <div>
          <Brand />
          <p className="mt-3 max-w-xs text-sm leading-7 text-muted-foreground">
            یادگیری برنامه‌نویسی به فارسی، از مفهوم تا تمرین واقعی.
          </p>
        </div>
        <div>
          <p className="footer-title">دوره‌ها</p>
          <ul className="space-y-0.5">
            {courseLinks.map((item) => <li key={item.href}><Link href={item.href} className="footer-link">{item.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="footer-title">محصول</p>
          <ul className="space-y-0.5">
            {productLinks.map((item) => <li key={item.href}><Link href={item.href} className="footer-link">{item.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="footer-title">ارتباط</p>
          <a href="mailto:hello@codenova.ir" className="footer-link" dir="ltr">hello@codenova.ir</a>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">مسیر یادگیری شخصی، بدون ترجمه منابع پراکنده.</p>
        </div>
      </div>
      <div className="footer-bottom">© {new Date().getFullYear()} کدنوا — همه حقوق محفوظ است.</div>
    </footer>
  );
}
