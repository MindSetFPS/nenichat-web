/**
 * @jest-environment jsdom
 *
 * Component test for `TemplateList`.
 *
 * Boundaries mocked here:
 *   - `./template-composer` — captures its props and lets us invoke `onSave`
 *   - `fetch`              — POST/PUT/DELETE `/api/templates`
 *   - product store        — supplies products for `{products}` rendering
 *   - `PageHeader`         — keep the DOM small; we assert the title text
 *
 * `renderTemplate` is the real domain helper, so the `{products}` substitution
 * and newline-to-" · " formatting are exercised, not stubbed.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { IProductWithUnitsSold } from "@nenichat/domain/Products/domain/IProduct";
import type { ITemplate } from "@nenichat/domain/Templates/domain/ITemplate";

import { TemplateList } from "./template-list";

interface MockComposerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (name: string, message: string) => Promise<void>;
    initialData?: { name: string; message: string } | null;
}

const mockComposerProps: { current: MockComposerProps | null } = { current: null };

jest.mock("@/components/templates/template-composer", () => ({
    TemplateComposer: (props: MockComposerProps) => {
        mockComposerProps.current = props;
        return (
            <div
                data-testid="composer"
                data-open={String(props.open)}
                data-initial={props.initialData?.name ?? ""}
            />
        );
    },
}));

jest.mock("@/components/ui/page-header", () => ({
    PageHeader: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
        <div data-testid="page-header">
            {title}
            {children}
        </div>
    ),
}));

const mockProductState = {
    products: [] as IProductWithUnitsSold[],
    fetchProducts: jest.fn(),
};

jest.mock("@/stores/product-store", () => ({
    useProductStore: () => mockProductState,
}));

const fetchMock = jest.fn();

function template(id: string, overrides: Partial<ITemplate> = {}): ITemplate {
    return {
        id,
        business_id: 1,
        name: `Template ${id}`,
        message: `Message ${id}`,
        created_at: "2026-02-03T00:00:00.000Z",
        updated_at: "2026-02-03T00:00:00.000Z",
        ...overrides,
    };
}

function product(overrides: Partial<IProductWithUnitsSold> = {}): IProductWithUnitsSold {
    return {
        id: "p1",
        name: "Café",
        description: null,
        price: 10,
        stock: 5,
        images: [],
        whatsapp_product_id: null,
        is_active: true,
        units_sold: 0,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function jsonResponse(ok: boolean, body: unknown = {}): Response {
    return { ok, json: async () => body } as Response;
}

async function saveTemplate(name: string, message: string) {
    await act(async () => {
        await mockComposerProps.current!.onSave(name, message);
    });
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
    fetchMock.mockResolvedValue(jsonResponse(true));
    global.fetch = fetchMock as unknown as typeof fetch;

    mockProductState.products = [];
    mockProductState.fetchProducts = jest.fn();
    mockComposerProps.current = null;
});

afterEach(() => {
    cleanup();
});

describe("TemplateList rendering", () => {
    it("renders the header and one row per template", () => {
        render(<TemplateList initialTemplates={[template("1"), template("2")]} />);

        expect(screen.getByText("Plantillas")).toBeTruthy();
        expect(screen.getByText("Template 1")).toBeTruthy();
        expect(screen.getByText("Template 2")).toBeTruthy();
    });

    it("renders the message through renderTemplate and flattens newlines", () => {
        mockProductState.products = [product({ name: "Café" })];

        render(
            <TemplateList
                initialTemplates={[
                    template("1", { message: "Hola\n{products}" }),
                ]}
            />
        );

        expect(screen.getByText("Hola · - Café")).toBeTruthy();
    });

    it("falls back to the no-active-products copy", () => {
        render(
            <TemplateList initialTemplates={[template("1", { message: "{products}" })]} />
        );

        expect(screen.getByText("_Nenhum produto ativo no momento_")).toBeTruthy();
    });

    it("formats created_at as a locale date", () => {
        const row = template("1", { created_at: "2026-02-03T00:00:00.000Z" });

        render(<TemplateList initialTemplates={[row]} />);

        expect(screen.getByText(new Date(row.created_at).toLocaleDateString())).toBeTruthy();
    });

    it("renders the empty state when there are no templates", () => {
        render(<TemplateList initialTemplates={[]} />);

        expect(screen.getByText("Sin plantillas")).toBeTruthy();
        expect(screen.getByText(/Crea una plantilla con variables/)).toBeTruthy();
        expect(screen.getByRole("button", { name: /Nueva plantilla/ })).toBeTruthy();
    });
});

describe("TemplateList product loading", () => {
    it("fetches products when the store is empty", async () => {
        render(<TemplateList initialTemplates={[]} />);

        await waitFor(() => expect(mockProductState.fetchProducts).toHaveBeenCalledTimes(1));
    });

    it("does not fetch products when the store already has them", async () => {
        mockProductState.products = [product()];

        render(<TemplateList initialTemplates={[]} />);

        await waitFor(() => expect(mockComposerProps.current).not.toBeNull());
        expect(mockProductState.fetchProducts).not.toHaveBeenCalled();
    });
});

describe("TemplateList create", () => {
    it("opens a blank composer when Nueva plantilla is clicked", () => {
        render(<TemplateList initialTemplates={[template("1")]} />);

        fireEvent.click(screen.getByRole("button", { name: /Nueva plantilla/ }));

        expect(screen.getByTestId("composer").getAttribute("data-open")).toBe("true");
        expect(screen.getByTestId("composer").getAttribute("data-initial")).toBe("");
    });

    it("POSTs the new template and prepends it to the list", async () => {
        const saved = template("new", { name: "Bienvenida", message: "Hola" });
        fetchMock.mockResolvedValue(jsonResponse(true, saved));

        render(<TemplateList initialTemplates={[template("1")]} />);

        await saveTemplate("Bienvenida", "Hola");

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("/api/templates");
        expect(init.method).toBe("POST");
        expect(JSON.parse(init.body)).toEqual({ name: "Bienvenida", message: "Hola" });

        expect(screen.getByText("Bienvenida")).toBeTruthy();
        expect(screen.getByTestId("composer").getAttribute("data-open")).toBe("false");
    });

    it("keeps the composer open and logs when saving fails", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse(false));

        render(<TemplateList initialTemplates={[template("1")]} />);

        fireEvent.click(screen.getByRole("button", { name: /Nueva plantilla/ }));
        await saveTemplate("Bienvenida", "Hola");

        expect(consoleError).toHaveBeenCalledWith("Error saving template:", expect.any(Error));
        expect(screen.queryByText("Bienvenida")).toBeNull();
        expect(screen.getByTestId("composer").getAttribute("data-open")).toBe("true");

        consoleError.mockRestore();
    });
});

describe("TemplateList edit", () => {
    it("opens the composer prefilled with the chosen template", () => {
        render(<TemplateList initialTemplates={[template("1", { name: "Original" })]} />);

        fireEvent.click(screen.getByTitle("Editar"));

        expect(screen.getByTestId("composer").getAttribute("data-open")).toBe("true");
        expect(screen.getByTestId("composer").getAttribute("data-initial")).toBe("Original");
    });

    it("PUTs the edited template and replaces the row", async () => {
        const updated = template("1", { name: "Editada", message: "Nuevo" });
        fetchMock.mockResolvedValue(jsonResponse(true, updated));

        render(<TemplateList initialTemplates={[template("1", { name: "Original" })]} />);

        fireEvent.click(screen.getByTitle("Editar"));
        await saveTemplate("Editada", "Nuevo");

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("/api/templates/1");
        expect(init.method).toBe("PUT");
        expect(JSON.parse(init.body)).toEqual({ name: "Editada", message: "Nuevo" });

        expect(screen.queryByText("Original")).toBeNull();
        expect(screen.getByText("Editada")).toBeTruthy();
    });
});

describe("TemplateList delete", () => {
    it("DELETEs the template and removes the row", async () => {
        render(<TemplateList initialTemplates={[template("1", { name: "Borrar" })]} />);

        fireEvent.click(screen.getByTitle("Eliminar"));

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith("/api/templates/1", { method: "DELETE" })
        );
        await waitFor(() => expect(screen.queryByText("Borrar")).toBeNull());
        expect(screen.getByText("Sin plantillas")).toBeTruthy();
    });

    it("keeps the row and logs when deleting fails", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse(false));

        render(<TemplateList initialTemplates={[template("1", { name: "Queda" })]} />);

        fireEvent.click(screen.getByTitle("Eliminar"));

        await waitFor(() =>
            expect(consoleError).toHaveBeenCalledWith("Error deleting template:", expect.any(Error))
        );
        expect(screen.getByText("Queda")).toBeTruthy();

        consoleError.mockRestore();
    });
});

describe("TemplateList preview", () => {
    it("opens a dialog with the name, raw message and rendered preview", () => {
        mockProductState.products = [product({ name: "Café" }), product({ id: "p2", name: "Té" })];

        render(
            <TemplateList
                initialTemplates={[template("1", { name: "Promo", message: "Mira:\n{products}" })]}
            />
        );

        fireEvent.click(screen.getByTitle("Vista previa"));

        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Promo")).toBeTruthy();
        expect(within(dialog).getByText("Plantilla:")).toBeTruthy();
        expect(within(dialog).getByText("Vista previa (productos activos):")).toBeTruthy();

        // getByText normalizes whitespace, so read the raw <p> contents instead.
        const rendered = Array.from(dialog.querySelectorAll("p.whitespace-pre-wrap")).map(
            (node) => node.textContent
        );
        expect(rendered).toEqual(["Mira:\n{products}", "Mira:\n- Café\n- Té"]);
    });

    it("omits the rendered preview when the message has no {products}", () => {
        render(
            <TemplateList initialTemplates={[template("1", { name: "Simple", message: "Gracias" })]} />
        );

        fireEvent.click(screen.getByTitle("Vista previa"));

        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Gracias")).toBeTruthy();
        expect(within(dialog).queryByText("Vista previa (productos activos):")).toBeNull();
    });
});
