/**
 * @jest-environment jsdom
 *
 * Locks in what `RecentChats` actually hands to `ChatItem`.
 *
 * The component annotates the mapped rows as
 * `IContact & { chat; chat_jid; last_message_time }`, but the row is built from
 * `{ ...contact! }` after a filter that lets `undefined` contacts through
 * (`!undefined?.is_hidden === true`). Spreading `undefined` is a no-op, so the
 * row can carry none of IContact's fields while still type-checking as IContact.
 *
 * `ChatItem` is mocked so the assertions are about the data boundary, not styling.
 */
import { act } from "react";
import { render, cleanup } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import type { IChat } from "@nenichat/domain/Chats/domain/IChat";
import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";
import { getContactName } from "@nenichat/domain/Contacts/app/get-contact-name";

import { useContactStore } from "@/stores/contact-store";
import { RecentChats } from "./recent-chats";

const mockReceived: { contact: Record<string, unknown> }[] = [];

jest.mock("next/navigation", () => ({
    usePathname: () => "/chats",
    useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/hooks/use-mobile", () => ({
    useIsMobile: () => false,
}));

jest.mock("@/components/ui/page-header", () => ({
    PageHeader: () => <div data-testid="page-header" />,
}));

jest.mock("./chat-item", () => ({
    ChatItem: (props: { contact: Record<string, unknown> }) => {
        mockReceived.push({ contact: props.contact });
        const row = props.contact as {
            contact_name?: string;
            chat?: { name?: string };
        };
        return (
            <div data-testid="chat-item">
                {row.contact_name ?? row.chat?.name ?? "unnamed"}
            </div>
        );
    },
}));

function chat(jid: string, overrides: Partial<IChat> = {}): IChat {
    return {
        jid,
        name: "",
        last_message_time: null,
        ephemeral_expiration: 0,
        is_group: false,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function contact(overrides: Partial<IContact> = {}): IContact {
    return {
        id: 1,
        business_id: 1,
        phone_number_id: 1,
        phone_number: "5511999999999",
        lid: null,
        username: null,
        pushname: null,
        contact_name: "Ana",
        is_user: false,
        is_hidden: false,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function renderWithChats(chats: IChat[]): void {
    render(<RecentChats chatsSortedByLastMessage={JSON.stringify(chats)} />);
}

beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: (query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            addListener: jest.fn(),
            removeListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }),
    });
});

beforeEach(() => {
    mockReceived.length = 0;
    useContactStore.setState({
        contactsByPhone: new Map(),
        contactsByLid: new Map(),
        isLoading: false,
        error: null,
    });
});

afterEach(() => {
    cleanup();
});

describe("RecentChats row payload", () => {
    it("keeps a chat whose contact is missing, and the row carries no IContact fields", () => {
        renderWithChats([chat("5511999999999@s.whatsapp.net")]);

        expect(mockReceived).toHaveLength(1);

        const keys = Object.keys(mockReceived[0].contact).sort();
        expect(keys).toEqual(["chat", "chat_jid", "last_message_time"]);
        expect(mockReceived[0].contact).not.toHaveProperty("id");
        expect(mockReceived[0].contact).not.toHaveProperty("contact_name");
        expect(mockReceived[0].contact).not.toHaveProperty("is_hidden");
    });

    it("hands over a fully-populated row when the contact is in the store", () => {
        useContactStore.getState().setContact(contact());
        renderWithChats([chat("5511999999999@s.whatsapp.net")]);

        expect(mockReceived).toHaveLength(1);
        expect(mockReceived[0].contact).toMatchObject({
            id: 1,
            contact_name: "Ana",
            is_hidden: false,
        });
    });

    it("drops a hidden contact's chat only when that contact has been loaded", () => {
        useContactStore.getState().setContact(contact({ is_hidden: true }));
        renderWithChats([chat("5511999999999@s.whatsapp.net")]);

        expect(mockReceived).toHaveLength(0);
    });

    it("renders an unnamed row for a 1:1 chat whose contact is not loaded", () => {
        renderWithChats([chat("5511999999999@s.whatsapp.net")]);

        const row = mockReceived[0].contact as unknown as IContact & { chat: IChat };
        expect(getContactName(row, row.chat)).toBe("");
    });

    it("exposes last_message_time as a string, not the Date its type claims", () => {
        useContactStore.getState().setContact(contact());
        renderWithChats([
            chat("5511999999999@s.whatsapp.net", {
                last_message_time: new Date("2026-01-02T03:04:05.000Z"),
            }),
        ]);

        expect(mockReceived).toHaveLength(1);
        expect(typeof mockReceived[0].contact.last_message_time).toBe("string");
    });
});

/**
 * The contact store is persisted to localStorage and rehydrates synchronously on
 * the client, so it is populated for the first client render but empty on the
 * server. That divergence used to make the server HTML and the hydration render
 * disagree — the server rendered fallback names and every chat, while the client
 * rendered resolved names and hid contacts. `useIsHydrated` gates the store so
 * the initial render matches the server and the store is applied afterwards.
 */
function chatItemTexts(html: string): string[] {
    return Array.from(
        html.matchAll(/data-testid="chat-item">([^<]*)</g),
        (m) => m[1]
    );
}

function storedChats(): IChat[] {
    return [
        chat("1111111111111@s.whatsapp.net", { name: "Hidden group" }),
        chat("2222222222222@s.whatsapp.net", { name: "Renamed chat" }),
    ];
}

function populatedStore() {
    useContactStore.getState().setContact(
        contact({
            id: 10,
            phone_number: "1111111111111",
            contact_name: "Hidden Person",
            is_hidden: true,
        })
    );
    useContactStore.getState().setContact(
        contact({
            id: 20,
            phone_number: "2222222222222",
            contact_name: "Ana",
        })
    );
}

describe("RecentChats hydration", () => {
    it("ignores the persisted contact store for the server snapshot", () => {
        populatedStore();

        const html = renderToString(
            <RecentChats chatsSortedByLastMessage={JSON.stringify(storedChats())} />
        );

        // Store is ignored: both chats render from the chat data, not the store.
        expect(chatItemTexts(html)).toEqual(["Hidden group", "Renamed chat"]);
    });

    it("hydrates without a mismatch, then applies the store", async () => {
        const chatsJson = JSON.stringify(storedChats());

        // Server render sees an empty store (no localStorage on the server).
        const serverHtml = renderToString(
            <RecentChats chatsSortedByLastMessage={chatsJson} />
        );
        expect(chatItemTexts(serverHtml)).toEqual(["Hidden group", "Renamed chat"]);

        // The client rehydrates the persisted store before hydration runs.
        populatedStore();

        const container = document.createElement("div");
        container.innerHTML = serverHtml;
        document.body.appendChild(container);

        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

        await act(async () => {
            hydrateRoot(
                container,
                <RecentChats chatsSortedByLastMessage={chatsJson} />
            );
        });

        const hydrationErrors = errorSpy.mock.calls.filter(
            (call) => typeof call[0] === "string" && /hydrat/i.test(call[0])
        );
        errorSpy.mockRestore();

        // The post-hydration render now uses the store: the hidden contact's chat
        // is dropped and the remaining chat resolves to the stored name.
        expect(hydrationErrors).toEqual([]);
        expect(chatItemTexts(container.innerHTML)).toEqual(["Ana"]);

        container.remove();
    });
});
