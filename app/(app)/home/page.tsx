import { SupabaseOrderRepository } from "@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository";
import BusinessSummary from "@/components/home/business-summary";
import { GoWappChatRepository } from "@nenichat/domain/Chats/infra/api";
import { SupabaseContainerRepository } from "@nenichat/domain/Containers/Infrastructure/Supabase/SupabaseContainerRepository";
import { BusinessAnalytics } from "@/components/home/business-analytics";
import { ConversationsCard } from "@/components/home/conversations-card";
import { Metadata } from "next/dist/lib/metadata/types/metadata-interface";
import { PageHeader } from "@/components/ui/page-header";
import Content from "@/components/layout/content";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CreateBusinessSection } from "@/components/forms/create-business-section";
import { requireAuth } from "@/lib/auth";
import { WelcomePage } from "@/components/home/welcome-page";
import { DormantDashboard } from "@/components/home/dormant-dashboard";
import { ActionRequiredCard } from "@/components/home/action-required-card";
import { OutstandingPaymentsCard } from "@/components/home/outstanding-payments-card";
import { SupabaseContactRepository } from "@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
import type { IChat } from "@nenichat/domain/Chats/domain/IChat";
import Greeting from "@/components/home/greeting";
import { differenceInDays } from "date-fns";
import { getContactName } from "@nenichat/domain/Contacts/app/get-contact-name";
import { computeDormantMetrics } from "@/lib/dormant-metrics";

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Home',
}

