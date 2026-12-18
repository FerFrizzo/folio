import { addDays, differenceInCalendarDays } from "date-fns";
import { dateFromIso, isoFromDate } from "@/src/lib/iso-date";
import type { Invoice, InvoiceDraftInput } from "@/src/types/schemas";

// The draft a "Duplicate as draft" creates. It is a new invoice, so it is
// issued today, not on the source's issue date. A due date keeps the source's
// payment term (e.g. 14 days after issue), counted from today.
export function duplicateDraftInput(
  source: Invoice,
  today: string,
): InvoiceDraftInput {
  const dueDate = shiftedDueDate(source.issueDate, source.dueDate, today);
  return {
    clientId: source.clientId,
    clientSnapshot: source.clientSnapshot,
    currency: source.currency,
    issueDate: today,
    ...(dueDate ? { dueDate } : {}),
    lineItems: source.lineItems,
    notes: source.notes,
    paymentInstructionsSnapshot: source.paymentInstructionsSnapshot,
  };
}

function shiftedDueDate(
  issueDate: string,
  dueDate: string | undefined,
  today: string,
): string | undefined {
  if (!dueDate) return undefined;
  const issued = dateFromIso(issueDate);
  const due = dateFromIso(dueDate);
  const start = dateFromIso(today);
  if (!issued || !due || !start) return undefined;
  const termDays = differenceInCalendarDays(due, issued);
  if (termDays < 0) return undefined;
  return isoFromDate(addDays(start, termDays)) ?? undefined;
}
