# GMIEF Dashboard 🚀

¡Bienvenido a **GMIEF**! Una plataforma para la gestión de zonas, subzonas, iglesias y ministerios de la Iglesia Evangélica Filadélfica de España.

---

## ✨ Características principales

- ⚡ **UI moderna y responsiva**: Menús flotantes, tarjetas estilizadas y experiencia mobile-first.
- 🗺️ **Gestión visual**: Selecciona zonas y subzonas, visualiza iglesias, sus ministerios y navega fácilmente.
- 🌍 **Mapa interactivo**: Visualización de zonas en el mapa de España.
- 🧾 **Auditoría**: Registro de cambios con usuario, fecha, acción y filtros de consulta, disponible para superadministración. El registro no se puede alterar desde la administración dinámica y omite valores sensibles.

---

## 🛠️ Instalación local

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) para ver la app en acción.

## 🚀 Despliegue con Docker

1. Crea `.env` a partir de `.env.example` y configura contraseñas seguras para
   MariaDB, `ENCRYPTION_KEY`, `JWT_SECRET` y las credenciales de superadministrador
   (`SUPERADMIN_USERNAME` y `SUPERADMIN_PASSWORD`). Genera las claves con:

   ```bash
   # ENCRYPTION_KEY
   openssl rand -hex 32
   # JWT_SECRET
   openssl rand -hex 48
   ```

2. Inicia o actualiza los servicios:

   ```bash
   docker compose up -d --build
   ```

   El contenedor de la aplicación espera a que MariaDB esté saludable, aplica las
   migraciones pendientes con `prisma migrate deploy`, ejecuta el seed idempotente
   de autenticación y después inicia Next.js como usuario no privilegiado. Para
   revisar el resultado, usa `docker compose logs -f app`. El puerto `3000` queda
   enlazado solo a `127.0.0.1`; publica el sitio mediante Nginx con HTTPS y accede
   por `https://filadelfiaconecta.com`, no por `:3000`. Las solicitudes HTTP se
   redirigen a HTTPS, excepto la ruta ACME para renovar certificados.

   Para los comprobantes de solicitudes de credenciales, configura Nginx con
   `client_max_body_size 13m;` en el servidor HTTPS (o en la ubicación que envía
   `/api/solicitudes-credencial` a la aplicación). Si MariaDB se ejecuta fuera de
   Compose, configura `max_allowed_packet` al menos en `32M`. Cada solicitud admite
   hasta 5 ministerios y 5 imágenes JPG, PNG o WebP: 8 MiB por imagen y 12 MiB en total. Se guardan
   en la base de datos y solo pueden verlos usuarios con permiso de expedir.

### Verificación pública de credenciales

El QR utiliza `https://filadelfiaconecta.com/verify/<token>` con un token aleatorio
distinto del número impreso. Se requiere acceso público HTTPS a ese dominio y su
ruta `/verify`. Para un token reconocido se muestran datos básicos y el estado actual
del ministerio: «ACTIVO / VERIFICADO» en verde si su estado es «Activo» o «En activo»
y el registro no está dado de baja; en cualquier otro caso, «NO ACTIVO / NO VERIFICADO»
en rojo. La expedición y la caducidad de la credencial no determinan el resultado.
Cualquiera que tenga el enlace puede ver esos datos; el token no sustituye la
comprobación presencial de la foto.

La migración `20261215190000_add_credential_verification_number` asigna números y
tokens a las solicitudes existentes. Los PDF anteriores no contienen el nuevo QR ni
esos números: para utilizarlos hay que volver a descargarlos desde la solicitud.
Fuera de Docker, aplica las migraciones antes de iniciar la nueva versión con
`npx prisma migrate deploy`.

### Claves de cifrado de DNI/NIE

Configura `ENCRYPTION_KEY` como secreto de entorno en el despliegue. Si hay registros
cifrados con una clave anterior, configura también esa clave como
`ENCRYPTION_KEY_PREVIOUS`. Los nuevos datos se cifran con `ENCRYPTION_KEY`, mientras
que la aplicación intenta ambas claves al descifrar. Mantén la clave anterior hasta
que todos los registros cifrados con ella se hayan vuelto a cifrar.

`JWT_SECRET` debe ser una clave aleatoria y mantenerse estable entre reinicios; si
se cambia, los tokens de sesión emitidos previamente dejan de ser válidos.

### Asistente IA

El módulo **Asistente IA** interpreta preguntas y genera SQL dinámico a partir de
los modelos Prisma y sus relaciones reales; no requiere una función por cada
pregunta o indicador:

- Recupera localmente las tablas relacionadas con la pregunta y sus relaciones.
- Usa Function Calling para decidir y ejecutar consultas `SELECT` sucesivas cuando
  necesita profundizar; puede usar joins, agregaciones, funciones seguras y
  subconsultas. El servidor valida cada consulta mediante AST.
- Ejecuta la consulta con límite de filas y tiempo en MariaDB, y redacta la respuesta
  basándose únicamente en los resultados devueltos.
- Actualiza la caché del esquema automáticamente cada cinco minutos.

Configura `GEMINI_API_KEY` en `.env`; `GEMINI_MODEL` permite cambiar el modelo
(por defecto, `gemini-3.5-flash-lite`). Los límites internos `AI_*` están documentados
en `.env.example` y se pasan al contenedor mediante Docker Compose. Son presupuestos
de aplicación, no límites oficiales de Google. El modelo y los presupuestos se pueden
ajustar sin cambiar el flujo principal.

Todas las tablas de negocio reflejadas por Prisma están disponibles de forma
dinámica para usuarios autorizados al módulo. Se excluyen tablas internas de
autenticación/permisos, auditoría y observaciones privadas, además de columnas con
credenciales, DNI/NIE cifrados, contraseñas, contactos, direcciones, notas y otros
campos sensibles. El historial pastoral se expone mediante una vista de lectura que
solo incluye eventos de inicio y fin. Los resultados consultados se envían a Gemini
para redactar la respuesta; habilita esto únicamente en un proyecto/plan cuyas
condiciones permitan tratar los datos empresariales concretos. Los logs estructurados
permiten correlacionar peticiones por `requestId` sin registrar preguntas ni resultados.

### Actualizar códigos de candidatos

El script calcula los nuevos códigos con el formato `CODZONA + C + ID` y se ejecuta
primero en modo de simulación:

```bash
npm run migrate:candidate-codes
```

Revisa el resultado y, si la `DATABASE_URL` apunta a la base de datos deseada, aplica
la actualización con:

```bash
npm run migrate:candidate-codes -- --apply
```

La actualización incluye los nombres de usuario asociados, conserva el historial
del código y aborta sin modificar datos si detecta colisiones.

---

## 📁 Estructura principal

- `app/` — Páginas y componentes principales
- `store/` — Estado global (Zustand)
- `lib/` — Conexión a base de datos
- `public/` — Imágenes y assets
- `types/` — Tipos TypeScript

---

## 👨‍💻 Tecnologías usadas

- [Next.js](https://nextjs.org/) 15+
- [Tailwind CSS](https://tailwindcss.com/)
- [Zustand](https://zustand-demo.pmnd.rs/)
- [Poppins Font](https://fonts.google.com/specimen/Poppins)

---

## 🙌 Créditos

Desarrollado por David Muza para KDK. Si tienes dudas o sugerencias, ¡abre un issue o contacta al equipo!

---
