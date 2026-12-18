import { duplicateDraftInput } from "@/src/lib/invoice-duplicate";
import { InvoiceSchema, type Invoice } from "@/src/types/schemas";

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return InvoiceSchema.parse({
    id: "inv-1",
    number: "INV-0002",
    status: "sent",
    currency: "AUD",
    clientId: "client-1",
    clientSnapshot: { name: "Acme Pty Ltd" },
    issueDate: "2026-09-06",
    dueDate: "2026-09-20",
    lineItems: [],
    subtotalCents: 0,
    gstTotalCents: 0,
    totalCents: 0,
    balanceCents: 0,
    notes: "Thanks!",
    createdAt: "2026-09-06T00:00:00.000Z",
    updatedAt: "2026-09-06T00:00:00.000Z",
    ...overrides,
  });
}

describe("duplicateDraftInput", () => {
  it("issues the duplicate today, not on the source's issue date", () => {
    const draft = duplicateDraftInput(invoice(), "2026-12-18");
    expect(draft.issueDate).toBe("2026-12-18");
  });

  it("keeps the source's payment term for the due date", () => {
    // Source: 6 Sep → 20 Sep is 14 days.
    const draft = duplicateDraftInput(invoice(), "2026-12-18");
    expect(draft.dueDate).toBe("2027-01-01");
  });

  it("keeps a same-day due date on the same day", () => {
    const draft = duplicateDraftInput(
      invoice({ dueDate: "2026-09-06" }),
      "2026-12-18",
    );
    expect(draft.dueDate).toBe("2026-12-18");
  });

  it("handles month ends and leap years", () => {
    const draft = duplicateDraftInput(
      invoice({ issueDate: "2026-01-01", dueDate: "2026-01-31" }),
      "2028-02-01",
    );
    expect(draft.dueDate).toBe("2028-03-02");
  });

  it("leaves the due date unset when the source has none", () => {
    const draft = duplicateDraftInput(
      invoice({ dueDate: undefined }),
      "2026-12-18",
    );
    expect(draft).not.toHaveProperty("dueDate");
  });

  it("drops a due date that was before the issue date", () => {
    const draft = duplicateDraftInput(
      invoice({ issueDate: "2026-09-06", dueDate: "2026-09-01" }),
      "2026-12-18",
    );
    expect(draft).not.toHaveProperty("dueDate");
  });

  it("copies the client, currency, lines, notes and payment details", () => {
    const source = invoice({
      currency: "NZD",
      paymentInstructionsSnapshot: { bsb: "062-000", accNumber: "1234" },
    });
    const draft = duplicateDraftInput(source, "2026-12-18");
    expect(draft).toMatchObject({
      clientId: "client-1",
      clientSnapshot: { name: "Acme Pty Ltd" },
      currency: "NZD",
      lineItems: source.lineItems,
      notes: "Thanks!",
      paymentInstructionsSnapshot: source.paymentInstructionsSnapshot,
    });
  });
});
