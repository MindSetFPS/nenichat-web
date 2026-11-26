import { Card } from "@/components/ui/card";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
import type { IOrdersReport } from "@nenichat/domain/Orders/domain/IOrdersReport";
import { OrdersTotalValueChart } from "./orders-total-chart";
import { OrderProductChart } from "./product-orders-chart";
import { MonthlyGoalCard } from "./monthly-goal-card";
import { LiveActivityCard } from "./live-activity-card";

interface BusinessAnalyticsProps {
    orderTotalsPerDay: IOrdersReport[];
    totalRevenue: number;
    ordersCountByDateInterval: { date: string; quantity: number }[];
    orders: IOrder[];
}

export function BusinessAnalytics({
    orderTotalsPerDay,
    totalRevenue,
    ordersCountByDateInterval,
    orders,
}: BusinessAnalyticsProps) {
    return (
        <div className="lg:col-span-2 space-y-6">
            <Card className="shadow-none overflow-hidden bg-white dark:bg-zinc-900/50">
                <div className="p-6">
                    <OrdersTotalValueChart data={orderTotalsPerDay} />
                </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="shadow-none bg-white dark:bg-zinc-900/50 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-32 h-32 text-primary">
                            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                        </svg>
                    </div>
                    <div className="p-6">
                        <MonthlyGoalCard currentRevenue={Math.floor(totalRevenue)} goalRevenue={10000} />
                    </div>
                </Card>

                <OrderProductChart data={ordersCountByDateInterval} />

                <LiveActivityCard orders={orders} />
            </div>
        </div>
    );
}
