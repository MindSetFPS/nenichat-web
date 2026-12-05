import { differenceInDays } from "date-fns";
import { getContactName } from "@nenichat/domain/Contacts/app/get-contact-name";
import type { IChat } from "@nenichat/domain/Chats/domain/IChat";
import type { IChatRepository } from "@nenichat/domain/Chats/domain/IChatRepository";
import type { IContainerRepository } from "@nenichat/domain/Containers/Domain/IContainerRepository";
import type { IContact } from "@nenichat/domain/Contacts/domain/IContact";
import type { IContactRepository } from "@nenichat/domain/Contacts/domain/IContactRepository";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
import type { IOrderRepository } from "@nenichat/domain/Orders/domain/IOrderRepository";
import type { IOrdersReport } from "@nenichat/domain/Orders/domain/IOrdersReport";

import { computeDormantMetrics } from "./dormant-metrics";

type BusinessRef = { id: number; name: string };

type OrdersSlice = Pick<
    IOrderRepository,
    | "hasAnyOrders"
    | "getAll"
    | "getOrderTotalPerDay"
    | "getOrdersCountByDayOfWeek"
    | "getProductOrdersByDateInterval"
    | "getOrdersCountByDate"
>;

type ContactsSlice = Pick<IContactRepository, "findById" | "count">;
type ContainersSlice = Pick<IContainerRepository, "getContainerByBusinessId">;
type ChatsSlice = Pick<IChatRepository, "list">;

export interface HomeDashboardDeps {
    business: BusinessRef;
    orderRepository: OrdersSlice;
    contactRepository: ContactsSlice;
    containerRepository: ContainersSlice;
    /** Null when no gateway can be scoped to this business. */
    chatRepository: ChatsSlice | null;
    /** Injectable clock so "days since last order" is deterministic in tests. */
    now?: Date;
}

export interface OutstandingPayment {
    id: number;
    total_amount: number;
    amount_paid: number;
    payment_status: IOrder["payment_status"];
    contact: IContact | null;
    created_at: Date;
}

export type HomeDashboard =
    | { kind: "no-orders"; whatsappConnected: boolean }
    | {
          kind: "dormant";
          contactCount: number;
          whatsappConnected: boolean;
          daysSinceLastOrder: number;
          lastOrder: { totalAmount: number } | null;
          lifetimeRevenue: number;
          lifetimeOrders: number;
          topCustomerName: string | null;
          topCustomerSpend: number;
          bestDayIndex: number | null;
          bestDayCount: number;
      }
    | {
          kind: "active";
          orders: IOrder[];
          ordersToday: { product_name: string; count: number }[];
          orderTotalsPerDay: IOrdersReport[];
          ordersCountByDateInterval: { date: string; quantity: number }[];
          totalRevenue: number;
          activeOrders: number;
          totalOrdersValue: number;
          outstandingPayments: OutstandingPayment[];
          recentConversations: IChat[];
      };

/**
 * Resolves which dashboard a business should see, in one place.
 *
 * Every data dependency is injected as an interface, so the branch logic can be
 * exercised without Supabase (see `home-dashboard.test.ts`) and the page only
 * has to map the result onto components.
 */
export async function getHomeDashboard({
    business,
    orderRepository,
    contactRepository,
    containerRepository,
    chatRepository,
    now = new Date(),
}: HomeDashboardDeps): Promise<HomeDashboard> {
    const container = await containerRepository.getContainerByBusinessId(business.id);
    const whatsappConnected = container?.status === "connected";

    const hasAnyOrder = await orderRepository.hasAnyOrders(business.id);

    if (!hasAnyOrder) {
        return { kind: "no-orders", whatsappConnected };
    }

    const ordersLast30Days = await orderRepository.getOrderTotalPerDay(business.id, 30);

    if (ordersLast30Days.length === 0) {
        return getDormantDashboard({
            business,
            orderRepository,
            contactRepository,
            whatsappConnected,
            now,
        });
    }

    return getActiveDashboard({
        business,
        orderRepository,
        contactRepository,
        chatRepository,
        whatsappConnected,
    });
}

