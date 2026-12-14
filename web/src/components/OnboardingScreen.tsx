'use client';

import React, { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { VENDEDORES, getVendedorNombre } from '@/lib/vendedores';

interface OnboardingScreenProps {
  userEmail: string;
  vendedorEmail?: string | null;
  onRefresh: () => void;
}

export default function OnboardingScreen({
  userEmail,
  vendedorEmail: initialVendedor,
  onRefresh,
}: OnboardingScreenProps) {
  const [checking, setChecking] = useState(false);
  const [selectedVendedor, setSelectedVendedor] = useState(initialVendedor || '');
  const [savedVendedor, setSavedVendedor] = useState(initialVendedor || '');
  const [savingVendedor, setSavingVendedor] = useState(false);
  const [vendedorMsg, setVendedorMsg] = useState<string | null>(null);
  const supabase = createClient();

  const handleCheckStatus = async () => {
    setChecking(true);
    await onRefresh();
    setTimeout(() => setChecking(false), 800);
  };

  const handleSaveVendedor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVendedor) return;
    try {
      setSavingVendedor(true);
      setVendedorMsg(null);
      const res = await fetch('/api/auth/update-vendedor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendedor_email: selectedVendedor }),
      });
      const json = await res.json();
      if (json.ok) {
        setSavedVendedor(selectedVendedor);
        setVendedorMsg('Vendedor asignado correctamente. Tu solicitud fue enviada.');
      } else {
        setVendedorMsg(json.error || 'No se pudo guardar el vendedor.');
      }
    } catch {
      setVendedorMsg('Error de conexión al guardar vendedor.');
    } finally {
      setSavingVendedor(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.reload();
  };

  return (
    <div className="onboarding-container">
      <div className="onboarding-card">
        {/* Header con Logo Oficial Selnet */}
        <div className="onboarding-header">
          <div className="onboarding-logo-wrapper">
            <img
              src="/logo-selnet-white.png"
              alt="Selnet Soluciones Integrales"
              className="onboarding-official-logo"
            />
          </div>
          <span className="badge-pending">Cuenta en Revisión</span>
          <h1 className="onboarding-title">Solicitud de Acceso Pendiente</h1>
          <p className="onboarding-user-email">{userEmail}</p>
        </div>

        {/* Mensaje Explicativo */}
        <div className="onboarding-body">
          <div className="onboarding-info-box">
            <div className="info-icon">⏳</div>
            <div className="info-text">
              <h3>Tu cuenta fue registrada con éxito</h3>
              <p>
                Para resguardar las políticas de precios mayoristas de Selnet, nuestro equipo comercial está
                verificando tu empresa para asignarte tu nivel de precios correspondiente (
                <strong>Gold, Ruby, Platinum, Black o Diamond</strong>).
              </p>
            </div>
          </div>

          {/* Selección de Vendedor (especialmente útil si ingresó con Google) */}
          <form onSubmit={handleSaveVendedor} className="onboarding-vendedor-box">
            <label className="onboarding-vendedor-label">
              {savedVendedor
                ? `Vendedor asignado: ${getVendedorNombre(savedVendedor)}`
                : 'Selecciona tu vendedor de Selnet para agilizar la aprobación:'}
            </label>
            <div className="onboarding-vendedor-row">
              <select
                value={selectedVendedor}
                onChange={(e) => setSelectedVendedor(e.target.value)}
                disabled={savingVendedor}
                className="auth-select"
                required
              >
                <option value="">Selecciona tu vendedor...</option>
                {VENDEDORES.map((v) => (
                  <option key={v.email} value={v.email}>
                    {v.nombre} ({v.email})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingVendedor || !selectedVendedor || selectedVendedor === savedVendedor}
                className="btn-save-vendedor"
              >
                {savingVendedor ? 'Guardando...' : savedVendedor ? 'Actualizar' : 'Confirmar'}
              </button>
            </div>
            {vendedorMsg && <p className="onboarding-vendedor-msg">{vendedorMsg}</p>}
          </form>

          <p className="onboarding-note">
            Apenas tu vendedor o un administrador apruebe tu solicitud desde el panel de control, podrás acceder
            inmediatamente a todo el catálogo y consultar stock y precios oficiales.
          </p>
        </div>

        {/* Acciones */}
        <div className="onboarding-actions">
          <button
            type="button"
            onClick={handleCheckStatus}
            disabled={checking}
            className="btn-refresh-status"
          >
            {checking ? 'Comprobando estado...' : 'Comprobar si ya fue aprobado'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="btn-logout-link"
          >
            Cerrar Sesión / Usar otra cuenta
          </button>
        </div>
      </div>
    </div>
  );
}
