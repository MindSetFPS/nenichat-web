/**
 * @jest-environment jsdom
 *
 * Component test for `SettingsDialog`.
 *
 * The dialog is driven by two URL params — `settings` and `section` — that the
 * sidebar's user menu sets (`window.location.search = '?settings=true&section=account'`).
 * `next/navigation` is mocked so each case can pin the query string, and the five
 * section panels are reduced to stubs: the contract under test is which section
 * the shell actually mounts, not what those panels render.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { SidebarProvider } from "@/components/ui/sidebar";

import { SettingsDialog } from "./settings-dialog";

// Next.js returns a stable instance per navigation; the component's effect
// depends on its identity, so the mock keeps one per test.
let mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
    useSearchParams: () => mockSearchParams,
}));

jest.mock("./settings/account-settings", () => ({
    AccountSettings: () => <div>account-section</div>,
}));

jest.mock("./settings/business-settings", () => ({
    BusinessSettings: () => <div>business-section</div>,
}));

jest.mock("./settings/hidden-contacts-settings", () => ({
    HiddenContactsSettings: () => <div>privacy-section</div>,
}));

jest.mock("./settings/subscription-settings", () => ({
    SubscriptionSettings: () => <div>billing-section</div>,
}));

jest.mock("./settings/whatsapp-status", () => ({
    __esModule: true,
    default: () => <div>connections-section</div>,
}));

jest.mock("./mode-toggle", () => ({
    ModeToggle: () => <div>mode-toggle</div>,
}));

// `useIsMobile` reaches for matchMedia, which jsdom does not implement.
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
    mockSearchParams = new URLSearchParams();
});

afterEach(() => {
    cleanup();
});

function renderDialog() {
    return render(
        <SidebarProvider>
            <SettingsDialog />
        </SidebarProvider>
    );
}

describe("SettingsDialog", () => {
    it("stays closed when the URL carries no settings param", async () => {
        renderDialog();

        expect(await screen.findByText("Ajustes")).toBeTruthy();
        expect(screen.queryByText("Cuenta")).toBeNull();
        expect(screen.queryByText("account-section")).toBeNull();
    });

    it("opens on the first section when settings=true has no section param", async () => {
        mockSearchParams = new URLSearchParams("settings=true");

        renderDialog();

        expect(await screen.findByText("account-section")).toBeTruthy();
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("opens the section named by the section param", async () => {
        mockSearchParams = new URLSearchParams("settings=true&section=billing");

        renderDialog();

        expect(await screen.findByText("billing-section")).toBeTruthy();
        expect(screen.queryByText("account-section")).toBeNull();
    });

    it("falls back to the first section when section param is unknown", async () => {
        mockSearchParams = new URLSearchParams("settings=true&section=nope");

        renderDialog();

        expect(await screen.findByText("account-section")).toBeTruthy();
    });

    it("swaps the mounted panel when another section is picked", async () => {
        mockSearchParams = new URLSearchParams("settings=true&section=connections");

        renderDialog();

        expect(await screen.findByText("connections-section")).toBeTruthy();

        fireEvent.click(screen.getByText("Negocio"));

        expect(screen.getByText("business-section")).toBeTruthy();
        expect(screen.queryByText("connections-section")).toBeNull();
    });

    it("renders the theme toggle instead of a panel for the appearance section", async () => {
        mockSearchParams = new URLSearchParams("settings=true&section=appearance");

        renderDialog();

        expect(await screen.findByText("mode-toggle")).toBeTruthy();
    });
});
