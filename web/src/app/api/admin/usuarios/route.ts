import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyManager } from '@/lib/auth/roles';
import { UsuarioAdminItem, UserTier } from '@/types';

const CLIENT_ALLOWED_TIERS: UserTier[] = ['gold', 'ruby', 'platinum', 'black', 'diamond'];

function sanitizeVendedorNiveles(niveles: UserTier[]): UserTier[] {
  const filtered = niveles.filter((t) => CLIENT_ALLOWED_TIERS.includes(t));
  return filtered.length > 0 ? filtered : ['gold'];
}

export async function GET() {
  try {
    const auth = await verifyManager();
    if (!auth) {
      return NextResponse.json({ ok: false, error: 'Acceso no autorizado' }, { status: 403 });
    }

    const admin = createAdminClient();

    // 1. Obtener perfiles registrados (Admin ve todos; Vendedor ve solo los suyos)
    let profilesQuery = admin
      .from('profiles')
      .select('*')
      .order('creado_el', { ascending: false });

    if (auth.isVendedor) {
      profilesQuery = profilesQuery.ilike('vendedor_email', auth.email);
    }

    const { data: profiles, error: pErr } = await profilesQuery;
    if (pErr) throw pErr;

    // 2. Obtener precargados (Admin ve todos; Vendedor ve solo los suyos)
    let precargadosQuery = admin
      .from('accesos_precargados')
      .select('*')
      .order('creado_el', { ascending: false });

    if (auth.isVendedor) {
      precargadosQuery = precargadosQuery.ilike('vendedor_email', auth.email);
    }

    const { data: precargados, error: pcErr } = await precargadosQuery;

    if (pcErr && pcErr.code !== '42P01') {
      console.warn('Error accesos_precargados:', pcErr);
    }

    const registeredEmails = new Set((profiles || []).map((p: any) => p.email.toLowerCase()));
    const items: UsuarioAdminItem[] = [];

    // Perfiles registrados
    const nowMs = Date.now();
    for (const p of profiles || []) {
      const lastAct = p.ultima_actividad || p.actualizado_el || p.ultimo_login;
      let isOnline = false;

      // Un usuario está "En Línea" si ya inició sesión y tuvo actividad en los últimos 4 minutos
      if (p.primer_login && lastAct) {
        const diffMinutes = (nowMs - new Date(lastAct).getTime()) / (1000 * 60);
        isOnline = diffMinutes <= 4;
      }

      items.push({
        id: p.id,
        email: p.email,
        rol: p.rol || 'cliente',
        estado: p.estado || 'activo',
        niveles: Array.isArray(p.niveles) ? p.niveles : (p.tier ? [p.tier] : []),
        nivel_activo: p.nivel_activo || undefined,
        primer_login: p.primer_login,
        ultimo_login: p.ultimo_login,
        ultima_actividad: lastAct,
        en_linea: isOnline,
        empresa: p.empresa,
        cuit: p.cuit,
        nombre: p.nombre,
        apellido: p.apellido,
        nombre_contacto: p.nombre_contacto || `${p.nombre || ''} ${p.apellido || ''}`.trim() || undefined,
        vendedor_email: p.vendedor_email || null,
        creado_el: p.creado_el || p.primer_login || new Date().toISOString(),
        asignado_por: p.asignado_por,
        is_precargado: false,
      });
    }

    // Precargados que aún no iniciaron sesión por primera vez
    for (const pc of precargados || []) {
      if (!registeredEmails.has(pc.email.toLowerCase())) {
        items.push({
          id: `pre_${pc.id}`,
          email: pc.email,
          rol: pc.rol || 'cliente',
          estado: pc.estado || 'activo',
          niveles: pc.niveles || ['gold'],
          vendedor_email: pc.vendedor_email || null,
          creado_el: pc.creado_el,
          notas: pc.notas,
          is_precargado: true,
          en_linea: false,
        });
      }
    }

    const stats = {
      total: items.length,
      activos: items.filter((i) => i.estado === 'activo').length,
      pendientes: items.filter((i) => i.estado === 'pendiente').length,
      inactivos: items.filter((i) => i.estado === 'inactivo').length,
      en_linea: items.filter((i) => i.en_linea).length,
    };

    return NextResponse.json({
      ok: true,
      currentUserRole: auth.role,
      usuarios: items,
      stats,
    });
  } catch (error: any) {
    console.error('Error en GET /api/admin/usuarios:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await verifyManager();
    if (!auth) {
      return NextResponse.json({ ok: false, error: 'Acceso no autorizado' }, { status: 403 });
    }

    const body = await request.json();
    const { id, email, niveles, estado, rol, vendedor_email } = body;

    if (!email) {
      return NextResponse.json({ ok: false, error: 'Email requerido' }, { status: 400 });
    }

    const admin = createAdminClient();
    const now = new Date().toISOString();
    const cleanEmail = email.trim().toLowerCase();

    // Si es un perfil registrado en profiles
    if (id && !id.startsWith('pre_')) {
      if (auth.isVendedor) {
        const { data: targetProfile } = await admin
          .from('profiles')
          .select('id, vendedor_email, rol')
          .eq('id', id)
          .maybeSingle();

        if (!targetProfile || (targetProfile.vendedor_email || '').toLowerCase() !== auth.email) {
          return NextResponse.json(
            { ok: false, error: 'Solo puedes gestionar clientes asignados a tu cuenta' },
            { status: 403 }
          );
        }
        if (targetProfile.rol === 'admin' || targetProfile.rol === 'vendedor') {
          return NextResponse.json(
            { ok: false, error: 'No tienes permisos para modificar cuentas internas' },
            { status: 403 }
          );
        }
      }

      const updateData: any = {
        actualizado_el: now,
        nivel_asignado_el: now,
        asignado_por: auth.email,
      };

      if (niveles && Array.isArray(niveles)) {
        const cleanNiveles = auth.isVendedor ? sanitizeVendedorNiveles(niveles) : niveles;
        updateData.niveles = cleanNiveles;
        if (cleanNiveles.length > 0) {
          updateData.nivel_activo = cleanNiveles[0];
        }
      }
      if (estado) {
        if (estado === 'activo' && (!updateData.niveles || updateData.niveles.length === 0)) {
          const { data: curr } = await admin.from('profiles').select('niveles').eq('id', id).maybeSingle();
          if (!curr?.niveles || curr.niveles.length === 0) {
            return NextResponse.json(
              { ok: false, error: 'Debes asignar al menos un nivel comercial antes de aprobar al cliente.' },
              { status: 400 }
            );
          }
        }
        updateData.estado = estado;
      }

      // Solo admin puede cambiar rol o reasignar vendedor
      if (auth.isAdmin) {
        if (rol) updateData.rol = rol;
        if (vendedor_email !== undefined) {
          updateData.vendedor_email = vendedor_email ? String(vendedor_email).trim().toLowerCase() : null;
        }
      }

      const { data, error } = await admin
        .from('profiles')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      await admin.from('login_logs').insert({
        user_id: id,
        email: cleanEmail,
        evento: 'ACCESO_MODIFICADO',
        detalles: { por: auth.email, cambios: updateData },
      });

      return NextResponse.json({ ok: true, usuario: data });
    }

    // Si es un precargado
    if (auth.isVendedor) {
      const { data: targetPre } = await admin
        .from('accesos_precargados')
        .select('id, vendedor_email, rol')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (!targetPre || (targetPre.vendedor_email || '').toLowerCase() !== auth.email) {
        return NextResponse.json(
          { ok: false, error: 'Solo puedes gestionar clientes asignados a tu cuenta' },
          { status: 403 }
        );
      }
    }

    const updateData: any = {
      actualizado_el: now,
    };
    if (niveles && Array.isArray(niveles)) {
      updateData.niveles = auth.isVendedor ? sanitizeVendedorNiveles(niveles) : niveles;
    }
    if (estado) updateData.estado = estado;
    if (auth.isAdmin) {
      if (rol) updateData.rol = rol;
      if (vendedor_email !== undefined) {
        updateData.vendedor_email = vendedor_email ? String(vendedor_email).trim().toLowerCase() : null;
      }
    }

    await admin
      .from('accesos_precargados')
      .update(updateData)
      .ilike('email', cleanEmail);

    return NextResponse.json({ ok: true, email: cleanEmail });
  } catch (error: any) {
    console.error('Error en PATCH /api/admin/usuarios:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await verifyManager();
    if (!auth) {
      return NextResponse.json({ ok: false, error: 'Acceso no autorizado' }, { status: 403 });
    }

    const { email, niveles, rol, estado, notas, vendedor_email } = await request.json();

    if (!email) {
      return NextResponse.json({ ok: false, error: 'Email requerido' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const rawNiveles: UserTier[] = niveles && niveles.length > 0 ? niveles : ['gold'];
    const cleanNiveles: UserTier[] = auth.isVendedor ? sanitizeVendedorNiveles(rawNiveles) : rawNiveles;
    const cleanRol = auth.isVendedor ? 'cliente' : (rol || 'cliente');
    const cleanEstado = estado || 'activo';
    const cleanVendedor = auth.isVendedor
      ? auth.email
      : (vendedor_email ? String(vendedor_email).trim().toLowerCase() : null);

    const admin = createAdminClient();
    const now = new Date().toISOString();

    // 1. Insertar en accesos_precargados
    await admin.from('accesos_precargados').upsert(
      {
        email: cleanEmail,
        niveles: cleanNiveles,
        rol: cleanRol,
        estado: cleanEstado,
        vendedor_email: cleanVendedor,
        notas: notas || `Creado desde app por ${auth.email}`,
        creado_el: now,
        actualizado_el: now,
      },
      { onConflict: 'email' }
    );

    // 2. Si el usuario ya se había registrado y estaba en profiles, actualizar su perfil
    // Si es vendedor, solo actualizar si no pertenece a otro vendedor/rol interno
    let profileUpdateQuery = admin
      .from('profiles')
      .update({
        niveles: cleanNiveles,
        nivel_activo: cleanNiveles[0],
        rol: cleanRol,
        estado: cleanEstado,
        vendedor_email: cleanVendedor,
        nivel_asignado_el: now,
        asignado_por: auth.email,
        actualizado_el: now,
      })
      .ilike('email', cleanEmail);

    if (auth.isVendedor) {
      profileUpdateQuery = profileUpdateQuery.eq('rol', 'cliente');
    }

    await profileUpdateQuery;

    // 3. Log de auditoría
    await admin.from('login_logs').insert({
      email: cleanEmail,
      evento: 'NUEVO_ACCESO_CREADO',
      detalles: {
        por: auth.email,
        niveles: cleanNiveles,
        rol: cleanRol,
        vendedor_email: cleanVendedor,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('Error en POST /api/admin/usuarios:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
