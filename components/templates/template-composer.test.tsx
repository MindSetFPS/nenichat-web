/**
 * @jest-environment jsdom
 *
 * Component test for `TemplateComposer`.
 *
 * It has one outside boundary — the product store — which is mocked so the
 * `{products}` preview and the fetch-on-open rule can be asserted. Everything
 * else is the component's own state: prefill, validation, preview, insertion,
 * save and cancel.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { IProductWithUnitsSold } from "@nenichat/domain/Products/domain/IProduct";

import { TemplateComposer } from "./template-composer";

const mockProductState = {
    products: [] as IProductWithUnitsSold[],
    fetchProducts: jest.fn(),
};

jest.mock("@/stores/product-store", () => ({
    useProductStore: () => mockProductState,
}));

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

function renderComposer(
    props: Partial<React.ComponentProps<typeof TemplateComposer>> = {}
) {
    return render(
        <TemplateComposer
            open
            onOpenChange={jest.fn()}
            onSave={jest.fn()}
            {...props}
        />
    );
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
    global.requestAnimationFrame = ((cb: FrameRequestCallback) => {
        cb(0);
        return 0;
    }) as typeof requestAnimationFrame;
});

beforeEach(() => {
    mockProductState.products = [];
    mockProductState.fetchProducts = jest.fn();
});

afterEach(() => {
    cleanup();
});

describe("TemplateComposer title and prefill", () => {
    it("titles a new template", () => {
        renderComposer();

        expect(screen.getByRole("heading", { name: "Nueva plantilla" })).toBeTruthy();
    });

    it("titles an edit and prefills the fields", () => {
        renderComposer({ initialData: { name: "Promo", message: "Hola" } });

        expect(screen.getByRole("heading", { name: "Editar plantilla" })).toBeTruthy();
        expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Promo");
        expect((screen.getByLabelText("Mensaje") as HTMLTextAreaElement).value).toBe("Hola");
    });

    it("shows the placeholder preview when there is no message", () => {
        renderComposer();

        expect(screen.getByText("Escribe algo para ver la vista previa...")).toBeTruthy();
    });
});

describe("TemplateComposer product fetching", () => {
    it("fetches products when opened with an empty store", () => {
        renderComposer();

        expect(mockProductState.fetchProducts).toHaveBeenCalledTimes(1);
    });

    it("does not fetch when the store already has products", () => {
        mockProductState.products = [product()];

        renderComposer();

        expect(mockProductState.fetchProducts).not.toHaveBeenCalled();
    });

    it("does not fetch while closed", () => {
        renderComposer({ open: false });

        expect(mockProductState.fetchProducts).not.toHaveBeenCalled();
    });
});

describe("TemplateComposer preview", () => {
    it("shows the raw message when it has no variable", () => {
        mockProductState.products = [product()];

        renderComposer();

        fireEvent.change(screen.getByLabelText("Mensaje"), {
            target: { value: "Hola, gracias" },
        });

        // The dialog portals outside the render container, and the textarea's
        // value also matches getByText, so read the preview node from the document.
        expect(document.querySelector("p.whitespace-pre-wrap")?.textContent).toBe("Hola, gracias");
        expect(screen.getByText("Vista previa")).toBeTruthy();
    });

    it("renders active products in place of {products}", () => {
        mockProductState.products = [
            product({ name: "Café" }),
            product({ id: "p2", name: "Té" }),
            product({ id: "p3", name: "Inactivo", is_active: false }),
        ];

        renderComposer();

        fireEvent.change(screen.getByLabelText("Mensaje"), {
            target: { value: "{products}" },
        });

        expect(screen.getByText("Vista previa (productos activos)")).toBeTruthy();
        expect(document.querySelector("p.whitespace-pre-wrap")?.textContent).toBe("- Café\n- Té");
    });

    it("falls back to the no-active-products copy", () => {
        renderComposer();

        fireEvent.change(screen.getByLabelText("Mensaje"), {
            target: { value: "Lista: {products}" },
        });

        expect(screen.getByText("Lista: _Nenhum produto ativo no momento_")).toBeTruthy();
    });
});

describe("TemplateComposer variable insertion", () => {
    it("inserts {products} at the caret", () => {
        renderComposer();

        const textarea = screen.getByLabelText("Mensaje") as HTMLTextAreaElement;
        fireEvent.change(textarea, { target: { value: "Hola " } });
        textarea.setSelectionRange(5, 5);

        fireEvent.click(screen.getByRole("button", { name: "{products}" }));

        expect(textarea.value).toBe("Hola {products}");
    });
});

describe("TemplateComposer save", () => {
    it("disables save until both fields have non-whitespace content", () => {
        renderComposer();
        const save = screen.getByRole("button", { name: "Guardar plantilla" }) as HTMLButtonElement;

        expect(save.disabled).toBe(true);

        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "   " } });
        fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Hola" } });
        expect(save.disabled).toBe(true);

        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Promo" } });
        expect(save.disabled).toBe(false);
    });

    it("calls onSave with trimmed values", () => {
        const onSave = jest.fn();

        renderComposer({ onSave });

        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "  Promo  " } });
        fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "  Hola  " } });
        fireEvent.click(screen.getByRole("button", { name: "Guardar plantilla" }));

        expect(onSave).toHaveBeenCalledWith("Promo", "Hola");
    });

    it("does nothing when a field is blank", () => {
        const onSave = jest.fn();

        renderComposer({ onSave });

        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Promo" } });
        fireEvent.click(screen.getByRole("button", { name: "Guardar plantilla" }));

        expect(onSave).not.toHaveBeenCalled();
    });
});

describe("TemplateComposer cancel", () => {
    it("asks the parent to close", () => {
        const onOpenChange = jest.fn();

        renderComposer({ onOpenChange });

        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });
});
