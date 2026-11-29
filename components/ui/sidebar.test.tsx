/**
 * @jest-environment jsdom
 *
 * `SidebarMenuSkeleton` used to derive its width from `Math.random()` inside a
 * `useMemo(..., [])`. That memo does not survive the server/client boundary:
 * the server picks one width and the client picks another during hydration.
 * The width now comes from `React.useId()`, so the tests below assert the
 * properties that matter — the range, render stability, and hydration parity.
 */
import { act } from "react";
import { cleanup, render } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

import { SidebarMenuSkeleton } from "./sidebar";

function widthsFrom(html: string): number[] {
    return Array.from(html.matchAll(/--skeleton-width:\s*(\d+)%/g), (m) =>
        Number.parseInt(m[1], 10)
    );
}

function skeletonRows(count: number): React.ReactElement {
    return (
        <>
            {Array.from({ length: count }, (_, i) => (
                <SidebarMenuSkeleton key={i} />
            ))}
        </>
    );
}

afterEach(() => {
    cleanup();
});

describe("SidebarMenuSkeleton width", () => {
    it("stays within the 50-89% range", () => {
        const { container } = render(skeletonRows(40));
        const widths = widthsFrom(container.innerHTML);

        expect(widths).toHaveLength(40);
        for (const width of widths) {
            expect(width).toBeGreaterThanOrEqual(50);
            expect(width).toBeLessThanOrEqual(89);
        }
    });

    it("does not change across re-renders", () => {
        const { container, rerender } = render(<SidebarMenuSkeleton />);
        const first = widthsFrom(container.innerHTML);

        rerender(<SidebarMenuSkeleton />);

        expect(widthsFrom(container.innerHTML)).toEqual(first);
    });

    it("does not render every row at the same width", () => {
        const { container } = render(skeletonRows(10));

        expect(new Set(widthsFrom(container.innerHTML)).size).toBeGreaterThan(5);
    });

    it("hydrates without changing the server-rendered width", async () => {
        const serverHtml = renderToString(skeletonRows(5));
        const serverWidths = widthsFrom(serverHtml);
        expect(serverWidths).toHaveLength(5);

        const container = document.createElement("div");
        container.innerHTML = serverHtml;
        document.body.appendChild(container);

        const errorSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => {});

        await act(async () => {
            hydrateRoot(container, skeletonRows(5));
        });

        const hydrationErrors = errorSpy.mock.calls.filter(
            (call) =>
                typeof call[0] === "string" &&
                /hydrated but some attributes/i.test(call[0])
        );
        errorSpy.mockRestore();

        expect(hydrationErrors).toEqual([]);
        expect(widthsFrom(container.innerHTML)).toEqual(serverWidths);
    });
});
