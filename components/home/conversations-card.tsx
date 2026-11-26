import { Card } from "@/components/ui/card";
import { MessageSquare } from "lucide-react";
import type { IChat } from "@nenichat/domain/Chats/domain/IChat";
import { RecentConversations } from "./recent-conversations";

interface ConversationsCardProps {
    chats: IChat[];
}

export function ConversationsCard({ chats }: ConversationsCardProps) {
    return (
        <Card className="shadow-none bg-white dark:bg-zinc-900/50">
            <div className="p-6 pb-0 mb-2">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    Conversaciones
                </h3>
                <p className="text-sm text-muted-foreground">Últimos mensajes de clientes</p>
            </div>

            <div className="p-6 pt-2">
                <RecentConversations chats={chats} />
            </div>
        </Card>
    );
}
