import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { SupabaseExpenseRepository } from '@nenichat/domain/Expenses/infra/persistance/SupabaseExpenseRepository';
import { getBusinessFromUser } from '@/lib/user-auth';
import { getErrorMessage } from '@/lib/utils'

/**
 * GET /api/expense-categories
 * Fetch all active expense categories
 */
export async function GET() {
    const supabase = await createServerSupabaseClient();
    const { business, error: authError } = await getBusinessFromUser(supabase);

    if (authError || !business) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    const expenseRepository = new SupabaseExpenseRepository(supabase);

    try {
        const categories = await expenseRepository.getAllCategories();
        return NextResponse.json(categories);
    } catch (error) {
        console.error('Error fetching expense categories:', error);
        return NextResponse.json(
            { error: 'Failed to fetch expense categories', details: getErrorMessage(error) },
            { status: 500 }
        );
    }
}


