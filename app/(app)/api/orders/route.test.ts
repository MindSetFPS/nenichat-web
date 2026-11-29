/**
 * TESTS FOR: GET /api/orders        (the file next to this one: ./route.ts)
 *
 * HOW TO RUN
 *   npm test                     -> runs every test file in the repo
 *   npm test -- orders           -> runs only files whose path contains "orders"
 *   npm test -- --watch          -> re-runs automatically when you save a file
 *
 * THE BIG IDEA
 *   The route is a normal function. We import it, call it with a fake request,
 *   and check what it returns. Nothing is started: no Next.js server, no port,
 *   no browser, no real database.
 *
 *   The route needs three outside things: a Supabase connection, the logged-in
 *   user, and the repository that talks to the database. We replace all three
 *   with fakes ("mocks") so the test is fast and repeatable, and so we control
 *   exactly what the database "answers".
 *
 *   Read each test as: ARRANGE (prepare the fakes) -> ACT (call the route)
 *   -> ASSERT (check the result).
 */

// This is the real code we are testing. `GET` is the function exported by route.ts.
import { NextRequest } from 'next/server';
import { GET } from './route';

// These are the real modules the route uses. They are imported ONLY so we can
// grab references to their mocked versions further down and control them.
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { SupabaseOrderRepository } from '@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository';

/**
 * jest.mock replaces a real module with a fake one for this test file only.
 *
 * Jest automatically moves ("hoists") every jest.mock call to the very top,
 * before the imports above run. That is why the factory returns an object with
 * the same shape as the real module: anything the route imports from it must
 * exist here.
 *
 * jest.fn() creates a fake function that:
 *   - does nothing by default,
 *   - REMEMBERS every call and every argument (so we can assert on them),
 *   - can be told what to return with mockResolvedValue / mockReturnValue.
 */

// Fake Supabase connection. The route only passes it to the repository,
// so an empty object is enough.
jest.mock('@/lib/supabase/server', () => ({
    createServerSupabaseClient: jest.fn(),
}));

// Fake authentication. Each test decides who is (or is not) logged in.
jest.mock('@/lib/user-auth', () => ({
    getBusinessFromUser: jest.fn(),
}));

// Fake repository. In the real app this class runs SQL; here we replace the
// whole class with a fake constructor so no database is ever contacted.
jest.mock('@nenichat/domain/Orders/infra/persistance/SupabaseOrderRepository', () => ({
    SupabaseOrderRepository: jest.fn(),
}));

// A fake `getAll` method. Each test tells it what to return or to throw.
const mockGetAll = jest.fn();

/**
 * The imports above are typed as the REAL functions/classes, but at runtime
 * they are jest.fn() fakes. These casts only exist to satisfy TypeScript so
 * that typing mockResolvedValue / mockImplementation is allowed.
 */
const mockCreateServerSupabaseClient = createServerSupabaseClient as jest.MockedFunction<typeof createServerSupabaseClient>;
const mockGetBusinessFromUser = getBusinessFromUser as jest.MockedFunction<typeof getBusinessFromUser>;
const MockSupabaseOrderRepository = SupabaseOrderRepository as unknown as jest.Mock;

/**
 * Helper: builds the request the route receives.
 * In a real app Next.js builds this from an HTTP request. Here we build it
 * directly, which is why we can test a URL like "?period=nonsense" in one line.
 */
function ordersRequest(query = '') {
    return new NextRequest(`http://localhost/api/orders${query}`);
}

/**
 * Helper: makes the fake auth report "this user is logged in and owns
 * business #<businessId>". Used by every test that needs a valid session.
 */
function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

/**
 * describe groups related tests and gives them a readable name in the output.
 * it(...) is one individual test (also written as test(...)).
 * Jest has no global setup here other than the config file.
 */
describe('GET /api/orders', () => {
    /**
     * beforeEach runs before EVERY `it` below.
     * It resets the fakes so one test cannot leak state into the next one.
     */
    beforeEach(() => {
        // Forget calls and return values from previous tests.
        jest.clearAllMocks();

        // The route does `await createServerSupabaseClient()`, so the fake must
        // resolve to an object. The route never uses it directly.
        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);

        // When the route runs `new SupabaseOrderRepository(supabase)`, give it a
        // fake object whose getAll() is our shared mockGetAll.
        MockSupabaseOrderRepository.mockImplementation(() => ({ getAll: mockGetAll }) as never);
    });

    it('rejects the request when nobody is logged in', async () => {
        // ARRANGE: pretend there is no session. This is the same shape the real
        // getBusinessFromUser returns when Supabase has no user.
        mockGetBusinessFromUser.mockResolvedValue({
            user: null,
            business: null,
            error: 'Unauthorized',
        } as Awaited<ReturnType<typeof getBusinessFromUser>>);

        // ACT: call the route exactly as Next.js would.
        const response = await GET(ordersRequest());

        // ASSERT: 401 = "not authorized".
        // toBe is strict equality; use it for numbers, strings, booleans.
        expect(response.status).toBe(401);

        // toEqual compares the whole object/array by value (not by reference).
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('returns only the orders that belong to the logged-in business', async () => {
        // ARRANGE: logged in as business 42, and the "database" has one order.
        loggedInAs(42);
        mockGetAll.mockResolvedValue([{ id: 'order-1' }]);

        // ACT: request the orders for the "today" period.
        const response = await GET(ordersRequest('?period=today'));

        // ASSERT: the HTTP response.
        expect(response.status).toBe(200);

        // ASSERT the most important line in this file: the repository received
        // business #42 (the tenant filter). If someone removes business.id from
        // the query, this test fails and tenant data can no longer leak silently.
        expect(mockGetAll).toHaveBeenCalledWith(42, 'today');

        // ASSERT: the body is passed through unchanged.
        expect(await response.json()).toEqual([{ id: 'order-1' }]);
    });

    it('uses "all" when the period is missing or unknown', async () => {
        loggedInAs(42);
        mockGetAll.mockResolvedValue([]);

        // ACT twice: once without a period, once with an invalid one.
        await GET(ordersRequest());
        await GET(ordersRequest('?period=nonsense'));

        // ASSERT: both calls sent "all" to the repository.
        expect(mockGetAll).toHaveBeenCalledWith(42, 'all');

        // toHaveBeenCalledTimes(2) proves the route was called twice above.
        expect(mockGetAll).toHaveBeenCalledTimes(2);
    });

    it('returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);

        // ARRANGE: the fake database throws, like a dropped connection would.
        mockGetAll.mockRejectedValue(new Error('connection refused'));

        // The route logs the error before answering; silence it so a passing
        // run does not look like it failed.
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        try {
            const response = await GET(ordersRequest());

            // ASSERT: the route catches the error and answers 500, rather than
            // letting the whole request crash.
            expect(response.status).toBe(500);
            expect(await response.json()).toEqual({ error: 'Failed to fetch orders' });
        } finally {
            errorSpy.mockRestore();
        }
    });
});
