import { ArrowLeft, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PRIVACY, privacyIsDraft } from "@/lib/privacy";

export const metadata: Metadata = { title: "Aviso de privacidad — Delicias PiliPili" };

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-extrabold text-brand-800">{n}. {title}</h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-neutral-700">{children}</div>
    </section>
  );
}
const Ul = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>;
const th = "border-b border-brand-100 bg-brand-50 px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-brand-700";
const td = "border-b border-brand-100 px-3 py-2 align-top text-sm";
const m = PRIVACY.retentionMonths;

export default function PrivacidadPage() {
  const draft = privacyIsDraft();
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 py-8">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800"><ArrowLeft size={16} /> Volver</Link>

      <header className="space-y-2">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-700/25"><ShieldCheck size={24} /></span>
        <h1 className="text-3xl font-extrabold text-brand-800">Aviso de privacidad</h1>
        <p className="text-neutral-600">Delicias PiliPili · Última actualización: {PRIVACY.updatedAt}</p>
      </header>

      {draft && (
        <div role="note" className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <TriangleAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p><strong>Borrador.</strong> Faltan datos del responsable (los que aparecen entre corchetes). No lo publiques a tus clientes hasta completarlos y revisarlo con un asesor legal. Los datos se editan en <code>src/lib/privacy.ts</code>.</p>
        </div>
      )}

      <Section n={1} title="Quién es responsable de tus datos">
        <p><strong>{PRIVACY.controller}</strong>, RUT {PRIVACY.rut}, con domicilio en {PRIVACY.address}, que opera bajo el nombre <strong>Delicias PiliPili</strong> (en adelante, «nosotros»).</p>
        <p>Contacto para consultas sobre tus datos: <strong>{PRIVACY.email}</strong> o por WhatsApp al <strong>{PRIVACY.phone}</strong>.</p>
      </Section>

      <Section n={2} title="Qué datos guardamos">
        <p>Solo los necesarios para preparar y entregar tu encargo:</p>
        <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white">
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>Dato</th><th className={th}>Para qué lo usamos</th></tr></thead>
            <tbody>
              <tr><td className={td}>Nombre y teléfono (WhatsApp)</td><td className={td}>Identificarte, confirmar tu pedido y avisarte cuando esté listo</td></tr>
              <tr><td className={td}>Dirección de entrega (solo si pides delivery)</td><td className={td}>Entregar tu pedido</td></tr>
              <tr><td className={td}>Detalle del pedido: producto, porciones, sabores, dedicatoria, descripción y observaciones</td><td className={td}>Prepararlo tal como lo pediste</td></tr>
              <tr><td className={td}><strong>Alergias o restricciones alimentarias</strong> que nos indiques</td><td className={td}>Cuidar tu seguridad y la de quien lo consumirá. Puede ser información sensible de salud: solo la usamos para este fin</td></tr>
              <tr><td className={td}>Foto de referencia que nos envíes</td><td className={td}>Que la cocina reproduzca el diseño que quieres</td></tr>
              <tr><td className={td}>Fecha y hora de entrega, y montos (precio, envío, seña y saldo)</td><td className={td}>Coordinar la entrega y llevar el control de lo cobrado y pendiente</td></tr>
              <tr><td className={td}>Foto del producto terminado</td><td className={td}>Mostrarte el resultado antes de la entrega y respaldar el trabajo realizado</td></tr>
            </tbody>
          </table>
        </div>
        <p><strong>No guardamos</strong> datos de tarjetas, cuentas bancarias ni claves. La aplicación no cobra: solo registra los montos que ya pagaste o que quedan pendientes.</p>
        <p className="text-sm text-neutral-500">Evita enviarnos fotos donde aparezcan otras personas, en especial menores de edad, si no es necesario para el diseño.</p>
      </Section>

      <Section n={3} title="Para qué usamos tus datos">
        <Ul>
          <li><strong>Gestionar tu pedido</strong> (confirmarlo, prepararlo, entregarlo y cobrar el saldo), porque es necesario para cumplir el encargo que nos pides.</li>
          <li><strong>Contactarte por WhatsApp sobre ese pedido</strong> (confirmación, aviso de que está listo, dudas). Los mensajes los envía una persona de nuestro equipo; no enviamos mensajes automáticos ni publicidad.</li>
          <li><strong>Llevar nuestras cuentas</strong> (cobrado, pendiente, gastos).</li>
          <li><strong>Seguridad y respaldo</strong> de la información, para protegerla y no perderla.</li>
        </Ul>
        <p>No vendemos ni cedemos tus datos para publicidad de terceros.</p>
      </Section>

      <Section n={4} title="Quién puede ver tus datos">
        <Ul>
          <li><strong>Atención</strong> (quien toma el pedido y cobra) ve todo el pedido, incluidos teléfono, dirección y montos.</li>
          <li><strong>Cocina</strong> (quien prepara) ve solo lo necesario para producir: tu nombre, producto, sabores, dedicatoria, alergias, observaciones, fotos y hora de entrega. <strong>No ve</strong> tu teléfono, dirección ni precios.</li>
        </Ul>
        <p>El acceso a la aplicación es con PIN por rol, con límite de intentos y sesiones que se pueden cerrar. Los datos viajan cifrados (HTTPS) y las fotos se guardan en almacenamiento privado, accesibles solo mediante enlaces temporales.</p>
      </Section>

      <Section n={5} title="Quién más procesa tus datos">
        <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white">
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>Proveedor</th><th className={th}>Función</th><th className={th}>Ubicación</th></tr></thead>
            <tbody>
              <tr><td className={td}>Supabase</td><td className={td}>Base de datos y fotos</td><td className={td}>{PRIVACY.databaseRegion}</td></tr>
              <tr><td className={td}>Vercel</td><td className={td}>Alojamiento de la aplicación</td><td className={td}>{PRIVACY.hostingRegion}</td></tr>
              <tr><td className={td}>WhatsApp (Meta)</td><td className={td}>Canal por el que nos escribimos</td><td className={td}>Según sus propias políticas</td></tr>
            </tbody>
          </table>
        </div>
        <p>Estos proveedores tratan los datos solo por nuestro encargo. Algunos pueden estar fuera de Chile; en ese caso los datos se transfieren al extranjero con las protecciones contractuales de cada proveedor.</p>
      </Section>

      <Section n={6} title="Cuánto tiempo guardamos tus datos">
        <Ul>
          <li>Datos del pedido, nombre y teléfono: mientras el pedido esté en curso y <strong>{m.orders} meses</strong> después de entregarlo (garantías, reclamos y recompra).</li>
          <li>Dirección de entrega: <strong>{m.address} meses</strong> después de la entrega.</li>
          <li>Fotos de referencia y del producto terminado: <strong>{m.photos} meses</strong> después de la entrega.</li>
          <li>Montos y registros contables: el tiempo que exija la normativa tributaria y contable vigente.</li>
          <li>Respaldos de seguridad: hasta <strong>{m.backups * 30} días</strong>, luego se reemplazan por respaldos más recientes.</li>
        </Ul>
        <p>Pasado el plazo, eliminamos o anonimizamos los datos, salvo que la ley nos obligue a conservarlos. Al anonimizar, conservamos fechas y montos sin tu nombre ni ningún dato que te identifique.</p>
      </Section>

      <Section n={7} title="Tus derechos">
        <p>Puedes pedirnos, sin costo y en cualquier momento:</p>
        <Ul>
          <li><strong>Acceso:</strong> saber qué datos tuyos tenemos y recibir una copia.</li>
          <li><strong>Rectificación:</strong> corregir datos inexactos o incompletos.</li>
          <li><strong>Supresión:</strong> que eliminemos tus datos cuando ya no sean necesarios (salvo que debamos conservarlos por ley).</li>
          <li><strong>Oposición:</strong> oponerte a un uso determinado de tus datos.</li>
          <li><strong>Bloqueo:</strong> que dejemos de usar tus datos temporalmente mientras se resuelve una duda o reclamo.</li>
          <li><strong>Portabilidad:</strong> recibir tus datos en un formato que puedas reutilizar.</li>
        </Ul>
        <p>Escríbenos a <strong>{PRIVACY.email}</strong>. Te responderemos en un máximo de <strong>{PRIVACY.responseDays} días corridos</strong>. Podemos pedirte que confirmes tu identidad para evitar que otra persona acceda a tus datos. Si no estás conforme con la respuesta, puedes reclamar ante la <strong>Agencia de Protección de Datos Personales</strong> de Chile.</p>
      </Section>

      <Section n={8} title="Seguridad e incidentes">
        <p>Aplicamos medidas técnicas y organizativas razonables: acceso restringido por rol, comunicaciones cifradas, almacenamiento privado de fotos, límite de intentos de acceso y respaldos. Si ocurriera una brecha que afecte tus datos de forma relevante, te lo informaremos y avisaremos a la autoridad cuando corresponda.</p>
      </Section>

      <Section n={9} title="Cambios a este aviso">
        <p>Si lo modificamos, publicaremos la nueva versión con su fecha. Los cambios importantes te los informaremos por el mismo canal por el que hacemos tu pedido.</p>
      </Section>
    </main>
  );
}
