import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";

type OrderForMetrics = Pick<
    IOrder,
    "contact_id" | "total_amount" | "payment_status" | "status"
>;

export interface DormantMetrics {
    lifetimeRevenue: number;
    lifetimeOrders: number;
    topCustomerId: number | null;
    topCustomerSpend: number;
    bestDay: { dayIndex: number; count: number } | null;
}

export function computeDormantMetrics(
    orders: OrderForMetrics[],
    ordersCountByDayOfWeek: { day_index: number; count: number }[]
): DormantMetrics {
    let lifetimeRevenue = 0;
    let lifetimeOrders = 0;
    const spendByContact = new Map<number, number>();

    for (const order of orders) {
        if (order.status === "cancelled") continue;

        lifetimeOrders += 1;

        const amount = Number(order.total_amount) || 0;
        if (order.payment_status === "paid") {
            lifetimeRevenue += amount;
        }

        if (order.contact_id != null) {
            spendByContact.set(
                order.contact_id,
                (spendByContact.get(order.contact_id) ?? 0) + amount
            );
        }
    }

    let topCustomerId: number | null = null;
    let topCustomerSpend = 0;
    for (const [contactId, spend] of spendByContact) {
        if (spend > topCustomerSpend) {
            topCustomerId = contactId;
            topCustomerSpend = spend;
        }
    }

    const bestDay = ordersCountByDayOfWeek.reduce<DormantMetrics["bestDay"]>(
        (best, current) => {
            if (current.count <= 0) return best;
            if (!best || current.count > best.count) {
                return { dayIndex: current.day_index, count: current.count };
            }
            return best;
        },
        null
    );

    return {
        lifetimeRevenue,
        lifetimeOrders,
        topCustomerId,
        topCustomerSpend,
        bestDay,
    };
}
