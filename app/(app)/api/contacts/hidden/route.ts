import { NextRequest, NextResponse } from 'next/server';
import { SupabaseContactRepository } from '@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { getErrorMessage } from '@/lib/utils';

/**
 * @function GET
 * @description Returns a paginated list of hidden contacts for the logged-in business.
 * Query params: `offset` (default 0), `limit` (default 10).
 */
export async function GET(request: NextRequest) {
    const supabase = await createServerSupabaseClient();
    const { business, error: authError } = await getBusinessFromUser(supabase);

    if (authError || !business) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const offset = Number(searchParams.get('offset')) || 0;
        const limit = Number(searchParams.get('limit')) || 10;

        const contactRepository = new SupabaseContactRepository(supabase);
        const hiddenContacts = await contactRepository.getHiddenContacts(business.id, offset, limit);

        return NextResponse.json(hiddenContacts.filter((c) => c.id !== null));
    } catch (error) {
        console.error('Error fetching hidden contacts:', error);
        return NextResponse.json(
            { error: 'Failed to fetch hidden contacts', details: getErrorMessage(error) },
            { status: 500 }
        );
    }
}
