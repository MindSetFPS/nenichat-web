/**
 * TESTS FOR: GET /api/analytics/profitability   (the file next to this one: ./route.ts)
 *
 * SCOPE: only the catch block, i.e. the `getErrorMessage(error)` path that fills
 * the 500 response's `details` field. The happy path and the auth path are not
 * tested here.
 *
 * HOW TO RUN
 *   npm test -- profitability
 *
 * THE BIG IDEA
 *   The route's catch block is:
 *
 *     catch (error) {
 *       return NextResponse.json(
 *         { error: 'Failed to calculate profitability', details: getErrorMessage(error) },
 *         { status: 500 }
 *       );
 *     }
 *
 *   So the only thing under test is: "when something throws, does `details`
 *   hold the human-readable message?" We throw several kinds of values at the
 *   route (an Error, a string, a plain object, a Supabase error) and check the
 *   answer. getErrorMessage itself is NOT mocked — the real helper runs, which
 *   is the point: these tests prove the route actually wires it up.
 */

import { NextRequest } from 'next/server';
import { GET } from './route';

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { SupabaseExpenseRepository } from '@nenichat/domain/Expenses/infra/persistance/SupabaseExpenseRepository';

// Fake the Supabase connection, the session lookup and the expense repository.
// None of these should ever contact a real service inside a unit test.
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

// The three repository calls the route makes. Any of them can be told to throw.
const mockGetTotalByDateRange = jest.fn();
const mockGetTotalByCategory = jest.fn();
const mockGetDailyTotals = jest.fn();

/**
 * The route awaits a chain:
 *   supabase.from('orders').select(...).eq(...).eq(...).gte(...).lte(...)
 * and destructures `{ data, error }` from the last call. Every link returns
 * the same builder object, which carries the final data/error — exactly the
 * shape Supabase's query builder has once awaited.
 */
interface OrdersQuery {
    data: unknown;
    error: unknown;
    select: () => OrdersQuery;
    eq: () => OrdersQuery;
    gte: () => OrdersQuery;
    lte: () => OrdersQuery;
}

function ordersQuery(result: { data: unknown; error: unknown }): OrdersQuery {
    const chain: OrdersQuery = {
        data: result.data,
        error: result.error,
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        lte: () => chain,
    };
    return chain;
}

function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

function profitabilityRequest(query = '') {
    return new NextRequest(`http://localhost/api/analytics/profitability${query}`);
}

describe('GET /api/analytics/profitability — getErrorMessage() in the catch block', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();

        // The route logs the error before answering; silence it so a passing
        // run does not look like it failed.
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        // Logged in, and Supabase answers with no rows and no error.
        loggedInAs(42);
        mockCreateServerSupabaseClient.mockResolvedValue({
            from: jest.fn(() => ordersQuery({ data: [], error: null })),
        } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);

        // Repository defaults: everything succeeds unless a test says otherwise.
        MockSupabaseExpenseRepository.mockImplementation(() => ({
            getTotalByDateRange: mockGetTotalByDateRange,
            getTotalByCategory: mockGetTotalByCategory,
            getDailyTotals: mockGetDailyTotals,
        }) as never);
        mockGetTotalByDateRange.mockResolvedValue(0);
        mockGetTotalByCategory.mockResolvedValue([]);
        mockGetDailyTotals.mockResolvedValue([]);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('uses the .message of a thrown Error', async () => {
        mockGetTotalByDateRange.mockRejectedValue(new Error('connection refused'));

        const response = await GET(profitabilityRequest());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to calculate profitability',
            details: 'connection refused',
        });
    });

    it('stringifies a thrown string as-is', async () => {
        mockGetTotalByDateRange.mockRejectedValue('database went away');

        const response = await GET(profitabilityRequest());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to calculate profitability',
            details: 'database went away',
        });
    });

    it('stringifies a thrown plain object instead of crashing', async () => {
        mockGetTotalByDateRange.mockRejectedValue({ code: 'XX000' });

        const response = await GET(profitabilityRequest());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to calculate profitability',
            details: '[object Object]',
        });
    });

    it('surfaces the Supabase query error message when the orders query fails', async () => {
        mockCreateServerSupabaseClient.mockResolvedValue({
            from: jest.fn(() => ordersQuery({ data: null, error: new Error('orders query failed') })),
        } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);

        const response = await GET(profitabilityRequest());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to calculate profitability',
            details: 'orders query failed',
        });
    });
});
