/**
 * @jest-environment jsdom
 *
 * Component test for `HiddenContactsSettings`.
 *
 * The component fetches `GET /api/contacts/hidden` and renders one row per
 * contact. `fetch` and `next/navigation` are mocked here so the assertions
 * cover the real contract (which URL is requested, what a click navigates to),
 * and the avatar primitives are reduced to plain elements so we can lock in the
 * regression that caused an infinite update loop: exactly one `avatar-image`
 * per `Avatar` root, and `avatar-fallback` never containing another image.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";

import { HiddenContactsSettings } from "./hidden-contacts-settings";

const pushMock = jest.fn();

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push: pushMock }),
    useSearchParams: () => new URLSearchParams("settings=true&keep=1"),
}));

jest.mock("@/components/contact-avatar", () => ({
    __esModule: true,
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ seed }: { seed: string }) => <img data-slot="avatar-image" alt={seed} />,
}));

jest.mock("@/components/ui/avatar", () => ({
    Avatar: ({ children, ...props }: React.ComponentProps<"div">) => (
        <div data-slot="avatar" {...props}>{children}</div>
    ),
    // eslint-disable-next-line @next/next/no-img-element
    AvatarImage: (props: React.ComponentProps<"img">) => <img data-slot="avatar-image" alt="" {...props} />,
    AvatarFallback: ({ children, ...props }: React.ComponentProps<"div">) => (
        <div data-slot="avatar-fallback" {...props}>{children}</div>
    ),
}));

const fetchMock = jest.fn();

function contact(overrides: Partial<IContact> = {}): IContact {
    return {
        id: 1,
        contact_name: "Ana",
        phone_number: "5511999999999",
        lid: null,
        ...overrides,
    } as IContact;
}

function mockContacts(contacts: IContact[]) {
    fetchMock.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(contacts),
    } as Response);
}

beforeEach(() => {
    fetchMock.mockReset();
    pushMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
    cleanup();
});

describe("HiddenContactsSettings", () => {
    it("fetches the hidden contacts and renders one avatar per row", async () => {
        mockContacts([
            contact({ id: 1, contact_name: "Ana" }),
            contact({ id: 2, contact_name: "Beto", phone_number: null, lid: "123@lid" }),
        ]);

        const { container } = render(<HiddenContactsSettings />);

        expect(await screen.findByText("Ana")).toBeTruthy();
        expect(screen.getByText("Beto")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledWith("/api/contacts/hidden", {
            credentials: "include",
        });

        expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(2);
        expect(container.querySelectorAll('[data-slot="avatar-image"]')).toHaveLength(2);
        expect(container.querySelectorAll('[data-slot="avatar-fallback"] img')).toHaveLength(0);
    });

    it("shows the empty state when there are no hidden contacts", async () => {
        mockContacts([]);

        render(<HiddenContactsSettings />);

        expect(await screen.findByText("No tienes contactos ocultos.")).toBeTruthy();
    });

    it("skips contacts without a lid or phone number", async () => {
        mockContacts([
            contact({ id: 1, contact_name: "Ana" }),
            contact({ id: 2, contact_name: "Sin Jid", phone_number: null, lid: null }),
        ]);

        const { container } = render(<HiddenContactsSettings />);

        expect(await screen.findByText("Ana")).toBeTruthy();
        expect(screen.queryByText("Sin Jid")).toBeNull();
        expect(container.querySelectorAll('[data-slot="avatar"]')).toHaveLength(1);
    });

    it("navigates to the chat and drops the settings param on click", async () => {
        mockContacts([contact({ id: 1, contact_name: "Ana", lid: "abc@lid" })]);

        render(<HiddenContactsSettings />);

        fireEvent.click(await screen.findByText("Ana"));

        await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
        expect(pushMock).toHaveBeenCalledWith("/chats/abc@lid?keep=1");
    });
});
