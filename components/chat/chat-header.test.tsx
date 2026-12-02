/**
 * @jest-environment jsdom
 *
 * Regression test for the chat header.
 *
 * Two defects are locked in here:
 * 1. Chat contacts that were never resolved against the database (e.g. the
 *    placeholder rows built from chat data on `/orders/new`) carry `id: null`.
 *    The header used to build `/contacts/${contact?.id || "#"}`, which
 *    rendered an `href` of `/contacts/#`.
 * 2. A chat can address a phone/LID that has no contact row at all (the bridge
 *    has not seen a message from them yet). The header must fall back to the
 *    chat's WhatsApp name instead of rendering the literal "unknown".
 */
import { cleanup, render, screen } from "@testing-library/react";

import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";

import ChatHeader from "./chat-header";

jest.mock("@/components/contact-avatar", () => ({
    __esModule: true,
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ seed }: { seed: string }) => <img alt={seed} />,
}));

function contact(overrides: Partial<IContact> = {}): IContact {
    return {
        id: 42,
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

afterEach(() => {
    cleanup();
});

describe("ChatHeader", () => {
    it("links to the contact detail page when the contact has an id", () => {
        render(<ChatHeader contact={contact({ id: 42 })} />);

        const link = screen.getByRole("link", { name: "Ana" });
        expect(link.getAttribute("href")).toBe("/contacts/42");
    });

    it("renders the name without a link when the contact has no id", () => {
        render(<ChatHeader contact={contact({ id: null })} />);

        expect(screen.getByText("Ana")).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
        expect(document.querySelector('a[href="/contacts/#"]')).toBeNull();
    });

    it("falls back to the chat name when there is no contact at all", () => {
        render(<ChatHeader contact={undefined} fallbackName="patitadebolitas" />);

        expect(screen.getByText("patitadebolitas")).toBeTruthy();
        expect(screen.queryByText("unknown")).toBeNull();
        expect(screen.queryByText("Unknown")).toBeNull();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("shows Unknown only when neither a contact nor a fallback name exists", () => {
        render(<ChatHeader contact={undefined} />);

        expect(screen.getByText("Unknown")).toBeTruthy();
    });
});
