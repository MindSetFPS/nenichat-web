import { Card } from "@/components/ui/card";
import type { IOrder } from "@nenichat/domain/Orders/domain/IOrder";
import { RecentOrdersFeed } from "./recent-orders-feed";

interface LiveActivityCardProps {
    orders: IOrder[];
}

export function LiveActivityCard({ orders }: LiveActivityCardProps) {
    return (
        <Card className="shadow-none bg-white dark:bg-zinc-900/50 flex flex-col h-full max-h-100">
            <div className="p-6 pb-2">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    Actividad en Vivo
                </h3>
            </div>
            <div className="px-6 pb-6 overflow-y-auto flex-1 scrollbar-hide">
                <RecentOrdersFeed orders={orders} />
            </div>
        </Card>
    );
}
