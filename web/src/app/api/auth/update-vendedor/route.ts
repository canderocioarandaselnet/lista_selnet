import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isVendedorEmail } from '@/lib/vendedores';

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ ok: false, error: 'No autenticado' }, { status: 401 });
    }

    const { vendedor_email } = await request.json();
    const cleanVendedor = typeof vendedor_email === 'string' ? vendedor_email.trim().toLowerCase() : '';

    if (!cleanVendedor || !isVendedorEmail(cleanVendedor)) {
      return NextResponse.json(
        { ok: false, error: 'Debes seleccionar un vendedor válido de Selnet' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from('profiles')
      .update({
        vendedor_email: cleanVendedor,
        actualizado_el: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (error) throw error;

    return NextResponse.json({ ok: true, vendedor_email: cleanVendedor });
  } catch (err: any) {
    console.error('Error en POST /api/auth/update-vendedor:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
