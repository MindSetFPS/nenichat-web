import { Metadata } from "next/dist/lib/metadata/types/metadata-interface";

import BusinessSummary from "@/components/home/business-summary";
import Content from "@/components/layout/content";
import { BusinessAnalytics } from "@/components/home/business-analytics";
import { ConversationsCard } from "@/components/home/conversations-card";
import { CreateBusinessSection } from "@/components/forms/create-business-section";
import { DormantDashboard } from "@/components/home/dormant-dashboard";
import { ActionRequiredCard } from "@/components/home/action-required-card";
import { OutstandingPaymentsCard } from "@/components/home/outstanding-payments-card";
import Greeting from "@/components/home/greeting";
import { PageHeader } from "@/components/ui/page-header";
import { WelcomePage } from "@/components/home/welcome-page";
import { requireAuth } from "@/lib/auth";
import { getHomeDashboard } from "@/lib/home-dashboard";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getBusinessFromUser } from "@/lib/user-auth";

import { GoWappChatRepository } from "@nenichat/domain/Chats/infra/api";
import { SupabaseContactRepository } from "@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository";
import { SupabaseContainerRepository } from "@nenichat/domain/Containers/Infrastructure/Supabase/SupabaseContainerRepository";
import { SupabaseOrderRepository } from "@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository";

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Home',
}

export default async function Page() {
  const user = await requireAuth();
  const supabase = await createServerSupabaseClient();
  const { business } = await getBusinessFromUser(supabase);

  if (!business) {
    return (
      <Content className="p-4 scroll-auto overflow-y-auto">
        <PageHeader title="Bienvenido" />
        <CreateBusinessSection />
      </Content>
    );
  }

  const dashboard = await getHomeDashboard({
    business,
    orderRepository: new SupabaseOrderRepository(supabase),
    contactRepository: new SupabaseContactRepository(supabase),
    containerRepository: new SupabaseContainerRepository(supabase),
    chatRepository: new GoWappChatRepository({ deviceId: String(business.id) }),
  });

  if (dashboard.kind === 'no-orders') {
    return <WelcomePage isWhatsAppConnected={dashboard.whatsappConnected} />;
  }

  if (dashboard.kind === 'dormant') {
    return (
      <DormantDashboard
        businessName={business.name}
        contactCount={dashboard.contactCount}
        whatsappConnected={dashboard.whatsappConnected}
        daysSinceLastOrder={dashboard.daysSinceLastOrder}
        lastOrder={dashboard.lastOrder}
        lifetimeRevenue={dashboard.lifetimeRevenue}
        lifetimeOrders={dashboard.lifetimeOrders}
        topCustomerName={dashboard.topCustomerName}
        topCustomerSpend={dashboard.topCustomerSpend}
        bestDayIndex={dashboard.bestDayIndex}
        bestDayCount={dashboard.bestDayCount}
      />
    );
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
        <BusinessSummary
          totalRevenue={dashboard.totalRevenue}
          totalOrders={dashboard.orders.length}
          activeOrders={dashboard.activeOrders}
          totalOrdersValue={dashboard.totalOrdersValue}
          ordersToday={dashboard.ordersToday}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <BusinessAnalytics
            orderTotalsPerDay={dashboard.orderTotalsPerDay}
            totalRevenue={dashboard.totalRevenue}
            ordersCountByDateInterval={dashboard.ordersCountByDateInterval}
            orders={dashboard.orders}
          />

          <div className="space-y-6">
            <OutstandingPaymentsCard payments={dashboard.outstandingPayments} />
            <ActionRequiredCard activeOrders={dashboard.activeOrders} />
            <ConversationsCard chats={dashboard.recentConversations} />
          </div>
        </div>
      </div>
    </Content>
  );
}
