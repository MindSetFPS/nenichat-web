/**
 * TESTS FOR: middleware.ts
 *
 * SCOPE: the routing decisions only. `createServerClient` is mocked, so nothing
 * here talks to Supabase or validates cookies. Each test states whether a user
 * is signed in, then asks: does the middleware redirect, and to where?
 *
 * HOW TO RUN
 *   pnpm test middleware
 */

import { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

import { middleware } from './middleware';

jest.mock('@supabase/ssr', () => ({
    createServerClient: jest.fn(),
}));

const mockCreateServerClient = createServerClient as jest.MockedFunction<typeof createServerClient>;

const mockGetUser = jest.fn();

function signedIn() {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
}

function signedOut() {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
}

function request(pathname: string): NextRequest {
    return new NextRequest(`http://localhost${pathname}`);
}

describe('middleware — routing decisions', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockCreateServerClient.mockReturnValue({
            auth: { getUser: mockGetUser },
        } as unknown as ReturnType<typeof createServerClient>);
    });

    describe('signed in', () => {
        beforeEach(signedIn);

        it('redirects /login to /home', async () => {
            const response = await middleware(request('/login'));

            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toBe('http://localhost/home');
        });

        it('redirects /signup to /home', async () => {
            const response = await middleware(request('/signup'));

            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toBe('http://localhost/home');
        });

        it('lets app routes through', async () => {
            const response = await middleware(request('/home'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });
    });

    describe('signed out', () => {
        beforeEach(signedOut);

        it('redirects /home to /login', async () => {
            const response = await middleware(request('/home'));

            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toBe('http://localhost/login');
        });

        it('redirects a nested app route to /login', async () => {
            const response = await middleware(request('/orders/42'));

            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toBe('http://localhost/login');
        });

        it('lets / through', async () => {
            const response = await middleware(request('/'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });

        it('lets marketing routes through', async () => {
            const response = await middleware(request('/(marketing)/pricing'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });

        it('lets the message webhook through', async () => {
            const response = await middleware(request('/message-webhook'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });

        it('lets API routes through', async () => {
            const response = await middleware(request('/api/analytics/profitability'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });

        it('lets /login through', async () => {
            const response = await middleware(request('/login'));

            expect(response.status).toBe(200);
            expect(response.headers.get('location')).toBeNull();
        });
    });
});
