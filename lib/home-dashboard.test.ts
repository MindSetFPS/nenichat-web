import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";

import { getHomeDashboard, type HomeDashboardDeps } from "./home-dashboard";

const business = { id: 7, name: "Cómo en casa" };

function makeOrder(overrides: Partial<IOrder> = {}): IOrder {
    return {
        id: 1,
        business_id: business.id,
        order_number: 1001,
        contact_id: 1,
        total_amount: 100,
        shipping_cost: 0,
        shipping_address: null,
        status: "delivered",
        payment_method: null,
        amount_paid: 100,
        refunded_amount: 0,
        payment_status: "paid",
        notes: null,
        completed_at: null,
        cancelled_at: null,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function makeContact(overrides: Partial<IContact> = {}): IContact {
    return {
        id: 1,
        business_id: business.id,
        phone_number_id: 1,
        phone_number: "5215555550001",
        lid: null,
        username: null,
        pushname: null,
        contact_name: "Ana López",
        is_user: false,
        is_hidden: false,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
        ...overrides,
    };
}

function makeDeps(overrides: Partial<HomeDashboardDeps> = {}): HomeDashboardDeps {
    return {
        business,
        orderRepository: {
            hasAnyOrders: async () => true,
            getAll: async () => [],
            getOrderTotalPerDay: async () => [],
            getOrdersCountByDayOfWeek: async () => [],
            getProductOrdersByDateInterval: async () => [],
            getOrdersCountByDate: async () => [],
        },
        contactRepository: {
            findById: async () => null,
            count: async () => 0,
        },
        containerRepository: {
            getContainerByBusinessId: async () => null,
        },
        chatRepository: { list: async () => [] },
        now: new Date("2026-03-01T00:00:00.000Z"),
        ...overrides,
    };
}

describe("getHomeDashboard", () => {
    it("returns no-orders for a business that has never sold anything", async () => {
        const dashboard = await getHomeDashboard(
            makeDeps({
                orderRepository: {
                    ...makeDeps().orderRepository,
                    hasAnyOrders: async () => false,
                },
                containerRepository: {
                    getContainerByBusinessId: async () => ({ status: "connected" }),
                },
            })
        );

        expect(dashboard).toEqual({ kind: "no-orders", whatsappConnected: true });
    });

    it("returns dormant when nothing sold in the last 30 days", async () => {
        const contact = makeContact({ id: 5, contact_name: "Teresa" });
        const dashboard = await getHomeDashboard(
            makeDeps({
                orderRepository: {
                    ...makeDeps().orderRepository,
                    getOrderTotalPerDay: async () => [],
                    getAll: async () => [
                        makeOrder({ contact_id: 5, total_amount: 300, created_at: new Date("2025-12-01T00:00:00.000Z") }),
                        makeOrder({ id: 2, contact_id: 5, total_amount: 999, payment_status: "paid", status: "cancelled" }),
                    ],
                    getOrdersCountByDayOfWeek: async () => [
                        { day_index: 1, count: 2 },
                        { day_index: 5, count: 4 },
                    ],
                },
                contactRepository: {
                    findById: async (_, id) => (id === 5 ? contact : null),
                    count: async () => 148,
                },
            })
        );

        expect(dashboard).toMatchObject({
            kind: "dormant",
            contactCount: 148,
            whatsappConnected: false,
            daysSinceLastOrder: 90,
            lastOrder: { totalAmount: 300 },
            lifetimeRevenue: 300,
            lifetimeOrders: 1,
            topCustomerName: "Teresa",
            topCustomerSpend: 300,
            bestDayIndex: 5,
            bestDayCount: 4,
        });
    });

    it("returns active with the derived totals and outstanding payments", async () => {
        const contact = makeContact({ id: 2, contact_name: "Beto" });
        const dashboard = await getHomeDashboard(
            makeDeps({
                orderRepository: {
                    ...makeDeps().orderRepository,
                    getOrderTotalPerDay: async () => [{ date: "2026-02-20", total: 500 }],
                    getAll: async () => [
                        makeOrder({ id: 1, contact_id: 2, total_amount: 500, payment_status: "paid", status: "delivered" }),
                        makeOrder({ id: 2, contact_id: 2, total_amount: 200, payment_status: "unpaid", status: "pending" }),
                    ],
                    getProductOrdersByDateInterval: async () => [{ date: "2026-02-20", quantity: 3 }],
                    getOrdersCountByDate: async () => [{ product_name: "Café", count: 2 }],
                },
                contactRepository: {
                    findById: async (_, id) => (id === 2 ? contact : null),
                    count: async () => 2,
                },
                containerRepository: {
                    getContainerByBusinessId: async () => ({ status: "connected" }),
                },
                chatRepository: {
                    list: async () => [
                        {
                            jid: "5215555550002@s.whatsapp.net",
                            name: "Beto",
                            last_message_time: null,
                            ephemeral_expiration: 0,
                            is_group: false,
                            created_at: new Date("2026-01-01T00:00:00.000Z"),
                            updated_at: new Date("2026-01-01T00:00:00.000Z"),
                        },
                    ],
                },
            })
        );

        expect(dashboard.kind).toBe("active");
        if (dashboard.kind !== "active") return;

        expect(dashboard.orders).toHaveLength(2);
        expect(dashboard.totalRevenue).toBe(500);
        expect(dashboard.totalOrdersValue).toBe(700);
        expect(dashboard.activeOrders).toBe(1);
        expect(dashboard.ordersToday).toEqual([{ product_name: "Café", count: 2 }]);
        expect(dashboard.orderTotalsPerDay).toEqual([{ date: "2026-02-20", total: 500 }]);
        expect(dashboard.ordersCountByDateInterval).toEqual([
            { date: "2026-02-20", quantity: 3 },
        ]);
        expect(dashboard.outstandingPayments).toHaveLength(1);
        expect(dashboard.outstandingPayments[0]).toMatchObject({
            id: 2,
            total_amount: 200,
            payment_status: "unpaid",
            contact: { id: 2, contact_name: "Beto" },
        });
        expect(dashboard.recentConversations).toHaveLength(1);
    });

    it("skips the chat gateway when WhatsApp is not connected", async () => {
        const list = jest.fn(async () => []);

        const dashboard = await getHomeDashboard(
            makeDeps({
                orderRepository: {
                    ...makeDeps().orderRepository,
                    getOrderTotalPerDay: async () => [{ date: "2026-02-20", total: 500 }],
                    getAll: async () => [makeOrder()],
                },
                containerRepository: {
                    getContainerByBusinessId: async () => ({ status: "deployed" }),
                },
                chatRepository: { list },
            })
        );

        expect(dashboard).toMatchObject({ kind: "active", recentConversations: [] });
        expect(list).not.toHaveBeenCalled();
    });

    it("loads the top customer only once in the dormant branch", async () => {
        const findById = jest.fn(async (_businessId: number, id: number) =>
            makeContact({ id, contact_name: "Teresa" })
        );

        await getHomeDashboard(
            makeDeps({
                orderRepository: {
                    ...makeDeps().orderRepository,
                    getOrderTotalPerDay: async () => [],
                    getAll: async () => [
                        makeOrder({ contact_id: 9, total_amount: 100 }),
                        makeOrder({ id: 2, contact_id: 9, total_amount: 50 }),
                    ],
                },
                contactRepository: { findById, count: async () => 1 },
            })
        );

        expect(findById).toHaveBeenCalledTimes(1);
        expect(findById).toHaveBeenCalledWith(business.id, 9);
    });
});
