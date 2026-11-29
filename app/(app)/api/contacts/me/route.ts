import { NextRequest, NextResponse } from 'next/server';
import { SupabaseContactRepository } from '@nenichat/domain/Contacts/infra/persistance/SupabaseContactRepository';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getBusinessFromUser } from '@/lib/user-auth';
import { getErrorMessage } from '@/lib/utils';

/**
 * @function GET
 * @description Returns the contact marked as the business owner (`is_user = true`).
 */
export async function GET() {
    const supabase = await createServerSupabaseClient();
    const { business, error: authError } = await getBusinessFromUser(supabase);

    if (authError || !business) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        const contactRepository = new SupabaseContactRepository(supabase);
        const contact = await contactRepository.findMe(business.id);
        return NextResponse.json(contact);
    } catch (error) {
        console.error('Error fetching my contact:', error);
        return NextResponse.json(
            { error: 'Failed to fetch contact', details: getErrorMessage(error) },
            { status: 500 }
        );
    }
}

/**
 * @function POST
 * @description Marks the contact matching `phoneNumber` as the business owner.
 * @param {NextRequest} request - Body: `{ phoneNumber: string }`.
 */
export async function POST(request: NextRequest) {
    const supabase = await createServerSupabaseClient();
    const { business, error: authError } = await getBusinessFromUser(supabase);

    if (authError || !business) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        const { phoneNumber } = await request.json();

        if (!phoneNumber) {
            return NextResponse.json({ error: 'phoneNumber is required' }, { status: 400 });
        }

        const contactRepository = new SupabaseContactRepository(supabase);
        const contact = await contactRepository.findByPhoneNumber(business.id, phoneNumber);

        if (!contact || contact.id === null) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        await contactRepository.setMe(business.id, contact.id);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error setting contact as user:', error);
        return NextResponse.json(
            { error: 'Failed to set contact as user', details: getErrorMessage(error) },
            { status: 500 }
        );
    }
}
