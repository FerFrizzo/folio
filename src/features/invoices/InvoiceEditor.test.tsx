import { Platform } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { format } from "date-fns";
import { InvoiceEditor } from "@/src/features/invoices/InvoiceEditor";
import { InvoiceSchema, SettingsSchema, type Invoice } from "@/src/types/schemas";

const mockCreateDraft = jest.fn();
const mockUpdateDraft = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn(), push: jest.fn() }),
}));
jest.mock("@/src/features/invoices/queries", () => ({
  useCreateDraft: () => ({ mutateAsync: mockCreateDraft }),
  useUpdateDraft: () => ({ mutateAsync: mockUpdateDraft }),
  useMarkSent: () => ({ mutateAsync: jest.fn() }),
  useSetDraftNumber: () => ({ mutateAsync: jest.fn() }),
  useCheckNumberExists: () => jest.fn(),
}));
jest.mock("@/src/features/settings/queries", () => ({
  useProfile: () => ({ data: undefined }),
  useSettings: () => ({ data: mockSettings }),
  useEntitlement: () => "free",
  useInvoiceCounter: () => ({ data: 0 }),
}));
jest.mock("@/src/components/ui/Toast", () => ({
  useToast: () => ({ show: jest.fn() }),
}));
jest.mock("@/src/lib/useSuccessButton", () => ({
  useSuccessButton: () => ({ succeeded: false, triggerSuccess: jest.fn() }),
}));
// The sections pull in their own queries; the issue date doesn't depend on them.
jest.mock("@/src/features/invoices/sections/ClientSection", () => ({
  ClientSection: () => null,
}));
jest.mock("@/src/features/invoices/sections/ItemsSection", () => ({
  ItemsSection: () => null,
}));
jest.mock("@/src/features/invoices/sections/PaymentSection", () => ({
  PaymentSection: () => null,
}));
jest.mock("@/src/features/invoices/sections/NotesSection", () => ({
  NotesSection: () => null,
}));
jest.mock("@/src/features/invoices/InvoicePreviewModal", () => ({
  InvoicePreviewModal: () => null,
}));
jest.mock("@/src/lib/pdf/generate", () => ({
  generateInvoicePdf: jest.fn(),
  shareInvoicePdf: jest.fn(),
}));
jest.mock("@/src/features/invoices/manualSend", () => ({
  completeManualSend: jest.fn(),
}));

const mockSettings = SettingsSchema.parse({});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function draft(overrides: Partial<Invoice> = {}): Invoice {
  return InvoiceSchema.parse({
    id: "inv-3",
    number: "DRAFT",
    status: "draft",
    currency: "AUD",
    clientId: null,
    clientSnapshot: { name: "Acme Pty Ltd" },
    issueDate: "2026-09-06",
    lineItems: [],
    subtotalCents: 0,
    gstTotalCents: 0,
    totalCents: 0,
    balanceCents: 0,
    createdAt: "2026-09-06T00:00:00.000Z",
    updatedAt: "2026-09-06T00:00:00.000Z",
    ...overrides,
  });
}

function renderEditor(initial?: Invoice) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <InvoiceEditor {...(initial ? { initial } : {})} />
    </SafeAreaProvider>,
  );
}

function pickIssueDate(
  view: ReturnType<typeof render>,
  year: number,
  monthIndex: number,
  day: number,
) {
  fireEvent.press(view.getByLabelText("Issue date"));
  const date = new Date(year, monthIndex, day);
  act(() => {
    // Only the opened field's sheet is mounted, so this is the issue-date picker.
    view
      .getByTestId("date-picker")
      .props.onChange(
        { type: "set", nativeEvent: { timestamp: date.getTime(), utcOffset: 0 } },
        date,
      );
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdateDraft.mockResolvedValue(undefined);
  mockCreateDraft.mockResolvedValue(draft({ id: "new-1" }));
  Platform.OS = "ios";
});

describe("InvoiceEditor issue date", () => {
  it("shows the draft's issue date", () => {
    const view = renderEditor(draft());
    expect(view.getByLabelText("Issue date").props.accessibilityValue).toEqual({
      text: "6 Sep 2026",
    });
  });

  it("defaults a new invoice to today", () => {
    const view = renderEditor();
    const today = new Date();
    const expected = `${today.getDate()} ${format(today, "MMM yyyy")}`;
    expect(view.getByLabelText("Issue date").props.accessibilityValue).toEqual({
      text: expected,
    });
  });

  // Regression: the issue date had no setter or field, so a duplicated
  // invoice was stuck on the source's date.
  it("saves a changed issue date on an existing draft", async () => {
    const view = renderEditor(draft());
    pickIssueDate(view, 2026, 11, 18);
    expect(view.getByLabelText("Issue date").props.accessibilityValue).toEqual({
      text: "18 Dec 2026",
    });

    fireEvent.press(view.getByText("Save draft"));

    await waitFor(() => expect(mockUpdateDraft).toHaveBeenCalled());
    expect(mockUpdateDraft.mock.calls[0]![0]).toMatchObject({
      id: "inv-3",
      patch: { issueDate: "2026-12-18" },
    });
  });

  it("ignores a dismissed picker", () => {
    const view = renderEditor(draft());
    fireEvent.press(view.getByLabelText("Issue date"));
    act(() => {
      view
        .getByTestId("date-picker")
        .props.onChange({ type: "dismissed", nativeEvent: {} }, undefined);
    });
    expect(view.getByLabelText("Issue date").props.accessibilityValue).toEqual({
      text: "6 Sep 2026",
    });
  });
});
