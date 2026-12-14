import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyManager } from '@/lib/auth/roles';

export async function GET() {
  try {
    const auth = await verifyManager();
    if (!auth) {
      return NextResponse.json({ ok: false, error: 'No autorizado' }, { status: 403 });
    }

    const admin = createAdminClient();

    // 1. Usuarios pendientes de aprobación
    // Para admin: todos los pendientes.
    // Para vendedor: únicamente los pendientes que lo eligieron como vendedor.
    let pendQuery = admin
      .from('profiles')
      .select('id, email, creado_el, rol, estado, empresa, cuit, nombre, apellido, nombre_contacto, vendedor_email')
      .eq('estado', 'pendiente')
      .order('creado_el', { ascending: false });

    if (auth.isVendedor) {
      pendQuery = pendQuery.ilike('vendedor_email', auth.email);
    }

    const { data: pendientes, error: pendErr } = await pendQuery;

    if (pendErr) {
      console.error('Error fetching pendientes:', pendErr);
    }

    // 2. Registros y logins recientes desde login_logs (solo visible para Admin;
    // los vendedores solo reciben notificaciones de solicitudes nuevas asignadas a ellos)
    let recentLogs: any[] = [];
    if (auth.isAdmin) {
      const { data: logs, error: logsErr } = await admin
        .from('login_logs')
        .select('id, email, evento, creado_el, detalles')
        .order('creado_el', { ascending: false })
        .limit(12);

      if (logsErr && logsErr.code !== '42P01') {
        console.warn('Error fetching login_logs:', logsErr);
      }
      recentLogs = logs || [];
    }

    const pendingList = pendientes || [];

    return NextResponse.json({
      ok: true,
      role: auth.role,
      pendingCount: pendingList.length,
      pendientes: pendingList,
      logs: recentLogs,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Error in /api/admin/notificaciones:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
