export const MAX_ATTACHMENTS = 5;
export const MAX_MINISTERIOS_PER_SOLICITUD = 5;
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENTS_TOTAL_BYTES = 12 * 1024 * 1024;
export const MAX_CREDENTIAL_REQUEST_BYTES = MAX_ATTACHMENTS_TOTAL_BYTES + 1024 * 1024;
export const ATTACHMENT_ACCEPT = "image/jpeg,image/png,image/webp";

// Check actual file signatures rather than trusting the browser-supplied MIME type.
export function attachmentImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "image/png";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}
