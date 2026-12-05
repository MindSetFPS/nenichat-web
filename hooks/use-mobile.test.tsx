/**
 * @jest-environment jsdom
 *
 * `useIsMobile` was rewritten from `useState` + `useEffect` to
 * `useSyncExternalStore` to satisfy the React Compiler rules. That rewrite
 * introduced three seams worth pinning down: the snapshot boundary, the
 * subscription lifecycle, and the server snapshot used during SSR.
 *
 * jsdom implements neither `window.matchMedia` nor a resize event, so the
 * helper below installs a controllable `matchMedia` that records listeners and
 * lets a test fire them, which is exactly what the hook subscribes to.
 */
import { act } from "react";
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { useIsMobile } from "./use-mobile";

const MOBILE_BREAKPOINT = 768;

type ChangeListener = (event: MediaQueryListEvent) => void;

let listeners: ChangeListener[] = [];

function installMatchMedia(): jest.Mock {
    listeners = [];

    const matchMedia = jest.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: (_type: "change", listener: ChangeListener) => {
            listeners.push(listener);
        },
        removeEventListener: (_type: "change", listener: ChangeListener) => {
            listeners = listeners.filter((current) => current !== listener);
        },
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
    }));

    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: matchMedia,
    });

    return matchMedia;
}

function setInnerWidth(width: number): void {
    Object.defineProperty(window, "innerWidth", {
        writable: true,
        configurable: true,
        value: width,
    });
}

function fireChange(): void {
    act(() => {
        for (const listener of listeners) {
            listener({} as MediaQueryListEvent);
        }
    });
}

function Probe() {
    return <span data-testid="is-mobile">{String(useIsMobile())}</span>;
}

beforeEach(() => {
    installMatchMedia();
    setInnerWidth(MOBILE_BREAKPOINT + 100);
});

afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
});

describe("useIsMobile", () => {
    it("is mobile below the breakpoint and desktop at or above it", () => {
        setInnerWidth(MOBILE_BREAKPOINT - 1);
        const { getByTestId, unmount } = render(<Probe />);
        expect(getByTestId("is-mobile").textContent).toBe("true");
        unmount();

        setInnerWidth(MOBILE_BREAKPOINT);
        const second = render(<Probe />);
        expect(second.getByTestId("is-mobile").textContent).toBe("false");
    });

    it("subscribes to the mobile media query and unsubscribes on unmount", () => {
        const matchMedia = installMatchMedia();
        const { unmount } = render(<Probe />);

        expect(matchMedia).toHaveBeenCalledWith(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
        expect(listeners).toHaveLength(1);

        unmount();

        expect(listeners).toHaveLength(0);
    });

    it("updates when the viewport crosses the breakpoint", () => {
        setInnerWidth(MOBILE_BREAKPOINT + 500);
        const { getByTestId } = render(<Probe />);
        expect(getByTestId("is-mobile").textContent).toBe("false");

        setInnerWidth(MOBILE_BREAKPOINT - 500);
        fireChange();
        expect(getByTestId("is-mobile").textContent).toBe("true");

        setInnerWidth(MOBILE_BREAKPOINT + 500);
        fireChange();
        expect(getByTestId("is-mobile").textContent).toBe("false");
    });

    it("renders the desktop snapshot on the server regardless of window width", () => {
        // A narrow window would report mobile on the client, but the server has
        // no window at all, so the snapshot must fall back to false.
        setInnerWidth(MOBILE_BREAKPOINT - 1);

        const html = renderToString(<Probe />);

        expect(html).toContain("false");
        expect(html).not.toContain("true");
    });
});
