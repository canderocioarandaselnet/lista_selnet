export interface VendedorInfo {
  nombre: string;
  email: string;
}

export const ADMIN_EMAILS: string[] = [
  'canderocioaranda.selnet@gmail.com',
  'aescalera@selnet-sa.com.ar',
  'aescalera.selnet@gmail.com',
  'cristianiammarrone@gmail.com',
  'ciammarrone@selnet-sa.com.ar',
];

export const VENDEDORES: VendedorInfo[] = [
  { nombre: 'Georgina Tonini', email: 'gtonini@selnet-sa.com.ar' },
  { nombre: 'Fernando Schober', email: 'fschober@selnet-sa.com.ar' },
  { nombre: 'Adrian Iervasi', email: 'aiervasi@selnet-sa.com.ar' },
  { nombre: 'Walter Campos', email: 'wcampos@selnet-sa.com.ar' },
  { nombre: 'Juan Francisco Villella', email: 'jvillella@selnet-sa.com.ar' },
  { nombre: 'Sabrina Rial', email: 'srial@selnet-sa.com.ar' },
  { nombre: 'Luis Dana', email: 'ldana@selnet-sa.com.ar' },
];

export const VENDEDOR_EMAILS: string[] = VENDEDORES.map((v) => v.email.toLowerCase());

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isVendedorEmail(email?: string | null): boolean {
  if (!email) return false;
  return VENDEDOR_EMAILS.includes(email.trim().toLowerCase());
}

export function getVendedorByEmail(email?: string | null): VendedorInfo | undefined {
  if (!email) return undefined;
  const clean = email.trim().toLowerCase();
  return VENDEDORES.find((v) => v.email.toLowerCase() === clean);
}

export function getVendedorNombre(email?: string | null): string {
  const found = getVendedorByEmail(email);
  return found ? found.nombre : (email || 'Sin asignar');
}
