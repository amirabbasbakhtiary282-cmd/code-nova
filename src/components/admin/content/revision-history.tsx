import { Card } from "@/components/ui/card";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { restoreRevisionAction } from "@/app/admin/(panel)/content/actions";
import type { ContentRevisionSummary } from "@/server/repositories/types";
import { formatContentDateTime } from "./content-badges";

/**
 * Revision history for one entity. Each row can roll the entity back to that
 * snapshot; the rollback itself is snapshotted first, so it is reversible too.
 */
export function RevisionHistory({ revisions, back }: { revisions: ContentRevisionSummary[]; back: string }) {
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="text-base font-extrabold text-foreground">تاریخچه بازبینی‌ها</h2>
      <p className="mt-1 text-xs leading-6 text-muted-foreground">
        هر ذخیره و تغییر وضعیت یک نسخه از محتوای پیشین را ثبت می‌کند. بازگردانی نیز پیش از اعمال، نسخه فعلی را ثبت می‌کند؛ بنابراین بازگردانی هم برگشت‌پذیر است.
      </p>
      {revisions.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">هنوز بازبینی‌ای ثبت نشده است.</p>
      ) : (
        <ol className="mt-4 flex flex-col divide-y divide-border">
          {revisions.map((revision) => (
            <li key={revision.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  بازبینی <span className="tabular-nums">#{revision.id}</span>
                  {revision.note ? <span className="text-muted-foreground"> — {revision.note}</span> : null}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatContentDateTime(revision.createdAt)} · ثبت‌کننده: {revision.actorName ?? "نامشخص"}
                </p>
              </div>
              <ConfirmAction
                action={restoreRevisionAction}
                fields={{ revisionId: String(revision.id), back }}
                triggerLabel="بازگردانی"
                title="بازگردانی به این بازبینی"
                description={`محتوای فعلی با بازبینی #${revision.id} جایگزین می‌شود. نسخه فعلی پیش از بازگردانی در تاریخچه ثبت می‌شود؛ این عملیات برگشت‌پذیر است.`}
                confirmLabel="بازگردانی"
              />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
