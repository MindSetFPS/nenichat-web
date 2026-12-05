/**
 * @jest-environment jsdom
 *
 * Component test for `ProductForm`.
 *
 * The form owns three external boundaries: `SupabaseProductRepository`
 * (create / update / delete), `getBusinessFromUser` (the tenant when no
 * `businessId` prop is given), and the product store / router / toast it
 * reports through. All of them are mocked here, so the assertions cover the
 * payload handed to the repository and the side effects after success or
 * failure — not styling.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { IProduct } from "@nenichat/domain/Products/domain/IProduct";
import { toast } from "sonner";

import { ProductForm } from "./product-form";

const pushMock = jest.fn();
const backMock = jest.fn();
const refreshMock = jest.fn();

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push: pushMock, back: backMock, refresh: refreshMock }),
}));

jest.mock("next/image", () => ({
    __esModule: true,
    // eslint-disable-next-line @next/next/no-img-element
    default: (props: { alt?: string }) => <img alt={props.alt} />,
}));

jest.mock("sonner", () => ({
    toast: jest.fn(),
}));

jest.mock("@/lib/supabase/client", () => ({
    createBrowserSupabaseClient: () => ({}),
}));

const mockGetBusinessFromUser = jest.fn();

jest.mock("@/lib/user-auth", () => ({
    getBusinessFromUser: (...args: unknown[]) => mockGetBusinessFromUser(...args),
}));

const mockAddProduct = jest.fn();
const mockUpdateProduct = jest.fn();
const mockDeleteProduct = jest.fn();

jest.mock("@/stores/product-store", () => ({
    useProductStore: () => ({
        addProduct: mockAddProduct,
        updateProduct: mockUpdateProduct,
        deleteProduct: mockDeleteProduct,
    }),
}));

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();

jest.mock(
    "@nenichat/domain/Products/infra/persistance/SupabaseProductRepository",
    () => ({
        SupabaseProductRepository: jest.fn().mockImplementation(() => ({
            create: mockCreate,
            update: mockUpdate,
            delete: mockDelete,
        })),
    })
);

function product(overrides: Partial<IProduct> = {}): IProduct {
    return {
        id: "prod-1",
        name: "Café",
        description: "Tostado medio",
        price: 12.5,
        stock: 8,
        images: [],
        whatsapp_product_id: "wa-1",
        is_active: true,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function fillField(id: string, value: string): void {
    const field = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
    fireEvent.change(field, { target: { value } });
}

function submitForm(): void {
    const form = document.querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
}

beforeAll(() => {
    // Radix primitives (Switch, AlertDialog) rely on these in jsdom.
    global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.hasPointerCapture = jest.fn(() => false);
    window.HTMLElement.prototype.setPointerCapture = jest.fn();
    window.HTMLElement.prototype.releasePointerCapture = jest.fn();
});

beforeEach(() => {
    jest.clearAllMocks();
    mockGetBusinessFromUser.mockResolvedValue({ business: { id: 7 }, error: null });
    mockCreate.mockResolvedValue({ id: "new-1", name: "Café" });
    mockUpdate.mockResolvedValue({ id: "prod-1", name: "Café" });
    mockDelete.mockResolvedValue(true);
});

afterEach(() => {
    cleanup();
});

describe("ProductForm initial values", () => {
    it("starts empty in create mode", () => {
        render(<ProductForm businessId={7} />);

        expect((document.getElementById("name") as HTMLInputElement).value).toBe("");
        expect((document.getElementById("price") as HTMLInputElement).value).toBe("");
        expect((document.getElementById("stock") as HTMLInputElement).value).toBe("");
        expect(screen.getByText("Crear producto")).toBeTruthy();
        expect(screen.queryByText("Eliminar")).toBeNull();
    });

    it("prefills every field in edit mode", () => {
        render(<ProductForm businessId={7} product={product()} />);

        expect((document.getElementById("name") as HTMLInputElement).value).toBe("Café");
        expect((document.getElementById("description") as HTMLTextAreaElement).value).toBe(
            "Tostado medio"
        );
        expect((document.getElementById("price") as HTMLInputElement).value).toBe("12.5");
        expect((document.getElementById("stock") as HTMLInputElement).value).toBe("8");
        expect(
            (document.getElementById("whatsappProductId") as HTMLInputElement).value
        ).toBe("wa-1");
        expect(screen.getByText("Guardar cambios")).toBeTruthy();
        expect(screen.getByText("Eliminar")).toBeTruthy();
    });

    it("treats a null description as an empty textarea", () => {
        render(<ProductForm businessId={7} product={product({ description: null })} />);

        expect((document.getElementById("description") as HTMLTextAreaElement).value).toBe("");
    });
});

describe("ProductForm create", () => {
    it("creates the product with the parsed payload and reports success", async () => {
        const onSuccess = jest.fn();
        render(<ProductForm businessId={7} onSuccess={onSuccess} />);

        fillField("name", "Té verde");
        fillField("description", "Suave");
        fillField("price", "15.75");
        fillField("stock", "20");
        fillField("whatsappProductId", "wa-9");

        submitForm();

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));

        expect(mockCreate).toHaveBeenCalledWith(7, {
            name: "Té verde",
            description: "Suave",
            price: 15.75,
            stock: 20,
            whatsapp_product_id: "wa-9",
            is_active: true,
            images: [],
        });
        expect(mockAddProduct).toHaveBeenCalledWith({ id: "new-1", name: "Café" });
        expect(mockUpdateProduct).not.toHaveBeenCalled();
        expect(onSuccess).toHaveBeenCalledWith("new-1");
        expect(toast).toHaveBeenCalledWith("Success!", {
            description: "Product created successfully.",
        });
        expect(pushMock).not.toHaveBeenCalled();
    });

    it("stores null for an empty description and whatsapp id", async () => {
        render(<ProductForm businessId={7} />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");

        submitForm();

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][1]).toMatchObject({
            description: null,
            whatsapp_product_id: null,
        });
    });

    it("falls back to router.refresh when no onSuccess is provided", async () => {
        render(<ProductForm businessId={7} />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");

        submitForm();

        await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    });

    it("resolves the business from the session when businessId is missing", async () => {
        render(<ProductForm />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");

        submitForm();

        await waitFor(() => expect(mockGetBusinessFromUser).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(7, expect.any(Object));
    });

    it("sends the active switch value (inactive = false)", async () => {
        render(<ProductForm businessId={7} />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");
        fireEvent.click(screen.getByRole("switch"));

        submitForm();

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][1]).toMatchObject({ is_active: false });
        expect(screen.getByText("Inactivo")).toBeTruthy();
    });
});

describe("ProductForm edit", () => {
    it("updates the product by business id and product id", async () => {
        const onSuccess = jest.fn();
        render(<ProductForm businessId={7} product={product()} onSuccess={onSuccess} />);

        fillField("name", "Café molido");
        fillField("price", "13");
        fillField("stock", "6");

        submitForm();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));

        expect(mockUpdate).toHaveBeenCalledWith(7, "prod-1", {
            name: "Café molido",
            description: "Tostado medio",
            price: 13,
            stock: 6,
            whatsapp_product_id: "wa-1",
            is_active: true,
            images: [],
        });
        expect(mockUpdateProduct).toHaveBeenCalledWith({ id: "prod-1", name: "Café" });
        expect(mockAddProduct).not.toHaveBeenCalled();
        expect(toast).toHaveBeenCalledWith("Success!", {
            description: "Product updated successfully.",
        });
        expect(onSuccess).toHaveBeenCalledWith("prod-1");
    });

    it("keeps the existing images on update", async () => {
        const images = [{ id: "img-1", path: "/a.png", alt_text: "a" }] as IProduct["images"];
        render(<ProductForm businessId={7} product={product({ images })} />);

        submitForm();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][2].images).toEqual(images);
    });

    it("reports a failed update without touching the store", async () => {
        mockUpdate.mockResolvedValue(null);
        const onSuccess = jest.fn();
        render(<ProductForm businessId={7} product={product()} onSuccess={onSuccess} />);
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});

        submitForm();

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith("Error", {
                description: "Failed to update product",
            })
        );
        expect(mockUpdateProduct).not.toHaveBeenCalled();
        expect(onSuccess).not.toHaveBeenCalled();

        consoleError.mockRestore();
    });
});

describe("ProductForm delete", () => {
    async function openAndConfirmDelete() {
        fireEvent.click(screen.getByText("Eliminar"));
        const confirm = await screen.findByRole("button", { name: "Eliminar" });
        // Await the async handler so its setLoading/setShowDeleteProductDialog
        // updates land inside act.
        await act(async () => {
            fireEvent.click(confirm);
        });
    }

    it("deletes the product, drops it from the store and navigates to the list", async () => {
        render(<ProductForm businessId={7} product={product()} />);

        await openAndConfirmDelete();

        await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(7, "prod-1"));
        expect(mockDeleteProduct).toHaveBeenCalledWith("prod-1");
        expect(toast).toHaveBeenCalledWith("Success!", {
            description: "Product deleted successfully.",
        });
        expect(pushMock).toHaveBeenCalledWith("/products");
        expect(refreshMock).toHaveBeenCalledTimes(1);
    });

    it("reports a delete failure and leaves the store untouched", async () => {
        mockDelete.mockRejectedValue(new Error("boom"));
        render(<ProductForm businessId={7} product={product()} />);

        await openAndConfirmDelete();

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith("Error", { description: "boom" })
        );
        expect(mockDeleteProduct).not.toHaveBeenCalled();
        expect(pushMock).not.toHaveBeenCalled();
    });
});

describe("ProductForm failure handling", () => {
    it("shows the error and re-enables the form when create throws", async () => {
        mockCreate.mockRejectedValue(new Error("network down"));
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        render(<ProductForm businessId={7} />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");

        submitForm();

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith("Error", { description: "network down" })
        );
        expect(consoleError).toHaveBeenCalledWith("Product error:", expect.any(Error));
        expect(mockAddProduct).not.toHaveBeenCalled();

        const submitButton = screen.getByText("Crear producto").closest("button");
        expect(submitButton?.disabled).toBe(false);

        consoleError.mockRestore();
    });

    it("stops with an error when the session has no business", async () => {
        mockGetBusinessFromUser.mockResolvedValue({ business: null, error: "Unauthorized" });
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        render(<ProductForm />);

        fillField("name", "Té");
        fillField("price", "5");
        fillField("stock", "1");

        submitForm();

        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith("Error", { description: "Unauthorized" })
        );
        expect(mockCreate).not.toHaveBeenCalled();

        consoleError.mockRestore();
    });
});

describe("ProductForm cancel", () => {
    it("calls onCancel when provided", () => {
        const onCancel = jest.fn();
        render(<ProductForm businessId={7} onCancel={onCancel} />);

        fireEvent.click(screen.getByText("Cancelar"));

        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(backMock).not.toHaveBeenCalled();
    });

    it("navigates back when there is no onCancel", () => {
        render(<ProductForm businessId={7} />);

        fireEvent.click(screen.getByText("Cancelar"));

        expect(backMock).toHaveBeenCalledTimes(1);
    });
});
