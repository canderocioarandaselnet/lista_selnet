'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, UserCheck, X } from 'lucide-react';
import { VENDEDORES, getVendedorByEmail } from '@/lib/vendedores';

interface VendedorDropdownProps {
  value: string;
  onChange: (email: string) => void;
  disabled?: boolean;
  placeholder?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
}

function getInitials(nombre: string): string {
  const parts = nombre.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const VendedorDropdown: React.FC<VendedorDropdownProps> = ({
  value,
  onChange,
  disabled = false,
  placeholder = 'Selecciona tu vendedor en Selnet...',
  allowEmpty = false,
  emptyLabel = 'Sin vendedor asignado',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedVendedor = getVendedorByEmail(value);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelect = (email: string) => {
    onChange(email);
    setIsOpen(false);
  };

  return (
    <div className={`vendedor-dropdown ${disabled ? 'is-disabled' : ''}`} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`vendedor-dropdown-trigger ${selectedVendedor ? 'has-value' : ''} ${isOpen ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="vendedor-trigger-left">
          {selectedVendedor ? (
            <>
              <span className="vendedor-avatar-mini">
                {getInitials(selectedVendedor.nombre)}
              </span>
              <div className="vendedor-trigger-info">
                <span className="vendedor-trigger-name">{selectedVendedor.nombre}</span>
                <span className="vendedor-trigger-email">{selectedVendedor.email}</span>
              </div>
            </>
          ) : (
            <>
              <UserCheck size={15} className="vendedor-trigger-icon" />
              <span className="vendedor-trigger-placeholder">{placeholder}</span>
            </>
          )}
        </div>

        <div className="vendedor-trigger-actions">
          {allowEmpty && selectedVendedor && (
            <span
              role="button"
              tabIndex={0}
              className="vendedor-clear-btn"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                  onChange('');
                }
              }}
              title="Quitar vendedor"
              aria-label="Quitar vendedor"
            >
              <X size={12} />
            </span>
          )}
          <ChevronDown size={15} className={`vendedor-chevron ${isOpen ? 'rotated' : ''}`} />
        </div>
      </button>

      {isOpen && !disabled && (
        <div className="vendedor-dropdown-panel" role="listbox">
          <div className="vendedor-options-scroll">
            {allowEmpty && (
              <div
                className={`vendedor-option-item ${!value ? 'selected' : ''}`}
                onClick={() => handleSelect('')}
                role="option"
                aria-selected={!value}
              >
                <div className="vendedor-option-left">
                  <span className="vendedor-avatar-mini neutral">—</span>
                  <div className="vendedor-option-text">
                    <span className="vendedor-option-name">{emptyLabel}</span>
                  </div>
                </div>
                {!value && <Check size={14} className="vendedor-option-check" />}
              </div>
            )}

            {VENDEDORES.map((v) => {
              const isSelected = value.trim().toLowerCase() === v.email.toLowerCase();
              return (
                <div
                  key={v.email}
                  className={`vendedor-option-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleSelect(v.email)}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="vendedor-option-left">
                    <span className={`vendedor-avatar-mini ${isSelected ? 'active' : ''}`}>
                      {getInitials(v.nombre)}
                    </span>
                    <div className="vendedor-option-text">
                      <span className="vendedor-option-name">{v.nombre}</span>
                      <span className="vendedor-option-email">{v.email}</span>
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="vendedor-option-check" />}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
