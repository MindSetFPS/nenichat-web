/**
 * TESTS FOR: PUT / DELETE /api/orders/[id]   (next to this file: ./route.ts)
 *
 * HOW TO RUN
 *   npm test -- orders
 *
 * The route needs a Supabase connection, the logged-in user and the order
 * repository. All three are replaced with fakes, so no real service is used.
 */

import { NextRequest } from 'next/server';
import { PUT, DELETE } from './route';

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { SupabaseOrderRepository } from '@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository';

jest.mock('@/lib/supabase/server', () => ({
    createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/user-auth', () => ({
    getBusinessFromUser: jest.fn(),
}));

jest.mock('@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository', () => ({
    SupabaseOrderRepository: jest.fn(),
}));

const mockCreateServerSupabaseClient = createServerSupabaseClient as jest.MockedFunction<typeof createServerSupabaseClient>;
const mockGetBusinessFromUser = getBusinessFromUser as jest.MockedFunction<typeof getBusinessFromUser>;
const MockSupabaseOrderRepository = SupabaseOrderRepository as unknown as jest.Mock;

const mockUpdate = jest.fn();
const mockDelete = jest.fn();

const order = {
    id: 7,
    business_id: 42,
    order_number: 1001,
    contact_id: 3,
    total_amount: 100,
    shipping_cost: 0,
    shipping_address: null,
    status: 'pending',
    payment_method: 'cash',
    amount_paid: 0,
    refunded_amount: 0,
    payment_status: 'unpaid',
    notes: null,
    completed_at: null,
    cancelled_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
};

function params(id = '7') {
    return { params: Promise.resolve({ id }) };
}

function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

function putRequest(body: unknown) {
    return new NextRequest('http://localhost/api/orders/7', {
        method: 'PUT',
        body: JSON.stringify(body),
    });
}

describe('/api/orders/[id]', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);
        MockSupabaseOrderRepository.mockImplementation(() => ({
            update: mockUpdate,
            delete: mockDelete,
        }) as never);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('rejects an invalid id before touching auth or the database', async () => {
        const response = await PUT(putRequest({ status: 'shipped' }), params('not-a-number'));

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid order ID' });
        expect(mockGetBusinessFromUser).not.toHaveBeenCalled();
        expect(MockSupabaseOrderRepository).not.toHaveBeenCalled();
    });

    it('rejects the request when nobody is logged in', async () => {
        mockGetBusinessFromUser.mockResolvedValue({
            user: null,
            business: null,
            error: 'Unauthorized',
        } as Awaited<ReturnType<typeof getBusinessFromUser>>);

        const response = await PUT(putRequest({ status: 'shipped' }), params());

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('PUT forwards only the allowed fields, scoped to the business', async () => {
        loggedInAs(42);
        mockUpdate.mockResolvedValue(order);

        const response = await PUT(
            putRequest({ status: 'shipped', notes: 'ring twice', business_id: 999, id: 123 }),
            params(),
        );

        expect(response.status).toBe(200);
        expect(mockUpdate).toHaveBeenCalledWith(42, 7, { status: 'shipped', notes: 'ring twice' }, undefined);
        expect(await response.json()).toEqual({ message: 'Order updated successfully', order });
    });

    it('PUT sets amount_paid to total_amount when the order is marked paid', async () => {
        loggedInAs(42);
        mockUpdate.mockResolvedValue(order);

        await PUT(putRequest({ payment_status: 'paid', total_amount: 100 }), params());

        expect(mockUpdate).toHaveBeenCalledWith(
            42,
            7,
            { payment_status: 'paid', total_amount: 100, amount_paid: 100 },
            undefined,
        );
    });

    it('PUT passes items through to the repository', async () => {
        loggedInAs(42);
        mockUpdate.mockResolvedValue(order);
        const items = [{ productId: 'p-1', quantity: 2, unitPrice: 10 }];

        await PUT(putRequest({ status: 'processing', items }), params());

        expect(mockUpdate).toHaveBeenCalledWith(42, 7, { status: 'processing' }, items);
    });

    it('PUT returns 404 when the order does not exist', async () => {
        loggedInAs(42);
        mockUpdate.mockResolvedValue(null);

        const response = await PUT(putRequest({ status: 'shipped' }), params());

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Order not found' });
    });

    it('PUT returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);
        mockUpdate.mockRejectedValue(new Error('connection refused'));

        const response = await PUT(putRequest({ status: 'shipped' }), params());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'Failed to update order' });
    });

    it('DELETE removes the order scoped to the business', async () => {
        loggedInAs(42);
        mockDelete.mockResolvedValue(true);

        const response = await DELETE(new NextRequest('http://localhost/api/orders/7', { method: 'DELETE' }), params());

        expect(response.status).toBe(200);
        expect(mockDelete).toHaveBeenCalledWith(42, 7);
        expect(await response.json()).toEqual({ message: 'Order deleted successfully' });
    });

    it('DELETE returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);
        mockDelete.mockRejectedValue(new Error('connection refused'));

        const response = await DELETE(new NextRequest('http://localhost/api/orders/7', { method: 'DELETE' }), params());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'Failed to delete order' });
    });
});
