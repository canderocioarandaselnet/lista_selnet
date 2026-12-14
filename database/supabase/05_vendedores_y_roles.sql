-- ==============================================================================
-- SUPABASE MIGRATION 05: Vendedores Selnet, Nuevo Admin y Asignación de Clientes
-- Ejecutar en el SQL Editor de Supabase
-- ==============================================================================

-- 1. Actualizar CHECK constraints de rol en profiles y accesos_precargados para incluir 'vendedor'
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_rol_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_rol_check CHECK (rol IN ('admin', 'vendedor', 'cliente'));

ALTER TABLE public.accesos_precargados DROP CONSTRAINT IF EXISTS accesos_precargados_rol_check;
ALTER TABLE public.accesos_precargados ADD CONSTRAINT accesos_precargados_rol_check CHECK (rol IN ('admin', 'vendedor', 'cliente'));

-- 2. Agregar columna vendedor_email en profiles y accesos_precargados, y quitar default 'gold' en niveles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS vendedor_email TEXT;

ALTER TABLE public.profiles
    ALTER COLUMN niveles SET DEFAULT ARRAY[]::TEXT[];

ALTER TABLE public.accesos_precargados
    ADD COLUMN IF NOT EXISTS vendedor_email TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_vendedor_email
    ON public.profiles(vendedor_email);

