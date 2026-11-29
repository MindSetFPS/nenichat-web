/**
 * TESTS FOR: GET / PUT / DELETE /api/expenses/[id]   (next to this file: ./route.ts)
 *
 * HOW TO RUN
 *   npm test -- expenses
 *
 * The route needs a Supabase connection, the logged-in user and the expense
 * repository. All three are replaced with fakes, so no real service is used.
 */

import { NextRequest } from 'next/server';
import { GET, PUT, DELETE } from './route';

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { SupabaseExpenseRepository } from '@nenichat/domain/Expenses/infra/persistance/SupabaseExpenseRepository';

jest.mock('@/lib/supabase/server', () => ({
    createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/user-auth', () => ({
    getBusinessFromUser: jest.fn(),
}));

jest.mock('@nenichat/domain/Expenses/infra/persistance/SupabaseExpenseRepository', () => ({
    SupabaseExpenseRepository: jest.fn(),
}));

const mockCreateServerSupabaseClient = createServerSupabaseClient as jest.MockedFunction<typeof createServerSupabaseClient>;
const mockGetBusinessFromUser = getBusinessFromUser as jest.MockedFunction<typeof getBusinessFromUser>;
const MockSupabaseExpenseRepository = SupabaseExpenseRepository as unknown as jest.Mock;

const mockGetById = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();

const expense = {
    id: 7,
    business_id: 42,
    category_id: 1,
    amount: 19.99,
    description: 'Cleaning supplies',
    vendor: null,
    payment_method: null,
    receipt_url: null,
    notes: null,
    expense_date: '2026-01-01T00:00:00.000Z',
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

describe('/api/expenses/[id]', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);
        MockSupabaseExpenseRepository.mockImplementation(() => ({
            getById: mockGetById,
            update: mockUpdate,
            delete: mockDelete,
        }) as never);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('rejects the request when nobody is logged in', async () => {
        mockGetBusinessFromUser.mockResolvedValue({
            user: null,
            business: null,
            error: 'Unauthorized',
        } as Awaited<ReturnType<typeof getBusinessFromUser>>);

        const response = await GET(new NextRequest('http://localhost/api/expenses/7'), params());

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('GET returns the expense scoped to the logged-in business', async () => {
        loggedInAs(42);
        mockGetById.mockResolvedValue(expense);

        const response = await GET(new NextRequest('http://localhost/api/expenses/7'), params());

        expect(response.status).toBe(200);
        expect(mockGetById).toHaveBeenCalledWith(42, 7);
        expect(await response.json()).toEqual(expense);
    });

    it('GET returns 404 when the expense does not exist', async () => {
        loggedInAs(42);
        mockGetById.mockResolvedValue(null);

        const response = await GET(new NextRequest('http://localhost/api/expenses/999'), params('999'));

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Expense not found' });
    });

    it('PUT updates only the provided fields', async () => {
        loggedInAs(42);
        mockUpdate.mockResolvedValue(expense);

        const request = new NextRequest('http://localhost/api/expenses/7', {
            method: 'PUT',
            body: JSON.stringify({ amount: '19.99', description: 'Cleaning supplies' }),
        });

        const response = await PUT(request, params());

        expect(response.status).toBe(200);
        expect(mockUpdate).toHaveBeenCalledWith(42, 7, {
            amount: 19.99,
            description: 'Cleaning supplies',
        });
        expect(await response.json()).toEqual(expense);
    });

    it('DELETE reports success', async () => {
        loggedInAs(42);
        mockDelete.mockResolvedValue(true);

        const response = await DELETE(new NextRequest('http://localhost/api/expenses/7', { method: 'DELETE' }), params());

        expect(response.status).toBe(200);
        expect(mockDelete).toHaveBeenCalledWith(42, 7);
        expect(await response.json()).toEqual({ success: true });
    });

    it('DELETE returns 404 when the expense does not exist', async () => {
        loggedInAs(42);
        mockDelete.mockResolvedValue(false);

        const response = await DELETE(new NextRequest('http://localhost/api/expenses/999', { method: 'DELETE' }), params('999'));

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Expense not found' });
    });
});
