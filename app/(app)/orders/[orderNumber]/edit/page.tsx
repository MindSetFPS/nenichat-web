import { notFound } from "next/navigation";
import { BackButton } from "@/components/ui/back-button";
import { SupabaseOrderRepository } from "@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository";
import { SupabaseContactRepository } from "@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository";
import { EditOrderForm } from "@/components/forms/edit-order-form";
import { PageHeader } from "@/components/ui/page-header";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getBusinessFromUser } from "@/lib/user-auth";
import type { IOrderItemWithProduct } from "@nenichat/domain/Orders/domain/IOrderItemWithProduct";

export const dynamic = 'force-dynamic';

interface EditOrderPageProps {
    params: Promise<{ orderNumber: string }>;
}

export default async function EditOrderPage({ params }: EditOrderPageProps) {
    const { orderNumber } = await params;
    const orderNum = parseInt(orderNumber);

    if (isNaN(orderNum)) notFound();

    const supabase = await createServerSupabaseClient();
    const { business, error: authError } = await getBusinessFromUser(supabase);

    if (authError || !business) {
        return <div>No autorizado</div>;
    }

    const orderRepository = new SupabaseOrderRepository(supabase);
    const contactRepository = new SupabaseContactRepository(supabase);

    // Fetch order
    const order = await orderRepository.getByOrderNumber(business.id, orderNum);
    if (!order) notFound();

    // Fetch order items with product info
    const items = await orderRepository.getItems(business.id, order.id);

    // Fetch all contacts for selection
    const contacts = await contactRepository.list(business.id, 0, 100);

    // Fetch the contact associated with this order
    let contact = null;
    if (order.contact_id) {
        contact = await contactRepository.findById(business.id, Number(order.contact_id));
    }

    // Serialize for client component
    const plainContacts = JSON.parse(JSON.stringify(contacts));
    const plainOrder = JSON.parse(JSON.stringify(order));
    const plainItems = JSON.parse(JSON.stringify(items));
    const plainContact = contact ? JSON.parse(JSON.stringify(contact)) : null;

    // Transform items to match CreateOrderForm's expected format
    const transformedItems = plainItems.map((item: IOrderItemWithProduct) => ({
        productId: item.product_id?.toString() || null,
        quantity: item.quantity,
        unitPrice: item.unit_price,
    }));

    return (
        <>
            <PageHeader
                title={`Editar Orden #${order.order_number}`}
                leftContent={<BackButton className="md:hidden" />}
            />
            <div className="mt-4 overflow-y-auto pb-4">
                <EditOrderForm
                    contacts={plainContacts}
                    contact={plainContact}
                    orderId={order.id}
                    initialData={{
                        status: plainOrder.status,
                        paymentMethod: plainOrder.payment_method,
                        amountPaid: plainOrder.amount_paid,
                        paymentStatus: plainOrder.payment_status,
                        notes: plainOrder.notes,
                        shippingAddress: plainOrder.shipping_address,
                        shippingCost: plainOrder.shipping_cost,
                        items: transformedItems,
                        contactId: order.contact_id ? String(order.contact_id) : "",
                    }}
                />
            </div>
        </>
    );
}
