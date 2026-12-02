"use client";

import { motion } from "motion/react";
import {
    ArrowRight,
    CalendarDays,
    Crown,
    DollarSign,
    MessageSquare,
    Send,
    ShoppingBag,
    Users,
} from "lucide-react";
import Link from "next/link";
import Content from "@/components/layout/content";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";

const DAY_NAMES = [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
    "Domingo",
];

interface DormantDashboardProps {
    businessName: string;
    contactCount: number;
    whatsappConnected: boolean;
    daysSinceLastOrder: number;
    lastOrder: {
        totalAmount: number;
    } | null;
    lifetimeRevenue: number;
    lifetimeOrders: number;
    topCustomerName: string | null;
    topCustomerSpend: number;
    bestDayIndex: number | null;
    bestDayCount: number;
}

function formatMoney(amount: number): string {
    return `$${amount.toLocaleString("es-MX", { maximumFractionDigits: 2 })}`;
}

function HighlightCard({
    icon,
    label,
    value,
    hint,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
    hint: string;
}) {
    return (
        <Card className="shadow-none bg-white dark:bg-zinc-900/50">
            <div className="p-5">
                <div className="mb-3 inline-flex rounded-lg bg-primary/10 p-2 text-primary">
                    {icon}
                </div>
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <p className="mt-1 truncate text-xl font-bold tracking-tight">{value}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground opacity-70">{hint}</p>
            </div>
        </Card>
    );
}

export function DormantDashboard({
    businessName,
    contactCount,
    whatsappConnected,
    daysSinceLastOrder,
    lastOrder,
    lifetimeRevenue,
    lifetimeOrders,
    topCustomerName,
    topCustomerSpend,
    bestDayIndex,
    bestDayCount,
}: DormantDashboardProps) {
    const actions = [
        {
            href: "/orders/new",
            icon: <ShoppingBag className="h-6 w-6 text-blue-600 dark:text-blue-400" />,
            iconBg: "bg-blue-500/10",
            title: "Registra un pedido",
            description: "Anota una venta y vuelve a activar tu historial.",
        },
        contactCount > 0
            ? {
                  href: "/campaigns",
                  icon: <Send className="h-6 w-6 text-purple-600 dark:text-purple-400" />,
                  iconBg: "bg-purple-500/10",
                  title: `Envía una campaña a ${contactCount} ${contactCount === 1 ? "contacto" : "contactos"}`,
                  description: "Reactiva a tus clientes con un mensaje masivo.",
              }
            : {
                  href: "/contacts",
                  icon: <Users className="h-6 w-6 text-purple-600 dark:text-purple-400" />,
                  iconBg: "bg-purple-500/10",
                  title: "Agrega a tus clientes",
                  description: "Crea tus contactos para poder venderles después.",
              },
        whatsappConnected
            ? {
                  href: "/chats",
                  icon: <MessageSquare className="h-6 w-6 text-green-600 dark:text-green-400" />,
                  iconBg: "bg-green-500/10",
                  title: "Revisa tus conversaciones",
                  description: "Responde a tus clientes y conviértelos en pedidos.",
              }
            : {
                  href: "/wapp",
                  icon: <MessageSquare className="h-6 w-6 text-green-600 dark:text-green-400" />,
                  iconBg: "bg-green-500/10",
                  title: "Enlaza WhatsApp",
                  description: "Conecta tu cuenta para recibir pedidos por chat.",
              },
    ];

    const container = {
        hidden: { opacity: 0 },
        show: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
    };
    const item = {
        hidden: { y: 16, opacity: 0 },
        show: { y: 0, opacity: 1 },
    };

    const bestDayName =
        bestDayIndex != null ? DAY_NAMES[bestDayIndex - 1] ?? null : null;

    return (
        <Content className="p-4 scroll-auto overflow-y-auto">
            <PageHeader />

            <motion.div
                variants={container}
                initial="hidden"
                animate="show"
                className="mt-4 space-y-6"
            >
                <motion.div
                    variants={item}
                    className="relative overflow-hidden rounded-3xl border border-border/60 bg-white p-6 shadow-sm dark:bg-zinc-900/50"
                >
                    <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-purple-500/10 blur-3xl" />

                    <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                        <div className="max-w-xl">
                            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                                Es momento de reactivar {businessName}
                            </h1>
                            <p className="mt-2 text-muted-foreground">
                                {lastOrder
                                    ? `Tu último pedido fue de ${formatMoney(lastOrder.totalAmount)} hace ${daysSinceLastOrder} ${daysSinceLastOrder === 1 ? "día" : "días"}.`
                                    : "No registramos pedidos en los últimos 30 días."}
                            </p>
                        </div>

                        <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
                            <Link
                                href="/orders/new"
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                            >
                                Registrar venta
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link
                                href="/orders"
                                className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-muted"
                            >
                                Ver historial
                            </Link>
                        </div>
                    </div>
                </motion.div>

                <motion.section variants={item} className="space-y-4">
                    <div>
                        <h2 className="text-xl font-bold tracking-tight">Reactiva tus ventas</h2>
                        <p className="text-sm text-muted-foreground">
                            Acciones recomendadas según tu cuenta.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        {actions.map((action) => (
                            <Link key={action.href} href={action.href} className="group">
                                <Card className="h-full shadow-none bg-white dark:bg-zinc-900/50 transition-all hover:border-primary/20 hover:shadow-md">
                                    <div className="flex h-full flex-col p-6">
                                        <div className="mb-4 flex items-start justify-between">
                                            <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${action.iconBg} transition-transform group-hover:scale-110`}>
                                                {action.icon}
                                            </div>
                                            <ArrowRight className="h-5 w-5 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
                                        </div>
                                        <h3 className="text-base font-semibold transition-colors group-hover:text-primary">
                                            {action.title}
                                        </h3>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {action.description}
                                        </p>
                                    </div>
                                </Card>
                            </Link>
                        ))}
                    </div>
                </motion.section>

                <motion.section variants={item} className="space-y-4">
                    <div>
                        <h2 className="text-xl font-bold tracking-tight">Tus numeros</h2>
                        <p className="text-sm text-muted-foreground">
                            Un resumen histórico mientras vuelven las ventas.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <HighlightCard
                            icon={<DollarSign className="h-5 w-5" />}
                            label="Ingresos históricos"
                            value={formatMoney(lifetimeRevenue)}
                            hint="Pedidos pagados"
                        />
                        <HighlightCard
                            icon={<ShoppingBag className="h-5 w-5" />}
                            label="Pedidos históricos"
                            value={lifetimeOrders.toLocaleString("es-MX")}
                            hint="Sin contar cancelados"
                        />
                        <HighlightCard
                            icon={<Crown className="h-5 w-5" />}
                            label="Mejor cliente"
                            value={topCustomerName ?? "—"}
                            hint={topCustomerSpend > 0 ? `${formatMoney(topCustomerSpend)} en compras` : "Sin datos"}
                        />
                        <HighlightCard
                            icon={<CalendarDays className="h-5 w-5" />}
                            label="Mejor día"
                            value={bestDayName ?? "—"}
                            hint={bestDayCount > 0 ? `${bestDayCount} ${bestDayCount === 1 ? "pedido" : "pedidos"}` : "Sin datos"}
                        />
                    </div>
                </motion.section>
            </motion.div>
        </Content>
    );
}
