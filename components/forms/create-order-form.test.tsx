/**
 * @jest-environment jsdom
 *
 * Component test for `CreateOrderForm`.
 *
 * `CreateOrderForm` is an orchestrator: it loads contacts/products, renders
 * `OrderForm`, then turns the submitted values into a POST to
 * `/api/orders/create` and adjusts stock through Supabase. Each of those
 * boundaries is mocked here:
 *   - `./order-form`  — captures the props and lets us invoke `onSubmit`
 *   - `fetch`         — the contacts + create-order API
 *   - `sonner`        — toast feedback
 *   - Supabase client — the stock update
 *   - product/contact stores
 */
import { act, cleanup, render, waitFor } from "@testing-library/react";

import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";
import type { IProductWithUnitsSold } from "@nenichat/domain/Products/domain/IProduct";

import { toast } from "sonner";

import { CreateOrderForm } from "./create-order-form";
import type { OrderFormProps, OrderFormValues } from "./order-form";

const push = jest.fn();

jest.mock("next/navigation", () => ({
    useRouter: () => ({ push }),
}));

jest.mock("sonner", () => ({
    toast: { success: jest.fn(), error: jest.fn() },
}));

const mockSupabaseFrom = jest.fn();
const mockSupabaseUpdate = jest.fn();
const mockSupabaseEq = jest.fn();

jest.mock("@/lib/supabase/client", () => ({
    createBrowserSupabaseClient: () => ({ from: mockSupabaseFrom }),
}));

const mockOrderFormProps: { current: OrderFormProps | null } = { current: null };

jest.mock("./order-form", () => ({
    OrderForm: (props: OrderFormProps) => {
        mockOrderFormProps.current = props;
        return <div data-testid="order-form" data-loading={String(props.isLoading)} />;
    },
}));

const mockProductState = {
    products: [] as IProductWithUnitsSold[],
    fetchProducts: jest.fn(),
    updateProduct: jest.fn(),
};

const mockContactState = {
    setContacts: jest.fn(),
};

jest.mock("@/stores/product-store", () => ({
    useProductStore: () => mockProductState,
}));

jest.mock("@/stores/contact-store", () => ({
    useContactStore: () => mockContactState,
}));

const fetchMock = jest.fn();

function contact(overrides: Partial<IContact> = {}): IContact {
    return {
        id: 3,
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

function product(overrides: Partial<IProductWithUnitsSold> = {}): IProductWithUnitsSold {
    return {
        id: "p1",
        name: "Café",
        description: null,
        price: 10,
        stock: 10,
        images: [],
        whatsapp_product_id: null,
        is_active: true,
        units_sold: 0,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function values(overrides: Partial<OrderFormValues> = {}): OrderFormValues {
    return {
        contactId: "3",
        lid: undefined,
        status: "pending",
        paymentMethod: "cash",
        amountPaid: 0,
        paymentStatus: "unpaid",
        notes: "",
        shippingAddress: "",
        shippingCost: 0,
        items: [{ productId: "p1", quantity: 2, unitPrice: 10 }],
        ...overrides,
    };
}

function jsonResponse(ok: boolean, body: unknown = {}): Response {
    return { ok, json: async () => body } as Response;
}

function renderForm(props: Partial<React.ComponentProps<typeof CreateOrderForm>> = {}) {
    return render(<CreateOrderForm onSubmit={jest.fn()} {...props} />);
}

async function submit(formValues: OrderFormValues) {
    await act(async () => {
        await mockOrderFormProps.current!.onSubmit(formValues);
    });
}

beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(jsonResponse(true, { data: [] }));
    global.fetch = fetchMock as unknown as typeof fetch;

    push.mockReset();
    (toast.success as jest.Mock).mockReset();
    (toast.error as jest.Mock).mockReset();

    mockSupabaseFrom.mockReset().mockReturnValue({ update: mockSupabaseUpdate });
    mockSupabaseUpdate.mockReset().mockReturnValue({ eq: mockSupabaseEq });
    mockSupabaseEq.mockReset().mockResolvedValue({ error: null });

    mockProductState.products = [product()];
    mockProductState.fetchProducts = jest.fn();
    mockProductState.updateProduct = jest.fn();
    mockContactState.setContacts = jest.fn();

    mockOrderFormProps.current = null;
});

afterEach(() => {
    cleanup();
});

describe("CreateOrderForm data loading", () => {
    it("uses provided contacts without calling the contacts API", async () => {
        const provided = [contact()];

        renderForm({ contacts: provided });

        await waitFor(() => expect(mockContactState.setContacts).toHaveBeenCalledWith(provided));
        expect(mockOrderFormProps.current!.contacts).toEqual(provided);
        expect(fetchMock).not.toHaveBeenCalledWith("/api/contacts?pageSize=100");
    });

    it("fetches contacts when none are provided", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true, { data: [contact()] }));

        renderForm();

        await waitFor(() => expect(mockOrderFormProps.current!.contacts).toHaveLength(1));
        expect(fetchMock).toHaveBeenCalledWith("/api/contacts?pageSize=100");
        expect(mockContactState.setContacts).toHaveBeenCalledWith([contact()]);
    });

    it("survives a contacts fetch failure", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockRejectedValue(new Error("network"));

        renderForm();

        await waitFor(() => expect(consoleError).toHaveBeenCalledWith("Failed to load contacts:", expect.any(Error)));
        expect(mockOrderFormProps.current!.contacts).toEqual([]);

        consoleError.mockRestore();
    });

    it("fetches products only when the store is empty", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true, { data: [] }));
        mockProductState.products = [];
        renderForm();
        await waitFor(() => expect(mockProductState.fetchProducts).toHaveBeenCalledTimes(1));

        cleanup();
        mockProductState.products = [product()];
        mockProductState.fetchProducts = jest.fn();
        renderForm();
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());
        expect(mockProductState.fetchProducts).not.toHaveBeenCalled();
    });

    it("passes only active products to the form", async () => {
        mockProductState.products = [product({ id: "p1" }), product({ id: "p2", is_active: false })];

        renderForm();

        await waitFor(() => expect(mockOrderFormProps.current!.products).toHaveLength(1));
        expect(mockOrderFormProps.current!.products[0].id).toBe("p1");
    });
});

