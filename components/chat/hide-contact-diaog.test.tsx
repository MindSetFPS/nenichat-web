/**
 * @jest-environment jsdom
 *
 * Component test for `HideContactDialogContent`.
 *
 * The component talks to `GET/POST/DELETE /api/contacts/:id/hide` via `fetch`.
 * `fetch` is mocked here so the assertions cover the real contract: when it
 * reads the hidden state, and what it sends when the user toggles it.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { Contact } from "@nenichat/domain/Contacts/domain/Contact";

import { HideContactDialogContent } from "./hide-contact-diaog";

const fetchMock = jest.fn();

function contact(overrides: Partial<Contact> = {}): Contact {
    return Object.assign(
        new Contact(
            5,
            1,
            1,
            "5511999999999",
            null,
            null,
            null,
            "Ana",
            false,
            false,
            new Date("2026-01-01T00:00:00.000Z"),
            new Date("2026-01-01T00:00:00.000Z")
        ),
        overrides
    );
}

function response(ok: boolean): Response {
    return { ok } as Response;
}

function mockByMethod(responses: { GET?: boolean; POST?: boolean; DELETE?: boolean }) {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(response(responses[init?.method as keyof typeof responses] ?? true))
    );
}

function renderDialog(
    overrides: {
        contact?: Contact;
        open?: boolean;
        onSubmitSuccess?: jest.Mock;
        onOpenChange?: jest.Mock;
    } = {}
) {
    return render(
        <HideContactDialogContent
            contact={overrides.contact ?? contact()}
            open={overrides.open ?? true}
            onSubmitSuccess={overrides.onSubmitSuccess ?? jest.fn()}
            onOpenChange={overrides.onOpenChange ?? jest.fn()}
        />
    );
}

beforeAll(() => {
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.matchMedia = (query: string) =>
        ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            addListener: jest.fn(),
            removeListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }) as unknown as MediaQueryList;
});

beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
    cleanup();
});

describe("HideContactDialogContent hidden-state lookup", () => {
    it("does not fetch when the dialog is closed", () => {
        renderDialog({ open: false });

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("does not fetch when the contact has no id, and renders nothing", () => {
        const { container } = renderDialog({ contact: contact({ id: null }) });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(container.innerHTML).toBe("");
    });

    it("reads the hidden state with GET /api/contacts/:id/hide", async () => {
        mockByMethod({ GET: false });

        renderDialog();

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith("/api/contacts/5/hide", { method: "GET" })
        );
    });

    it("shows the hide copy when the contact is not hidden", async () => {
        mockByMethod({ GET: false });

        renderDialog();

        expect(await screen.findByRole("heading", { name: "Ignorar" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Ignorar" })).toBeTruthy();
    });

    it("shows the unhide copy when the contact is already hidden", async () => {
        mockByMethod({ GET: true });

        renderDialog();

        expect(await screen.findByRole("heading", { name: "Dejar de ignorar" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Dejar de ignorar" })).toBeTruthy();
    });
});

describe("HideContactDialogContent toggle action", () => {
    it("hides with POST, then reports success and closes", async () => {
        const onSubmitSuccess = jest.fn();
        const onOpenChange = jest.fn();
        mockByMethod({ GET: false, POST: true });

        renderDialog({ onSubmitSuccess, onOpenChange });

        fireEvent.click(await screen.findByRole("button", { name: "Ignorar" }));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith("/api/contacts/5/hide", { method: "POST" })
        );
        expect(onSubmitSuccess).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("unhides with DELETE when the contact was hidden", async () => {
        const onSubmitSuccess = jest.fn();
        const onOpenChange = jest.fn();
        mockByMethod({ GET: true, DELETE: true });

        renderDialog({ onSubmitSuccess, onOpenChange });

        fireEvent.click(await screen.findByRole("button", { name: "Dejar de ignorar" }));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith("/api/contacts/5/hide", { method: "DELETE" })
        );
        expect(onSubmitSuccess).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("does not report success or close when the request fails", async () => {
        const onSubmitSuccess = jest.fn();
        const onOpenChange = jest.fn();
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        mockByMethod({ GET: false, POST: false });

        renderDialog({ onSubmitSuccess, onOpenChange });

        fireEvent.click(await screen.findByRole("button", { name: "Ignorar" }));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith("/api/contacts/5/hide", { method: "POST" })
        );
        expect(onSubmitSuccess).not.toHaveBeenCalled();
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(consoleError).toHaveBeenCalledWith("Error hiding contact");

        consoleError.mockRestore();
    });
});
