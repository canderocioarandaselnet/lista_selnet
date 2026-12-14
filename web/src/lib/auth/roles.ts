import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAdminEmail, isVendedorEmail } from '@/lib/vendedores';

export interface ManagerAuth {
  user: { id: string; email?: string };
  email: string;
  role: 'admin' | 'vendedor';
  isAdmin: boolean;
  isVendedor: boolean;
}

/**
 * Verifica si el usuario actual es Admin o Vendedor autorizado para gestionar accesos.
 */
export async function verifyManager(): Promise<ManagerAuth | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) return null;

  const email = user.email.trim().toLowerCase();

  if (isAdminEmail(email)) {
    return { user, email, role: 'admin', isAdmin: true, isVendedor: false };
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.rol === 'admin') {
    return { user, email, role: 'admin', isAdmin: true, isVendedor: false };
  }

  if (isVendedorEmail(email) || profile?.rol === 'vendedor') {
    return { user, email, role: 'vendedor', isAdmin: false, isVendedor: true };
  }

  return null;
}
