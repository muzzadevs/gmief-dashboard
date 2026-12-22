export const CREDENTIAL_CIF = "R4800747J";
export const CREDENTIAL_ISSUER = "Iglesia Evangélica Filadelfia";
const VALIDITY_YEARS = 5;

export function credentialVerificationPath(token: string) {
  return `/verify/${encodeURIComponent(token)}`;
}

export function credentialUrl(token: string) {
  return `https://filadelfiaconecta.com${credentialVerificationPath(token)}`;
}

export function credentialExpiry(issuedAt: Date) {
  const month = String(issuedAt.getUTCMonth() + 1).padStart(2, "0");
  return `${month}/${issuedAt.getUTCFullYear() + VALIDITY_YEARS}`;
}

// The printed expiry is a month/year. Validity ends at the start of the next month (UTC).
export function credentialExpiresAt(issuedAt: Date) {
  return new Date(Date.UTC(issuedAt.getUTCFullYear() + VALIDITY_YEARS, issuedAt.getUTCMonth() + 1, 1));
}

export function validCredentialWhere(now = new Date()) {
  return { expedida: true, eliminada_en: null, caduca_en: { gt: now } };
}

export function publicCredentialWhere(token: string) {
  if (!/^[A-F0-9]{32}$/i.test(token)) return null;

  return { token_verificacion: token.toUpperCase(), ...validCredentialWhere() };
}

export function isMinisterioVerified(activo: boolean, estado: string) {
  const normalized = estado.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  return activo && (normalized === "activo" || normalized === "en activo");
}