async function getDormantDashboard({
    business,
    orderRepository,
    contactRepository,
    whatsappConnected,
    now,
}: {
    business: BusinessRef;
    orderRepository: OrdersSlice;
    contactRepository: ContactsSlice;
    whatsappConnected: boolean;
    now: Date;
}): Promise<HomeDashboard> {
    const [allOrders, ordersCountByDayOfWeek, contactCount] = await Promise.all([
        orderRepository.getAll(business.id, "all"),
        orderRepository.getOrdersCountByDayOfWeek(business.id),
        contactRepository.count(business.id),
    ]);

    const metrics = computeDormantMetrics(allOrders, ordersCountByDayOfWeek);
    const lastOrder = allOrders[0] ?? null;
    const daysSinceLastOrder = lastOrder
        ? differenceInDays(now, new Date(lastOrder.created_at))
        : 0;

    const topCustomer =
        metrics.topCustomerId != null
            ? await contactRepository.findById(business.id, metrics.topCustomerId)
            : null;

    return {
        kind: "dormant",
        contactCount,
        whatsappConnected,
        daysSinceLastOrder,
        lastOrder: lastOrder ? { totalAmount: Number(lastOrder.total_amount) } : null,
        lifetimeRevenue: metrics.lifetimeRevenue,
        lifetimeOrders: metrics.lifetimeOrders,
        topCustomerName: topCustomer ? getContactName(topCustomer) : null,
        topCustomerSpend: metrics.topCustomerSpend,
        bestDayIndex: metrics.bestDay?.dayIndex ?? null,
        bestDayCount: metrics.bestDay?.count ?? 0,
    };
}

async function getActiveDashboard({
    business,
    orderRepository,
    contactRepository,
    chatRepository,
    whatsappConnected,
}: {
    business: BusinessRef;
    orderRepository: OrdersSlice;
    contactRepository: ContactsSlice;
    chatRepository: ChatsSlice | null;
    whatsappConnected: boolean;
}): Promise<HomeDashboard> {
    const [orders, orderTotalsPerDay, ordersCountByDateInterval, ordersToday] =
        await Promise.all([
            orderRepository.getAll(business.id, "monthly"),
            orderRepository.getOrderTotalPerDay(business.id, 14),
            orderRepository.getProductOrdersByDateInterval(business.id, 14),
            orderRepository.getOrdersCountByDate(business.id, new Date()),
        ]);

    const plainOrders: IOrder[] = JSON.parse(JSON.stringify(orders));

    const totalRevenue = plainOrders.reduce((acc, order) => {
        return acc + (order.payment_status === "paid" ? Number(order.total_amount) : 0);
    }, 0);

    const activeOrders = plainOrders.filter(
        (order) => order.status === "pending" || order.status === "shipped"
    ).length;

    const totalOrdersValue = plainOrders.reduce(
        (acc, order) => acc + Number(order.total_amount),
        0
    );

    const outstandingOrders = plainOrders.filter(
        (order) => order.payment_status === "unpaid" || order.payment_status === "partial"
    );

    const contactIds = Array.from(
        new Set(
            outstandingOrders
                .map((order) => order.contact_id)
                .filter((id): id is number => id != null)
        )
    );

    const contacts = await Promise.all(
        contactIds.map((id) => contactRepository.findById(business.id, id))
    );
    const contactsById = new Map(
        contacts
            .filter((contact): contact is NonNullable<typeof contact> => contact != null)
            .map((contact) => [contact.id, JSON.parse(JSON.stringify(contact))] as const)
    );

    const outstandingPayments: OutstandingPayment[] = outstandingOrders.map((order) => ({
        ...order,
        contact: order.contact_id != null ? contactsById.get(order.contact_id) ?? null : null,
    }));

    let recentConversations: IChat[] = [];
    if (whatsappConnected && chatRepository) {
        try {
            const chats = await chatRepository.list(0, 10);
            recentConversations = JSON.parse(JSON.stringify(chats));
        } catch (error) {
            console.error("Failed to fetch recent conversations:", error);
        }
    }

    return {
        kind: "active",
        orders: plainOrders,
        ordersToday,
        orderTotalsPerDay,
        ordersCountByDateInterval,
        totalRevenue,
        activeOrders,
        totalOrdersValue,
        outstandingPayments,
        recentConversations,
    };
}
