/**
 * @jest-environment jsdom
 *
 * Component test for `DailyOrdersChart`.
 *
 * The component has no network boundary — it maps `{ product_name, count }`
 * rows into Recharts data and renders them. Recharts' `ResponsiveContainer`
 * measures its DOM node, which jsdom leaves at 0x0, so `ResizeObserver` and
 * `getBoundingClientRect` are stubbed to a fixed size so the bars and labels
 * actually paint.
 */
import { act, cleanup, render, screen } from "@testing-library/react";

import { DailyOrdersChart } from "./orders-pie-chart";

class ResizeObserverMock {
    private callback: ResizeObserverCallback;

    constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
    }

    observe(element: Element) {
        this.callback(
            [{ target: element, contentRect: { width: 500, height: 350 } } as ResizeObserverEntry],
            this as unknown as ResizeObserver
        );
    }

    unobserve() {}
    disconnect() {}
}

beforeAll(() => {
    global.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

    Element.prototype.getBoundingClientRect = () =>
        ({
            width: 500,
            height: 350,
            top: 0,
            left: 0,
            right: 500,
            bottom: 350,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        }) as DOMRect;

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

afterEach(() => {
    cleanup();
    jest.useRealTimers();
});

/** Render and run the bar animation to completion so labels are painted. */
function renderChart(data: { product_name: string; count: number }[]) {
    jest.useFakeTimers();
    const result = render(<DailyOrdersChart data={data} />);
    act(() => {
        jest.advanceTimersByTime(3000);
    });
    return result;
}

describe("DailyOrdersChart", () => {
    it("renders the card title", () => {
        renderChart([]);

        expect(screen.getByText("Ventas del día")).toBeTruthy();
    });

    it("renders a label for each product and its order count", () => {
        const { container } = renderChart([
            { product_name: "Café", count: 5 },
            { product_name: "Té", count: 12 },
        ]);

        const labels = Array.from(container.querySelectorAll(".recharts-bar text")).map(
            (node) => node.textContent
        );
        expect(labels).toEqual(expect.arrayContaining(["Café", "5", "Té", "12"]));
    });

    it("renders one bar per data row", () => {
        const { container } = renderChart([
            { product_name: "Café", count: 5 },
            { product_name: "Té", count: 12 },
            { product_name: "Jugo", count: 3 },
        ]);

        expect(container.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(3);
    });

    it("coerces numeric strings in count to numbers", () => {
        const { container } = renderChart([{ product_name: "Café", count: "8" as unknown as number }]);

        const labels = Array.from(container.querySelectorAll(".recharts-bar text")).map(
            (node) => node.textContent
        );
        expect(labels).toEqual(expect.arrayContaining(["Café", "8"]));
    });

    it("renders the title without any bars for empty data", () => {
        const { container } = renderChart([]);

        expect(screen.getByText("Ventas del día")).toBeTruthy();
        expect(container.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(0);
    });
});