describe("CreateOrderForm submit", () => {
    it("posts the order payload with a derived total amount", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true));
        const onSubmit = jest.fn();

        renderForm({ contacts: [contact()], onSubmit });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(
            values({
                items: [
                    { productId: "p1", quantity: 2, unitPrice: 10 },
                    { productId: "p1", quantity: 1, unitPrice: 5 },
                ],
                shippingCost: 7,
            })
        );

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe("/api/orders/create");
        expect(init.method).toBe("POST");

        const payload = JSON.parse(init.body);
        expect(payload).toMatchObject({
            contact_id: 3,
            status: "pending",
            payment_method: "cash",
            shipping_cost: 7,
            total_amount: 32, // (2*10) + (1*5) + 7
        });
        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("sends null contact_id when no contact is selected", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true));

        renderForm({ contacts: [contact()] });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values({ contactId: undefined }));

        const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(payload.contact_id).toBeNull();
    });

    it("uses the createdAt prop when the values carry none", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true));
        const createdAt = new Date("2026-05-01T00:00:00.000Z");

        renderForm({ contacts: [contact()], createdAt });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values({ createdAt: undefined }));

        const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(payload.created_at).toBe(createdAt.toISOString());
    });

    it("shows a success toast and offers navigation to the orders list", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true));

        renderForm({ contacts: [contact()] });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values());

        expect(toast.success).toHaveBeenCalledWith("Pedido creado con éxito", expect.any(Object));

        const options = (toast.success as jest.Mock).mock.calls[0][1];
        options.action.onClick();
        expect(push).toHaveBeenCalledWith("/orders");
    });

    it("decrements stock through Supabase and updates the product store", async () => {
        fetchMock.mockResolvedValue(jsonResponse(true));
        const item = product({ id: "p1", stock: 10 });
        mockProductState.products = [item];

        renderForm({ contacts: [contact()] });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values({ items: [{ productId: "p1", quantity: 3, unitPrice: 10 }] }));

        expect(mockSupabaseFrom).toHaveBeenCalledWith("products");
        expect(mockSupabaseUpdate).toHaveBeenCalledWith({ stock: 7 });
        expect(mockSupabaseEq).toHaveBeenCalledWith("id", "p1");
        expect(mockProductState.updateProduct).toHaveBeenCalledWith({ ...item, stock: 7 });
    });

    it("reports an API failure without calling onSubmit", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse(false));
        const onSubmit = jest.fn();

        renderForm({ contacts: [contact()], onSubmit });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values());

        expect(toast.error).toHaveBeenCalledWith("Error al crear el pedido");
        expect(toast.success).not.toHaveBeenCalled();
        expect(onSubmit).not.toHaveBeenCalled();
        expect(mockSupabaseFrom).not.toHaveBeenCalled();

        consoleError.mockRestore();
    });

    it("recovers the loading state after a failed submit", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
        fetchMock.mockRejectedValue(new Error("network"));

        renderForm({ contacts: [contact()] });
        await waitFor(() => expect(mockOrderFormProps.current).not.toBeNull());

        await submit(values());

        expect(toast.error).toHaveBeenCalledWith("Error al crear el pedido");
        expect(mockOrderFormProps.current!.isLoading).toBe(false);

        consoleError.mockRestore();
    });
});