export default async function Page() {
  const supabase = await createServerSupabaseClient();
  const user = await requireAuth();

  const { data: businesses } = await supabase
    .from('business')
    .select('*')
    .eq('owner_id', user.id)
    .limit(1);

  const business = businesses && businesses.length > 0 ? businesses[0] : null;

  if (!business) {
    return (
      <Content className="p-4 scroll-auto overflow-y-auto">
        <PageHeader title="Bienvenido" />
        <CreateBusinessSection />
      </Content>
    );
  }

  const orderRepository = new SupabaseOrderRepository(supabase);
  const containerRepository = new SupabaseContainerRepository(supabase);
  const contactRepository = new SupabaseContactRepository(supabase);
  const containerData = await containerRepository.getContainerByBusinessId(business.id);

  const hasAnyOrder = await orderRepository.hasAnyOrders(business.id);
  if (!hasAnyOrder) {
    return (
      <WelcomePage isWhatsAppConnected={containerData?.status === "connected"} />
    );
  }

  const ordersLast30Days = await orderRepository.getOrderTotalPerDay(business.id, 30);
  if (ordersLast30Days.length === 0) {
    const [allOrders, ordersCountByDayOfWeek, contactCount] = await Promise.all([
      orderRepository.getAll(business.id, "all"),
      orderRepository.getOrdersCountByDayOfWeek(business.id),
      contactRepository.count(business.id),
    ]);

    const metrics = computeDormantMetrics(allOrders, ordersCountByDayOfWeek);
    const lastOrder = allOrders[0] ?? null;
    const daysSinceLastOrder = lastOrder
      ? differenceInDays(new Date(), new Date(lastOrder.created_at))
      : 0;

    const contactIds = Array.from(
      new Set(
        [metrics.topCustomerId].filter((id): id is number => id != null)
      )
    );
    const contactResults = await Promise.all(
      contactIds.map((id) => contactRepository.findById(business.id, id))
    );
    const contactsById = new Map(
      contactResults
        .filter((contact): contact is NonNullable<typeof contact> => contact !== null)
        .map((contact) => [contact.id, contact] as const)
    );

    return (
      <DormantDashboard
        businessName={business.name}
        contactCount={contactCount}
        whatsappConnected={containerData?.status === "connected"}
        daysSinceLastOrder={daysSinceLastOrder}
        lastOrder={
          lastOrder
            ? {
                totalAmount: Number(lastOrder.total_amount),
              }
            : null
        }
        lifetimeRevenue={metrics.lifetimeRevenue}
        lifetimeOrders={metrics.lifetimeOrders}
        topCustomerName={
          metrics.topCustomerId != null
            ? getContactName(contactsById.get(metrics.topCustomerId) ?? null)
            : null
        }
        topCustomerSpend={metrics.topCustomerSpend}
        bestDayIndex={metrics.bestDay?.dayIndex ?? null}
        bestDayCount={metrics.bestDay?.count ?? 0}
      />
    );
  }

  const orders = await orderRepository.getAll(business.id, "monthly");
  const plainOrders: IOrder[] = JSON.parse(JSON.stringify(orders));

  const orderTotalsPerDay = await orderRepository.getOrderTotalPerDay(business.id, 14);

  const totalRevenue = plainOrders.reduce((acc: number, order) => {
    return acc + (order.payment_status === 'paid' ? Number(order.total_amount) : 0);
  }, 0);

  const activeOrders = plainOrders.filter((order) => order.status === 'pending' || order.status === 'shipped').length;
  const totalOrdersValue = plainOrders.reduce((acc: number, order) => {
    return acc + Number(order.total_amount);
  }, 0);

  const ordersCountByDateInterval = await orderRepository.getProductOrdersByDateInterval(business.id, 14);
  const ordersCountByDayOfWeek = await orderRepository.getOrdersCountByDayOfWeek(business.id);
  const ordersToday = await orderRepository.getOrdersCountByDate(business.id, new Date());

  const outstandingOrders = plainOrders.filter(
    (order) => order.payment_status === 'unpaid' || order.payment_status === 'partial'
  );

  const outstandingPayments = await Promise.all(
    outstandingOrders.map(async (order) => {
      let contact = null;
      if (order.contact_id) {
        const foundContact = await contactRepository.findById(business.id, order.contact_id);
        contact = foundContact ? JSON.parse(JSON.stringify(foundContact)) : null;
      }
      return {
        ...order,
        contact,
      };
    })
  );

  let recentConversations: IChat[] = [];
  if (containerData && containerData.status === "connected") {
    try {
      const wappChatRepository = new GoWappChatRepository({ deviceId: String(business.id) });
      const chats = await wappChatRepository.list(0, 10);
      recentConversations = JSON.parse(JSON.stringify(chats));
    } catch (error) {
      console.error("Failed to fetch recent conversations:", error);
    }
  }


  const { data: profile } = await supabase
    .from('profiles')
    .select('name, last_name')
    .eq('user_id', user.id)
    .maybeSingle();

  const userName =
    [profile?.name, profile?.last_name].filter(Boolean).join(' ') ||
    (user.user_metadata?.display_name as string | undefined) ||
    user.email?.split('@')[0] ||
    '';

  return (
    <Content className="p-4 md:p-8 bg-gray-50/50 dark:bg-zinc-950/50 scroll-auto overflow-y-auto">
      <PageHeader />

      <Greeting userName={userName} business={business} />

      <div className="flex flex-col gap-8">
        {/* Rewarding Stats Section */}
        <BusinessSummary
          totalRevenue={totalRevenue}
          totalOrders={plainOrders.length}
          activeOrders={activeOrders}
          totalOrdersValue={totalOrdersValue}
          ordersToday={ordersToday}
        />

        {/* Bento Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Main Business Analysis - Spans 2 columns */}
          <BusinessAnalytics
            orderTotalsPerDay={orderTotalsPerDay}
            totalRevenue={totalRevenue}
            ordersCountByDateInterval={ordersCountByDateInterval}
            orders={plainOrders}
          />

          {/* Side "Pulse" Column - Interaction Hub */}
          <div className="space-y-6">
            <OutstandingPaymentsCard payments={outstandingPayments} />
            <ActionRequiredCard activeOrders={activeOrders} />

            <ConversationsCard chats={recentConversations} />
          </div>
        </div>
      </div>
    </Content>
  );
}
