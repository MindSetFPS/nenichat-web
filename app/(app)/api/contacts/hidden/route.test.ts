/**
 * TESTS FOR: GET /api/contacts/hidden   (next to this file: ./route.ts)
 *
 * HOW TO RUN
 *   npm test -- contacts/hidden
 *
 * The route needs a Supabase connection, the logged-in user and the contact
 * repository. All three are replaced with fakes, so no real service is used.
 */

import { NextRequest } from 'next/server';
import { GET } from './route';

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { SupabaseContactRepository } from '@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository';

jest.mock('@/lib/supabase/server', () => ({
    createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/user-auth', () => ({
    getBusinessFromUser: jest.fn(),
}));

jest.mock('@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository', () => ({
    SupabaseContactRepository: jest.fn(),
}));

const mockCreateServerSupabaseClient = createServerSupabaseClient as jest.MockedFunction<typeof createServerSupabaseClient>;
const mockGetBusinessFromUser = getBusinessFromUser as jest.MockedFunction<typeof getBusinessFromUser>;
const MockSupabaseContactRepository = SupabaseContactRepository as unknown as jest.Mock;

const mockGetHiddenContacts = jest.fn();

const hiddenContact = {
    id: 9,
    business_id: 42,
    phone_number: '5215555555555',
    lid: null,
    username: null,
    pushname: null,
    contact_name: 'Hidden person',
    is_user: false,
    is_hidden: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
};

function hiddenRequest(query = '') {
    return new NextRequest(`http://localhost/api/contacts/hidden${query}`);
}

function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

describe('GET /api/contacts/hidden', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);
        MockSupabaseContactRepository.mockImplementation(() => ({
            getHiddenContacts: mockGetHiddenContacts,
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

        const response = await GET(hiddenRequest());

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('returns hidden contacts scoped to the logged-in business', async () => {
        loggedInAs(42);
        mockGetHiddenContacts.mockResolvedValue([hiddenContact]);

        const response = await GET(hiddenRequest());

        expect(response.status).toBe(200);
        expect(mockGetHiddenContacts).toHaveBeenCalledWith(42, 0, 10);
        expect(await response.json()).toEqual([hiddenContact]);
    });

    it('passes offset and limit from the query string to the repository', async () => {
        loggedInAs(42);
        mockGetHiddenContacts.mockResolvedValue([]);

        const response = await GET(hiddenRequest('?offset=20&limit=5'));

        expect(response.status).toBe(200);
        expect(mockGetHiddenContacts).toHaveBeenCalledWith(42, 20, 5);
    });

    it('drops rows without a database id', async () => {
        loggedInAs(42);
        mockGetHiddenContacts.mockResolvedValue([hiddenContact, { ...hiddenContact, id: null }]);

        const response = await GET(hiddenRequest());

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual([hiddenContact]);
    });

    it('returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);
        mockGetHiddenContacts.mockRejectedValue(new Error('connection refused'));

        const response = await GET(hiddenRequest());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to fetch hidden contacts',
            details: 'connection refused',
        });
    });
});
