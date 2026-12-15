import jsPDF from "jspdf";
import { createCredentialArtwork, type CredentialArtworkData } from "./credentialArtwork";
import { CREDENTIAL_HEIGHT_MM, CREDENTIAL_WIDTH_MM } from "./credentialDimensions";

export async function generateCredentialPdf(data: CredentialArtworkData): Promise<void> {
  const { front, back } = await createCredentialArtwork(data);
  const format: [number, number] = [CREDENTIAL_WIDTH_MM, CREDENTIAL_HEIGHT_MM];
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format });

  pdf.addImage(front, "PNG", 0, 0, ...format, undefined, "FAST");
  pdf.addPage(format, "landscape");
  pdf.addImage(back, "PNG", 0, 0, ...format, undefined, "FAST");
  pdf.save(`credencial_${data.numero_credencial}.pdf`);
}
