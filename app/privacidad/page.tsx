import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de privacidad",
};

export default function PrivacidadPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-6 py-12 text-slate-800">
      <h1 className="text-3xl font-bold">Política de privacidad</h1>
      <p className="mt-4">
        Esta política describe cómo filadelfiaConecta trata los datos personales
        utilizados para la gestión de personas, iglesias, ministerios y credenciales.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Datos tratados</h2>
      <p className="mt-2">
        Nombre, apellidos, DNI/NIE cifrado, datos de contacto, fecha de nacimiento,
        dirección, foto, cargo, iglesia, zona y datos necesarios para autenticar y
        auditar el uso de la aplicación.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Finalidades</h2>
      <p className="mt-2">
        Gestión interna de la organización, administración de ministerios,
        expedición de credenciales, seguridad de las cuentas y conservación de
        registros de auditoría.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Acceso y conservación</h2>
      <p className="mt-2">
        El acceso está limitado a usuarios autorizados según su rol y ámbito.
        Los datos se conservan mientras sean necesarios para las finalidades
        indicadas o hasta que proceda su eliminación conforme a las normas internas
        y las obligaciones legales aplicables.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Derechos</h2>
      <p className="mt-2">
        Las personas pueden solicitar acceso, rectificación, supresión,
        limitación, oposición o portabilidad dirigiéndose al responsable
        designado por la organización.
      </p>

      <h2 className="mt-8 text-xl font-semibold">Servicios externos</h2>
      <p className="mt-2">
        Cuando el asistente de IA esté habilitado, determinadas consultas
        comerciales pueden enviarse al proveedor configurado por la organización.
        El uso de este módulo debe ajustarse a las instrucciones y acuerdos vigentes
        con dicho proveedor.
      </p>

      <p className="mt-8 text-sm text-slate-600">
        Última actualización: 13 de diciembre de 2026.
      </p>
      <Link className="mt-6 inline-block text-blue-700 underline" href="/">
        Volver al inicio
      </Link>
    </main>
  );
}
