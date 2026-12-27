import { BrandMark } from "@/components/layout/brand";
import { ButtonLink } from "@/components/ui/button-link";

export default function NotFound() {
  return (
    <main className="page-container page-container--narrow grid min-h-[60vh] place-items-center text-center">
      <section className="surface-card w-full p-8 sm:p-12">
        <BrandMark size={72} className="mx-auto" />
        <p className="mt-5 text-6xl font-extrabold tracking-tight text-primary">۴۰۴</p>
        <h1 className="mt-3 text-2xl font-bold text-foreground">صفحه پیدا نشد</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">آدرس واردشده معتبر نیست یا صفحه حذف شده است.</p>
        <ButtonLink href="/" className="mt-6">بازگشت به خانه</ButtonLink>
      </section>
    </main>
  );
}