-- 2. Precargar administradores y vendedores fijos de Selnet
INSERT INTO public.accesos_precargados (email, niveles, rol, estado, notas)
VALUES
    ('canderocioaranda.selnet@gmail.com', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'admin', 'activo', 'Admin Selnet'),
    ('aescalera@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'admin', 'activo', 'Admin Selnet'),
    ('aescalera.selnet@gmail.com', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'admin', 'activo', 'Admin Selnet'),
    ('cristianiammarrone@gmail.com', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'admin', 'activo', 'Admin Selnet'),
    ('ciammarrone@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'admin', 'activo', 'Admin Selnet'),
    ('gtonini@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedora Selnet - Georgina Tonini'),
    ('fschober@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedor Selnet - Fernando Schober'),
    ('aiervasi@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedor Selnet - Adrian Iervasi'),
    ('wcampos@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedor Selnet - Walter Campos'),
    ('jvillella@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedor Selnet - Juan Francisco Villella'),
    ('srial@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedora Selnet - Sabrina Rial'),
    ('ldana@selnet-sa.com.ar', ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[], 'vendedor', 'activo', 'Vendedor Selnet - Luis Dana')
ON CONFLICT (email) DO UPDATE SET
    niveles = EXCLUDED.niveles,
    rol = EXCLUDED.rol,
    estado = EXCLUDED.estado,
    notas = EXCLUDED.notas,
    actualizado_el = NOW();

-- Actualizar si alguno ya existía en public.profiles
UPDATE public.profiles
SET rol = 'admin',
    estado = 'activo',
    niveles = ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[],
    nivel_activo = 'interna'
WHERE LOWER(email) IN (
    'canderocioaranda.selnet@gmail.com',
    'aescalera@selnet-sa.com.ar',
    'aescalera.selnet@gmail.com',
    'cristianiammarrone@gmail.com',
    'ciammarrone@selnet-sa.com.ar'
);

UPDATE public.profiles
SET rol = 'vendedor',
    estado = 'activo',
    niveles = ARRAY['gold','ruby','platinum','black','diamond','interna']::TEXT[],
    nivel_activo = COALESCE(nivel_activo, 'interna')
WHERE LOWER(email) IN (
    'gtonini@selnet-sa.com.ar',
    'fschober@selnet-sa.com.ar',
    'aiervasi@selnet-sa.com.ar',
    'wcampos@selnet-sa.com.ar',
    'jvillella@selnet-sa.com.ar',
    'srial@selnet-sa.com.ar',
    'ldana@selnet-sa.com.ar'
);

-- 3. Actualizar trigger handle_new_user() para guardar vendedor_email y reconocer admins/vendedores
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    v_email TEXT;
    v_precargado RECORD;
    v_rol TEXT := 'cliente';
    v_estado TEXT := 'pendiente';
    v_niveles TEXT[] := ARRAY[]::TEXT[];
    v_nivel_activo TEXT := NULL;
    v_metodo TEXT;
    v_cuit TEXT := NULL;
    v_nombre TEXT := NULL;
    v_apellido TEXT := NULL;
    v_empresa TEXT := NULL;
    v_nombre_contacto TEXT := NULL;
    v_vendedor_email TEXT := NULL;
BEGIN
    v_email := LOWER(TRIM(NEW.email));
    v_metodo := COALESCE(NEW.raw_app_meta_data->>'provider', 'email');

    IF NEW.raw_user_meta_data IS NOT NULL THEN
        v_cuit := NULLIF(TRIM(NEW.raw_user_meta_data->>'cuit'), '');
        v_nombre := NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre'), '');
        v_apellido := NULLIF(TRIM(NEW.raw_user_meta_data->>'apellido'), '');
        v_empresa := NULLIF(TRIM(NEW.raw_user_meta_data->>'empresa'), '');
        v_nombre_contacto := NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre_contacto'), '');
        v_vendedor_email := NULLIF(LOWER(TRIM(NEW.raw_user_meta_data->>'vendedor_email')), '');

        IF v_nombre IS NULL AND NEW.raw_user_meta_data->>'given_name' IS NOT NULL THEN
            v_nombre := NEW.raw_user_meta_data->>'given_name';
        END IF;
        IF v_apellido IS NULL AND NEW.raw_user_meta_data->>'family_name' IS NOT NULL THEN
            v_apellido := NEW.raw_user_meta_data->>'family_name';
        END IF;

        IF v_nombre_contacto IS NULL THEN
            IF v_nombre IS NOT NULL OR v_apellido IS NOT NULL THEN
                v_nombre_contacto := TRIM(CONCAT(COALESCE(v_nombre, ''), ' ', COALESCE(v_apellido, '')));
            ELSIF NEW.raw_user_meta_data->>'full_name' IS NOT NULL THEN
                v_nombre_contacto := NEW.raw_user_meta_data->>'full_name';
            END IF;
        END IF;
    END IF;

    -- Caso 1: Administradores
    IF v_email IN (
        'canderocioaranda.selnet@gmail.com',
        'aescalera@selnet-sa.com.ar',
        'aescalera.selnet@gmail.com',
        'cristianiammarrone@gmail.com',
        'ciammarrone@selnet-sa.com.ar'
    ) THEN
        v_rol := 'admin';
        v_estado := 'activo';
        v_niveles := ARRAY['gold', 'ruby', 'platinum', 'black', 'diamond', 'interna'];
        v_nivel_activo := 'interna';
    -- Caso 2: Vendedores fijos de Selnet
    ELSIF v_email IN (
        'gtonini@selnet-sa.com.ar',
        'fschober@selnet-sa.com.ar',
        'aiervasi@selnet-sa.com.ar',
        'wcampos@selnet-sa.com.ar',
        'jvillella@selnet-sa.com.ar',
        'srial@selnet-sa.com.ar',
        'ldana@selnet-sa.com.ar'
    ) THEN
        v_rol := 'vendedor';
        v_estado := 'activo';
        v_niveles := ARRAY['gold', 'ruby', 'platinum', 'black', 'diamond', 'interna'];
        v_nivel_activo := 'interna';
    ELSE
        -- Caso 3: Buscar en accesos precargados
        SELECT * INTO v_precargado
        FROM public.accesos_precargados
        WHERE LOWER(email) = v_email;

        IF FOUND THEN
            v_rol := v_precargado.rol;
            v_estado := v_precargado.estado;
            v_niveles := v_precargado.niveles;
            v_vendedor_email := COALESCE(v_vendedor_email, v_precargado.vendedor_email);
            IF array_length(v_niveles, 1) > 0 THEN
                v_nivel_activo := v_niveles[1];
            ELSE
                v_nivel_activo := 'gold';
            END IF;
        ELSE
            -- Caso 4: Usuario nuevo -> Queda en estado PENDIENTE de onboarding sin niveles asignados
            v_rol := 'cliente';
            v_estado := 'pendiente';
            v_niveles := ARRAY[]::TEXT[];
            v_nivel_activo := NULL;
        END IF;
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        rol,
        estado,
        niveles,
        nivel_activo,
        cuit,
        nombre,
        apellido,
        empresa,
        nombre_contacto,
        vendedor_email,
        primer_login,
        ultimo_login,
        creado_el,
        actualizado_el
    )
    VALUES (
        NEW.id,
        v_email,
        v_rol,
        v_estado,
        v_niveles,
        v_nivel_activo,
        v_cuit,
        v_nombre,
        v_apellido,
        v_empresa,
        v_nombre_contacto,
        v_vendedor_email,
        NOW(),
        NOW(),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        ultimo_login = NOW(),
        cuit = COALESCE(public.profiles.cuit, EXCLUDED.cuit),
        nombre = COALESCE(public.profiles.nombre, EXCLUDED.nombre),
        apellido = COALESCE(public.profiles.apellido, EXCLUDED.apellido),
        empresa = COALESCE(public.profiles.empresa, EXCLUDED.empresa),
        nombre_contacto = COALESCE(public.profiles.nombre_contacto, EXCLUDED.nombre_contacto),
        vendedor_email = COALESCE(public.profiles.vendedor_email, EXCLUDED.vendedor_email),
        actualizado_el = NOW();

    INSERT INTO public.login_logs (user_id, email, evento, detalles)
    VALUES (
        NEW.id,
        v_email,
        'REGISTRO',
        jsonb_build_object(
            'metodo', v_metodo,
            'estado', v_estado,
            'empresa', v_empresa,
            'cuit', v_cuit,
            'vendedor_email', v_vendedor_email
        )
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
