/**
 * TESTS FOR: PUT / DELETE /api/products/[id]   (next to this file: ./route.ts)
 *
 * HOW TO RUN
 *   npm test -- products
 *
 * The route needs a Supabase session, a Postgres pool, the product repository
 * and the filesystem. All four are replaced with fakes.
 */

import { NextRequest } from 'next/server';
import { PUT, DELETE } from './route';

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { pool } from '@nenichat/domain/Shared/infra/persistance/db';
import fs from 'fs/promises';

jest.mock('@/lib/supabase/server', () => ({
    createServerSupabaseClient: jest.fn(),
}));

jest.mock('@/lib/user-auth', () => ({
    getBusinessFromUser: jest.fn(),
}));

jest.mock('fs/promises', () => ({
    mkdir: jest.fn(),
    writeFile: jest.fn(),
    unlink: jest.fn(),
}));

jest.mock('uuid', () => ({
    v4: jest.fn(() => 'generated-uuid'),
}));

// The route builds `new ProductRepository(pool)` at module load, before any
// test runs, so the fake instance has to exist inside the mock factory.
jest.mock('@nenichat/domain/Products/infra/persistance/ProductRepository', () => {
    const repository = {
        update: jest.fn(),
        getById: jest.fn(),
        delete: jest.fn(),
        deleteImage: jest.fn(),
    };
    return { ProductRepository: jest.fn(() => repository), __repository: repository };
});

jest.mock('@nenichat/domain/Shared/infra/persistance/db', () => ({
    pool: { connect: jest.fn(), query: jest.fn() },
}));

const repository = (
    jest.requireMock('@nenichat/domain/Products/infra/persistance/ProductRepository') as {
        __repository: {
            update: jest.Mock;
            getById: jest.Mock;
            delete: jest.Mock;
            deleteImage: jest.Mock;
        };
    }
).__repository;

const mockCreateServerSupabaseClient = createServerSupabaseClient as jest.MockedFunction<typeof createServerSupabaseClient>;
const mockGetBusinessFromUser = getBusinessFromUser as jest.MockedFunction<typeof getBusinessFromUser>;
const mockMkdir = fs.mkdir as jest.MockedFunction<typeof fs.mkdir>;
const mockPoolConnect = pool.connect as jest.MockedFunction<typeof pool.connect>;

const product = {
    id: 'p-1',
    name: 'Widget',
    description: null,
    price: 9.99,
    stock: 5,
    images: [],
    whatsapp_product_id: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
};

function params(id = 'p-1') {
    return { params: Promise.resolve({ id }) };
}

function loggedInAs(businessId: number) {
    mockGetBusinessFromUser.mockResolvedValue({
        user: { id: 'user-1' },
        business: { id: businessId },
        error: null,
    } as Awaited<ReturnType<typeof getBusinessFromUser>>);
}

function putRequest(fields: Record<string, string>) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) {
        formData.append(key, value);
    }
    return new NextRequest('http://localhost/api/products/p-1', {
        method: 'PUT',
        body: formData,
    });
}

describe('/api/products/[id]', () => {
    let errorSpy: jest.SpyInstance;
    let client: { query: jest.Mock; release: jest.Mock };

    beforeEach(() => {
        jest.clearAllMocks();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

        mockCreateServerSupabaseClient.mockResolvedValue({} as Awaited<ReturnType<typeof createServerSupabaseClient>>);
        mockMkdir.mockResolvedValue(undefined);

        client = {
            query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
            release: jest.fn(),
        };
        mockPoolConnect.mockResolvedValue(client as never);

        repository.getById.mockResolvedValue(product);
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

        const response = await PUT(putRequest({ name: 'Widget', price: '9.99', stock: '5' }), params());

        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
        expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects a product without a name', async () => {
        loggedInAs(42);

        const response = await PUT(putRequest({ price: '9.99', stock: '5' }), params());

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Missing or invalid product data' });
        expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates the product and commits the transaction', async () => {
        loggedInAs(42);
        repository.update.mockResolvedValue(product);

        const response = await PUT(putRequest({ name: 'Widget', price: '9.99', stock: '5' }), params());

        expect(response.status).toBe(200);
        expect(repository.update).toHaveBeenCalledWith(42, 'p-1', {
            name: 'Widget',
            description: null,
            price: 9.99,
            stock: 5,
            whatsapp_product_id: null,
        });
        expect(client.query).toHaveBeenCalledWith('BEGIN');
        expect(client.query).toHaveBeenCalledWith('COMMIT');
        expect(client.release).toHaveBeenCalled();
        expect(await response.json()).toEqual(product);
    });

    it('passes is_active through only when the field is present', async () => {
        loggedInAs(42);
        repository.update.mockResolvedValue(product);

        await PUT(putRequest({ name: 'Widget', price: '9.99', stock: '5', is_active: 'false' }), params());

        expect(repository.update).toHaveBeenCalledWith(
            42,
            'p-1',
            expect.objectContaining({ is_active: false }),
        );
    });

    it('returns 404 and rolls back when the product does not exist', async () => {
        loggedInAs(42);
        repository.update.mockResolvedValue(null);

        const response = await PUT(putRequest({ name: 'Widget', price: '9.99', stock: '5' }), params());

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Product not found' });
        expect(client.query).toHaveBeenCalledWith('ROLLBACK');
        expect(client.query).not.toHaveBeenCalledWith('COMMIT');
        expect(client.release).toHaveBeenCalled();
    });

    it('returns 500 when the filesystem cannot be prepared', async () => {
        loggedInAs(42);
        mockMkdir.mockRejectedValue(new Error('permission denied'));

        const response = await PUT(putRequest({ name: 'Widget', price: '9.99', stock: '5' }), params());

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'Failed to update product' });
    });

    it('DELETE deletes the product scoped to the business', async () => {
        loggedInAs(42);
        repository.delete.mockResolvedValue(true);

        const response = await DELETE(new NextRequest('http://localhost/api/products/p-1', { method: 'DELETE' }), params());

        expect(response.status).toBe(200);
        expect(repository.delete).toHaveBeenCalledWith(42, 'p-1');
        expect(await response.json()).toEqual({ message: 'Product deleted successfully' });
    });

    it('DELETE deletes a single image when imageId is given', async () => {
        loggedInAs(42);
        repository.deleteImage.mockResolvedValue(true);

        const response = await DELETE(
            new NextRequest('http://localhost/api/products/p-1?imageId=img-1', { method: 'DELETE' }),
            params(),
        );

        expect(response.status).toBe(200);
        expect(repository.deleteImage).toHaveBeenCalledWith(42, 'p-1', 'img-1');
        expect(repository.delete).not.toHaveBeenCalled();
        expect(await response.json()).toEqual({ message: 'Image deleted successfully' });
    });

    it('DELETE returns 404 when the product does not exist', async () => {
        loggedInAs(42);
        repository.delete.mockResolvedValue(false);

        const response = await DELETE(new NextRequest('http://localhost/api/products/p-1', { method: 'DELETE' }), params());

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'Product not found' });
    });
});
