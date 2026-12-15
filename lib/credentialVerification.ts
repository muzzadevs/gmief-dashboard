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

export function publicCredentialWhere(token: string, now = new Date()) {
  if (!/^[A-F0-9]{32}$/i.test(token)) return null;

  // The card prints MM/YYYY, so validity extends through that entire month.
  const earliestIssue = new Date(Date.UTC(now.getUTCFullYear() - VALIDITY_YEARS, now.getUTCMonth(), 1));
  return {
    token_verificacion: token.toUpperCase(),
    expedida: true,
    fecha_expedicion: { gte: earliestIssue, lte: now },
    ministerio: { activo: true, tipo: "MINISTERIO" },
  };
}
