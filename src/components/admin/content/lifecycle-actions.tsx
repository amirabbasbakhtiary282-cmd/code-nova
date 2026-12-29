import { ConfirmAction } from "@/components/admin/confirm-action";
import type { AdminActionState } from "@/components/admin/action-state";
import type { ContentStatus } from "@/server/repositories/types";

type AdminAction = (state: AdminActionState, formData: FormData) => Promise<AdminActionState>;

interface LifecycleActionsProps {
  action: AdminAction;
  /** Hidden fields shared by every transition (courseSlug/lessonSlug or slug). */
  baseFields: Record<string, string>;
  status: ContentStatus;
  /** «درس» | «تمرین» — used in labels and dialog copy. */
  entityLabel: string;
  title: string;
  canManage: boolean;
  canReview: boolean;
}

interface Transition {
  operation: string;
  triggerLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
}

/**
 * Renders the allowed Content Studio lifecycle transitions for the current
 * status: draft → in_review → approved → published (plus reject/revise/
 * unpublish back to draft). Buttons are permission-aware for UX only — the
 * Server Action + service + repository enforce the same rules server-side.
 */
export function LifecycleActions({
  action,
  baseFields,
  status,
  entityLabel,
  title,
  canManage,
  canReview,
}: LifecycleActionsProps) {
  const transitions: Transition[] = [];
  const q = `«${title}»`;

  if (status === "draft" && canManage) {
    transitions.push({
      operation: "submit_review",
      triggerLabel: `ارسال ${entityLabel} برای بازبینی`,
      title: `ارسال ${entityLabel} برای بازبینی`,
      description: `${q} به مرحله «در حال بازبینی» می‌رود؛ تا تأیید بازبین در سایت عمومی دیده نمی‌شود.`,
      confirmLabel: "ارسال برای بازبینی",
    });
  }
  if (status === "in_review" && canReview) {
    transitions.push(
      {
        operation: "approve",
        triggerLabel: `تأیید ${entityLabel}`,
        title: `تأیید ${entityLabel}`,
        description: `${q} تأیید می‌شود و وارد مرحله «تأییدشده» می‌شود؛ هنوز برای عموم منتشر نشده است.`,
        confirmLabel: "تأیید",
      },
      {
        operation: "reject",
        triggerLabel: "رد بازبینی",
        title: "رد بازبینی",
        description: `${q} به پیش‌نویس بازمی‌گردد؛ نویسنده می‌تواند اصلاح کند و دوباره ارسال کند.`,
        confirmLabel: "رد",
        danger: true,
      },
    );
  }
  if (status === "approved") {
    if (canReview) {
      transitions.push({
        operation: "publish",
        triggerLabel: `انتشار ${entityLabel}`,
        title: `انتشار ${entityLabel}`,
        description: `${q} بلافاصله در سایت عمومی نمایش داده می‌شود.`,
        confirmLabel: "انتشار",
      });
    }
    if (canManage) {
      transitions.push({
        operation: "revise",
        triggerLabel: "بازگشت به پیش‌نویس",
        title: "بازگشت برای بازبینی مجدد",
        description: `${q} به پیش‌نویس بازمی‌گردد؛ برای انتشار باید دوباره ارسال و تأیید شود.`,
        confirmLabel: "بازگشت به پیش‌نویس",
      });
    }
  }
  if (status === "published" && canManage) {
    transitions.push({
      operation: "unpublish",
      triggerLabel: `لغو انتشار ${entityLabel}`,
      title: `لغو انتشار ${entityLabel}`,
      description: `${q} از دسترس عموم خارج می‌شود؛ پیشرفت ثبت‌شده زبان‌آموزان حفظ می‌شود.`,
      confirmLabel: "لغو انتشار",
      danger: true,
    });
  }

  if (transitions.length === 0) {
    return (
      <p className="mt-4 text-xs text-muted-foreground">
        {status === "in_review"
          ? "این محتوا در انتظار بازبینی است؛ تغییر وضعیت نیازمند مجوز بازبینی محتواست."
          : status === "approved"
            ? "این محتوا تأیید شده است؛ انتشار آن نیازمند مجوز بازبینی محتواست."
            : "برای تغییر وضعیت انتشار، مجوز مدیریت یا بازبینی محتوا لازم است."}
      </p>
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      {transitions.map((transition) => (
        <ConfirmAction
          key={transition.operation}
          action={action}
          fields={{ ...baseFields, operation: transition.operation }}
          triggerLabel={transition.triggerLabel}
          title={transition.title}
          description={transition.description}
          confirmLabel={transition.confirmLabel}
          danger={transition.danger}
          // The transition changes this entity's status, so the revalidated
          // page swaps these buttons out; the confirmation belongs to the
          // page-level banner, not to the button that triggered it.
          feedback="banner"
        />
      ))}
    </div>
  );
}
