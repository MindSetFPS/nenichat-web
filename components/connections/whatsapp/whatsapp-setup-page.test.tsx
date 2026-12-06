/**
 * @jest-environment jsdom
 *
 * Component test for `WhatsAppSetupPage`.
 *
 * Boundaries mocked here:
 *   - `@/lib/supabase/client` — the realtime channel (subscribe + removeChannel)
 *   - `fetch`                 — POST `/api/infra/containers` and `/api/infra/regenerate-qr`
 *   - `sonner`                — `toast.error` assertions
 *   - `motion/react`          — passthrough, so step transitions do not depend on rAF timing
 *   - `./check-wapp-auth-button` — unrelated network call; only its `businessId` matters
 *
 * QR expiration is driven by `qrCodeUpdatedAt` relative to `Date.now()`, so the
 * tests pass explicit fresh / stale timestamps instead of advancing timers.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { toast } from "sonner";

import WhatsAppSetupPage from "./whatsapp-setup-page";

jest.mock("motion/react", () => {
    const React = jest.requireActual("react");
    const ANIMATION_PROPS = new Set([
        "initial",
        "animate",
        "exit",
        "transition",
        "variants",
        "whileHover",
        "whileTap",
        "whileFocus",
        "whileInView",
        "layout",
        "layoutId",
    ]);

    const motion = new Proxy(
        {},
        {
            get:
                (_target: unknown, tag: string) =>
                ({ children, ...props }: Record<string, unknown>) =>
                    React.createElement(
                        tag,
                        Object.fromEntries(
                            Object.entries(props).filter(([key]) => !ANIMATION_PROPS.has(key))
                        ),
                        children
                    ),
        }
    );

    return {
        motion,
        AnimatePresence: ({ children }: { children?: unknown }) =>
            React.createElement(React.Fragment, null, children),
    };
});

jest.mock("sonner", () => ({
    toast: { error: jest.fn(), success: jest.fn() },
}));

jest.mock("./check-wapp-auth-button", () => ({
    __esModule: true,
    default: ({ businessId }: { businessId: string }) => (
        <div data-testid="check-wapp-auth" data-business-id={businessId} />
    ),
}));

const mockChannel = {
    on: jest.fn(),
    subscribe: jest.fn(),
};

const mockSupabase = {
    channel: jest.fn(),
    removeChannel: jest.fn(),
};

jest.mock("@/lib/supabase/client", () => ({
    createBrowserSupabaseClient: () => mockSupabase,
}));

const fetchMock = jest.fn();
const toastError = toast.error as unknown as jest.Mock;

function jsonResponse(ok: boolean, body: unknown = {}): Response {
    return { ok, json: async () => body } as Response;
}

function freshTimestamp(): string {
    return new Date().toISOString();
}

function staleTimestamp(): string {
    return new Date(Date.now() - 60_000).toISOString();
}

beforeAll(() => {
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
    jest.clearAllMocks();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(jsonResponse(true));
    global.fetch = fetchMock as unknown as typeof fetch;

    mockChannel.on.mockReturnValue(mockChannel);
    mockChannel.subscribe.mockReturnValue(mockChannel);
    mockSupabase.channel.mockReturnValue(mockChannel);
});

afterEach(() => {
    cleanup();
});

describe("WhatsAppSetupPage step 1", () => {
    it("renders the hero and the link-account button", () => {
        render(<WhatsAppSetupPage businessId="7" />);

        expect(screen.getByText("WhatsApp")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Vincular una cuenta" })).toBeTruthy();
        expect(screen.queryByText("Escanea el código QR")).toBeNull();
    });

    it("does not open a realtime channel before the QR step", () => {
        render(<WhatsAppSetupPage businessId="7" />);

        expect(mockSupabase.channel).not.toHaveBeenCalled();
    });
});

describe("WhatsAppSetupPage create connection", () => {
    it("POSTs the business id and moves to the QR step", async () => {
        render(<WhatsAppSetupPage businessId="7" />);

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Vincular una cuenta" }));
        });

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("/api/infra/containers");
        expect(init.method).toBe("POST");
        expect(init.headers).toEqual({ "Content-Type": "application/json" });
        expect(JSON.parse(init.body)).toEqual({ business_id: "7" });

        expect(screen.getByText("Escanea el código QR")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Vincular una cuenta" })).toBeNull();
        expect(mockSupabase.channel).toHaveBeenCalledWith("schema-db-changes");
    });

    it("shows the provisioning state while the request is pending", async () => {
        let resolveFetch: ((value: Response) => void) | undefined;
        fetchMock.mockImplementationOnce(
            () =>
                new Promise<Response>((resolve) => {
                    resolveFetch = resolve;
                })
        );

        render(<WhatsAppSetupPage businessId="7" />);
        fireEvent.click(screen.getByRole("button", { name: "Vincular una cuenta" }));

        const pendingButton = screen.getByRole("button", { name: /Provisionando instancia/ });
        expect((pendingButton as HTMLButtonElement).disabled).toBe(true);

        await act(async () => {
            resolveFetch!(jsonResponse(true));
        });

        expect(screen.getByText("Escanea el código QR")).toBeTruthy();
    });

    it("reports a failed request and stays on step 1", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse(false, { error: "boom" }));

        render(<WhatsAppSetupPage businessId="7" />);

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Vincular una cuenta" }));
        });

        expect(toastError).toHaveBeenCalledWith("No se pudo crear la conexión", {
            description: "Por favor, inténtalo de nuevo más tarde.",
            icon: expect.anything(),
        });
        expect(consoleError).toHaveBeenCalledWith("Error creating WAPP connection:", expect.any(Error));
        expect(
            screen.getByRole("button", { name: "Vincular una cuenta" })
        ).toBeTruthy();

        consoleError.mockRestore();
    });
});

describe("WhatsAppSetupPage QR display", () => {
    it("shows the QR image when the timestamp is fresh", () => {
        render(
            <WhatsAppSetupPage
                businessId="7"
                initialStep={2}
                initialQrCode="https://cdn.example/qr.png"
                initialQrCodeUpdatedAt={freshTimestamp()}
            />
        );

        expect(screen.getByAltText("WhatsApp QR Code").getAttribute("src")).toBe(
            "https://cdn.example/qr.png"
        );
        expect(screen.queryByRole("button", { name: /Obtener otro código QR/ })).toBeNull();
    });

    it("hides the QR and offers a new code when the timestamp is older than 30s", () => {
        render(
            <WhatsAppSetupPage
                businessId="7"
                initialStep={2}
                initialQrCode="https://cdn.example/qr.png"
                initialQrCodeUpdatedAt={staleTimestamp()}
            />
        );

        expect(screen.queryByAltText("WhatsApp QR Code")).toBeNull();
        expect(screen.getByRole("button", { name: /Obtener otro código QR/ })).toBeTruthy();
        expect(screen.getByTestId("check-wapp-auth").getAttribute("data-business-id")).toBe("7");
    });

    it("POSTs the business id when regenerating the QR", async () => {
        render(
            <WhatsAppSetupPage
                businessId="7"
                initialStep={2}
                initialQrCode="https://cdn.example/qr.png"
                initialQrCodeUpdatedAt={staleTimestamp()}
            />
        );

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /Obtener otro código QR/ }));
        });

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("/api/infra/regenerate-qr");
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body)).toEqual({ business_id: "7" });
    });

    it("reports a failed regeneration", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse(false, { error: "nope" }));

        render(
            <WhatsAppSetupPage
                businessId="7"
                initialStep={2}
                initialQrCode="https://cdn.example/qr.png"
                initialQrCodeUpdatedAt={staleTimestamp()}
            />
        );

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /Obtener otro código QR/ }));
        });

        expect(toastError).toHaveBeenCalledWith("No se pudo regenerar el QR", {
            description: "Por favor, inténtalo de nuevo más tarde.",
            icon: expect.anything(),
        });
        expect(consoleError).toHaveBeenCalledWith("Error regenerating QR:", expect.any(Error));

        consoleError.mockRestore();
    });
});

describe("WhatsAppSetupPage realtime QR updates", () => {
    function subscriptionHandlers(): Array<(payload: unknown) => void> {
        return mockChannel.on.mock.calls.map(
            (call) => call[2] as (payload: unknown) => void
        );
    }

    it("subscribes to INSERT and UPDATE filtered by business id", () => {
        render(<WhatsAppSetupPage businessId="7" initialStep={2} />);

        expect(mockChannel.on).toHaveBeenCalledTimes(2);

        const [insertEvent, insertConfig] = mockChannel.on.mock.calls[0];
        const [updateEvent, updateConfig] = mockChannel.on.mock.calls[1];

        expect(insertEvent).toBe("postgres_changes");
        expect(updateEvent).toBe("postgres_changes");
        expect(insertConfig).toEqual({
            event: "INSERT",
            schema: "public",
            table: "whatsapp-containers",
            filter: "business_id=eq.7",
        });
        expect(updateConfig).toEqual({
            event: "UPDATE",
            schema: "public",
            table: "whatsapp-containers",
            filter: "business_id=eq.7",
        });
        expect(mockChannel.subscribe).toHaveBeenCalledTimes(1);
    });

    it("renders a QR code pushed through the realtime payload", () => {
        render(<WhatsAppSetupPage businessId="7" initialStep={2} />);

        act(() => {
            subscriptionHandlers()[0]({
                new: {
                    qr_code_url: "https://cdn.example/live.png",
                    qr_code_updated_at: freshTimestamp(),
                },
            });
        });

        expect(screen.getByAltText("WhatsApp QR Code").getAttribute("src")).toBe(
            "https://cdn.example/live.png"
        );
    });

    it("ignores a payload with no new columns", () => {
        render(
            <WhatsAppSetupPage
                businessId="7"
                initialStep={2}
                initialQrCode="https://cdn.example/qr.png"
                initialQrCodeUpdatedAt={freshTimestamp()}
            />
        );

        act(() => {
            subscriptionHandlers()[1]({ new: {} });
        });

        expect(screen.getByAltText("WhatsApp QR Code").getAttribute("src")).toBe(
            "https://cdn.example/qr.png"
        );
    });

    it("removes the channel on unmount", () => {
        const { unmount } = render(<WhatsAppSetupPage businessId="7" initialStep={2} />);

        unmount();

        expect(mockSupabase.removeChannel).toHaveBeenCalledWith(mockChannel);
    });
});
