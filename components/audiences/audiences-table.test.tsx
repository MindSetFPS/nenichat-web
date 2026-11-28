/**
 * @jest-environment jsdom
 *
 * Component test for `AudiencesTable`.
 *
 * The table is presentational: it receives audiences as props and talks to the
 * outside world through two boundaries — `useRouter().push` and the
 * `onSelectionChange` / `onDeleteClick` callbacks. Both are mocked here so the
 * assertions are about the payload the table emits, not styling.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import type { IAudience } from "@nenichat/domain/Audiences/domain/IAudience";

import { AudiencesTable } from "./audiences-table";

const push = jest.fn();

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push }),
}));

function audience(id: number, overrides: Partial<IAudience> = {}): IAudience {
    return {
        id,
        name: `Audience ${id}`,
        description: `Description ${id}`,
        created_at: new Date("2026-01-15T00:00:00.000Z"),
        ...overrides,
    };
}

beforeAll(() => {
    // Radix primitives (Checkbox, DropdownMenu) rely on these in jsdom.
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.hasPointerCapture = jest.fn(() => false);
    window.HTMLElement.prototype.setPointerCapture = jest.fn();
    window.HTMLElement.prototype.releasePointerCapture = jest.fn();
});

beforeEach(() => {
    push.mockClear();
});

afterEach(() => {
    cleanup();
});

describe("AudiencesTable rendering", () => {
    it("renders a row with name, description and formatted creation date", () => {
        const row = audience(1, {
            name: "VIP",
            description: "Clientes frecuentes",
            created_at: new Date("2026-03-04T00:00:00.000Z"),
        });

        render(<AudiencesTable audiences={[row]} onDeleteClick={jest.fn()} />);

        expect(screen.getByText("VIP")).toBeTruthy();
        expect(screen.getByText("Clientes frecuentes")).toBeTruthy();
        expect(screen.getByText(new Date(row.created_at).toLocaleDateString())).toBeTruthy();
    });

    it("renders one row per audience", () => {
        render(
            <AudiencesTable
                audiences={[audience(1), audience(2), audience(3)]}
                onDeleteClick={jest.fn()}
            />
        );

        expect(screen.getAllByRole("row")).toHaveLength(4); // header + 3
    });

    it("hides the created-at column when showCreatedAt is false", () => {
        render(
            <AudiencesTable audiences={[audience(1)]} onDeleteClick={jest.fn()} showCreatedAt={false} />
        );

        expect(screen.queryByText("Creado el")).toBeNull();
        expect(screen.queryByText(new Date("2026-01-15T00:00:00.000Z").toLocaleDateString())).toBeNull();
    });

    it("hides the actions column and menu when showActions is false", () => {
        render(
            <AudiencesTable audiences={[audience(1)]} onDeleteClick={jest.fn()} showActions={false} />
        );

        expect(screen.queryByText("Acciones")).toBeNull();
        expect(screen.queryByRole("button", { name: "Abrir menú" })).toBeNull();
    });

    it("renders selection checkboxes only when showCheckboxes is true", () => {
        const { rerender } = render(
            <AudiencesTable audiences={[audience(1)]} onDeleteClick={jest.fn()} />
        );
        expect(screen.queryByRole("checkbox")).toBeNull();

        rerender(
            <AudiencesTable audiences={[audience(1)]} onDeleteClick={jest.fn()} showCheckboxes />
        );
        expect(screen.getAllByRole("checkbox")).toHaveLength(2); // header + row
    });
});

describe("AudiencesTable navigation", () => {
    it("pushes to the audience members route when a row is clicked", () => {
        render(<AudiencesTable audiences={[audience(7)]} onDeleteClick={jest.fn()} />);

        fireEvent.click(screen.getByText("Audience 7"));

        expect(push).toHaveBeenCalledWith("/audiences/members/7");
    });

    it("does not navigate when the checkbox cell is clicked", () => {
        render(
            <AudiencesTable
                audiences={[audience(7)]}
                onDeleteClick={jest.fn()}
                showCheckboxes
                onSelectionChange={jest.fn()}
            />
        );

        fireEvent.click(screen.getByRole("checkbox", { name: "Select Audience 7" }));

        expect(push).not.toHaveBeenCalled();
    });
});

describe("AudiencesTable delete action", () => {
    it("calls onDeleteClick with the row audience and does not navigate", () => {
        const onDeleteClick = jest.fn();
        const row = audience(3);

        render(<AudiencesTable audiences={[row]} onDeleteClick={onDeleteClick} />);

        // Opening via keyboard avoids jsdom's incomplete PointerEvent support.
        fireEvent.keyDown(screen.getByRole("button", { name: "Abrir menú" }), { key: "Enter" });
        fireEvent.click(screen.getByText("Eliminar"));

        expect(onDeleteClick).toHaveBeenCalledWith(row);
        expect(push).not.toHaveBeenCalled();
    });
});

describe("AudiencesTable selection", () => {
    it("adds an audience to the selection when its checkbox is checked", () => {
        const onSelectionChange = jest.fn();
        const row = audience(1);

        render(
            <AudiencesTable
                audiences={[row]}
                onDeleteClick={jest.fn()}
                showCheckboxes
                selectedAudiences={[]}
                onSelectionChange={onSelectionChange}
            />
        );

        fireEvent.click(screen.getByRole("checkbox", { name: "Select Audience 1" }));

        expect(onSelectionChange).toHaveBeenCalledWith([row]);
    });

    it("removes an audience from the selection when its checkbox is unchecked", () => {
        const onSelectionChange = jest.fn();
        const row = audience(1);

        render(
            <AudiencesTable
                audiences={[row]}
                onDeleteClick={jest.fn()}
                showCheckboxes
                selectedAudiences={[row]}
                onSelectionChange={onSelectionChange}
            />
        );

        fireEvent.click(screen.getByRole("checkbox", { name: "Select Audience 1" }));

        expect(onSelectionChange).toHaveBeenCalledWith([]);
    });

    it("selects every audience from the header checkbox", () => {
        const onSelectionChange = jest.fn();
        const rows = [audience(1), audience(2)];

        render(
            <AudiencesTable
                audiences={rows}
                onDeleteClick={jest.fn()}
                showCheckboxes
                selectedAudiences={[]}
                onSelectionChange={onSelectionChange}
            />
        );

        fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));

        expect(onSelectionChange).toHaveBeenCalledWith(rows);
    });

    it("clears the selection from the header checkbox when all are selected", () => {
        const onSelectionChange = jest.fn();
        const rows = [audience(1), audience(2)];

        render(
            <AudiencesTable
                audiences={rows}
                onDeleteClick={jest.fn()}
                showCheckboxes
                selectedAudiences={rows}
                onSelectionChange={onSelectionChange}
            />
        );

        fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));

        expect(onSelectionChange).toHaveBeenCalledWith([]);
    });

    it("reflects selected audiences in the row checkbox state", () => {
        const rows = [audience(1), audience(2)];

        render(
            <AudiencesTable
                audiences={rows}
                onDeleteClick={jest.fn()}
                showCheckboxes
                selectedAudiences={[rows[1]]}
                onSelectionChange={jest.fn()}
            />
        );

        const body = screen.getByRole("row", { name: /Audience 2/ });
        expect(
            within(body).getByRole("checkbox", { name: "Select Audience 2" }).getAttribute("data-state")
        ).toBe("checked");

        const other = screen.getByRole("row", { name: /Audience 1/ });
        expect(
            within(other).getByRole("checkbox", { name: "Select Audience 1" }).getAttribute("data-state")
        ).toBe("unchecked");
    });
});
