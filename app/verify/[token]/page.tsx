import type { Metadata } from "next";
import Image from "next/image";
import { ShieldCheck, ShieldQuestion } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { CREDENTIAL_ISSUER, credentialExpiry, credentialVerificationPath, publicCredentialWhere } from "@/lib/credentialVerification";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verificar credencial | filadelfiaConecta",
  robots: { index: false, follow: false },
};

export default async function VerifyCredential({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const where = publicCredentialWhere(token);
  const credential = where && await prisma.solicitudCredencialItem.findFirst({
    where,
    select: {
      numero_credencial: true,
      fecha_expedicion: true,
      ministerio: {
        select: {
          nombre: true,
          apellidos: true,
          codigo: true,
          iglesia: { select: { nombre: true, zona: { select: { nombre: true } } } },
        },
      },
    },
  });

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10 text-slate-900">
      <article className="glass-card-solid w-full max-w-md p-6 text-center sm:p-8">
        <Image src="/TEMPLOGOIEF.png" alt={CREDENTIAL_ISSUER} width={200} height={75} className="mx-auto mb-5 h-auto" />
        {credential?.fecha_expedicion ? (
          <>
            <h1 className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-semibold text-emerald-800">
              <ShieldCheck aria-hidden="true" size={18} /> Credencial verificada
            </h1>
            <Image
              src={`${credentialVerificationPath(token)}/foto`}
              alt="Foto del titular de la credencial"
              width={120}
              height={150}
              unoptimized
              className="mx-auto mt-5 aspect-[4/5] rounded-xl border border-slate-200 bg-slate-100 object-cover"
            />
            <h2 className="mt-4 break-words text-2xl font-bold">
              {credential.ministerio.nombre} {credential.ministerio.apellidos}
            </h2>
            <p className="mt-1 text-sm font-semibold text-blue-800">Ministro de Culto</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 text-left text-sm">
              <div><dt className="text-slate-500">Iglesia</dt><dd className="font-semibold">{credential.ministerio.iglesia.nombre}</dd></div>
              <div><dt className="text-slate-500">Zona</dt><dd className="font-semibold">{credential.ministerio.iglesia.zona.nombre}</dd></div>
              <div className="col-span-2 sm:col-span-1"><dt className="text-slate-500">Código de ministerio</dt><dd className="break-all font-mono font-semibold">{credential.ministerio.codigo || "—"}</dd></div>
              <div className="col-span-2 sm:col-span-1"><dt className="text-slate-500">N.º de credencial</dt><dd className="break-all font-mono font-semibold">{credential.numero_credencial}</dd></div>
              <div><dt className="text-slate-500">Válida hasta</dt><dd className="font-semibold">{credentialExpiry(credential.fecha_expedicion)}</dd></div>
            </dl>
            <p className="mt-6 text-xs text-slate-600">Emitida por la {CREDENTIAL_ISSUER}.</p>
          </>
        ) : (
          <>
            <ShieldQuestion aria-hidden="true" className="mx-auto mb-3 text-amber-700" size={38} />
            <h1 className="text-xl font-bold">No se pudo verificar la credencial</h1>
            <p className="mt-2 text-sm text-slate-600">El enlace no corresponde a una credencial vigente. Comprueba el enlace o vuelve a escanear el QR de la credencial.</p>
          </>
        )}
      </article>
    </main>
  );
}
