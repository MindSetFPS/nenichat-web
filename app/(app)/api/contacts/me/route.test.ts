/**
 * TESTS FOR: GET / POST /api/contacts/me   (next to this file: ./route.ts)
 *
 * HOW TO RUN
 *   npm test -- contacts/me
 *
 * The route needs a Supabase connection, the logged-in user and the contact
 * repository. All three are replaced with fakes, so no real service is used.
 */

import { NextRequest } from 'next/server';
import { GET, POST } from './route';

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

const mockFindMe = jest.fn();
const mockFindByPhoneNumber = jest.fn();
const mockSetMe = jest.fn();

const contact = {
    id: 5,
    business_id: 42,
    phone_number: '5215555555555',
    lid: null,
    username: null,
    pushname: null,
    contact_name: 'Owner',
    is_user: true,
    is_hidden: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
};

function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

function postRequest(body: unknown) {
    return new NextRequest('http://localhost/api/contacts/me', {
        method: 'POST',
        body: JSON.stringify(body),
    });
}

describe('/api/contacts/me', () => {
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        jest.clearAllMocks();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);
        MockSupabaseContactRepository.mockImplementation(() => ({
            findMe: mockFindMe,
            findByPhoneNumber: mockFindByPhoneNumber,
            setMe: mockSetMe,
        }) as never);
    });

    afterEach(() => {
        errorSpy.mockRestore();
    });

    it('GET rejects the request when nobody is logged in', async () => {
        mockGetBusinessFromUser.mockResolvedValue({
            user: null,
            business: null,
            error: 'Unauthorized',
        } as Awaited<ReturnType<typeof getBusinessFromUser>>);

        const response = await GET();

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('GET returns the owner contact scoped to the logged-in business', async () => {
        loggedInAs(42);
        mockFindMe.mockResolvedValue(contact);

        const response = await GET();

        expect(response.status).toBe(200);
        expect(mockFindMe).toHaveBeenCalledWith(42);
        expect(await response.json()).toEqual(contact);
    });

    it('GET returns null when no owner contact is set', async () => {
        loggedInAs(42);
        mockFindMe.mockResolvedValue(null);

        const response = await GET();

        expect(response.status).toBe(200);
        expect(await response.json()).toBeNull();
    });

    it('GET returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);
        mockFindMe.mockRejectedValue(new Error('connection refused'));

        const response = await GET();

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to fetch contact',
            details: 'connection refused',
        });
    });

    it('POST rejects the request when nobody is logged in', async () => {
        mockGetBusinessFromUser.mockResolvedValue({
            user: null,
            business: null,
            error: 'Unauthorized',
        } as Awaited<ReturnType<typeof getBusinessFromUser>>);

        const response = await POST(postRequest({ phoneNumber: '5215555555555' }));

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
    });

    it('POST returns 400 when phoneNumber is missing', async () => {
        loggedInAs(42);

        const response = await POST(postRequest({}));

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'phoneNumber is required' });
        expect(mockFindByPhoneNumber).not.toHaveBeenCalled();
    });

    it('POST marks the matching contact as the business user', async () => {
        loggedInAs(42);
        mockFindByPhoneNumber.mockResolvedValue(contact);
        mockSetMe.mockResolvedValue(contact);

        const response = await POST(postRequest({ phoneNumber: '5215555555555' }));

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true });
        expect(mockFindByPhoneNumber).toHaveBeenCalledWith(42, '5215555555555');
        expect(mockSetMe).toHaveBeenCalledWith(42, contact.id);
    });

    it('POST returns 404 when the contact does not exist', async () => {
        loggedInAs(42);
        mockFindByPhoneNumber.mockResolvedValue(null);

        const response = await POST(postRequest({ phoneNumber: '5210000000000' }));

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Contact not found' });
        expect(mockSetMe).not.toHaveBeenCalled();
    });

    it('POST returns 500 instead of crashing when the database fails', async () => {
        loggedInAs(42);
        mockFindByPhoneNumber.mockRejectedValue(new Error('connection refused'));

        const response = await POST(postRequest({ phoneNumber: '5215555555555' }));

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({
            error: 'Failed to set contact as user',
            details: 'connection refused',
        });
    });
});
