import { computeDormantMetrics } from "./dormant-metrics";

describe("computeDormantMetrics", () => {
    it("returns empty metrics when there are no orders", () => {
        expect(computeDormantMetrics([], [])).toEqual({
            lifetimeRevenue: 0,
            lifetimeOrders: 0,
            topCustomerId: null,
            topCustomerSpend: 0,
            bestDay: null,
        });
    });

    it("sums paid revenue, skips cancelled orders and finds the top customer", () => {
        const metrics = computeDormantMetrics(
            [
                { contact_id: 1, total_amount: 100, payment_status: "paid", status: "delivered" },
                { contact_id: 1, total_amount: 50, payment_status: "unpaid", status: "shipped" },
                { contact_id: 2, total_amount: 30, payment_status: "paid", status: "delivered" },
                { contact_id: 2, total_amount: 999, payment_status: "paid", status: "cancelled" },
                { contact_id: null, total_amount: 20, payment_status: "paid", status: "delivered" },
            ],
            []
        );

        expect(metrics.lifetimeRevenue).toBe(150);
        expect(metrics.lifetimeOrders).toBe(4);
        expect(metrics.topCustomerId).toBe(1);
        expect(metrics.topCustomerSpend).toBe(150);
    });

    it("picks the day with the most orders", () => {
        const metrics = computeDormantMetrics([], [
            { day_index: 1, count: 0 },
            { day_index: 3, count: 4 },
            { day_index: 5, count: 2 },
        ]);

        expect(metrics.bestDay).toEqual({ dayIndex: 3, count: 4 });
    });
});
