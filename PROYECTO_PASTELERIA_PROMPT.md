# Prompt Maestro y Especificación: Sistema de Pedidos WhatsApp ↔ Cocina para Pastelería

> Usa este documento como **prompt maestro** (para dárselo a un asistente de código o IA) y como **documento de alcance y arquitectura** antes de empezar a programar.

---

## Prompt listo para copiar y pegar

```markdown
Actúa como un arquitecto de software y desarrollador Full-Stack senior. Vamos a construir una aplicación web mobile-first lista para desplegar en Vercel y pensada para la operación real de una pastelería que vende por WhatsApp y llamadas (sin mostrador ni punto de venta tradicional).

Lee cuidadosamente el contexto, el problema, la solución, el alcance exacto del MVP y la arquitectura definidos en este documento. Antes de escribir código, respeta estrictamente el alcance del MVP (sin agregar funciones de Fase 2) y prioriza simplicidad operativa para usuarios no técnicos (celular y tablet), código limpio en TypeScript y una arquitectura desacoplada que soporte tanto Modo Negocio (Supabase) como Modo Demo (datos locales aislados).
```

---

## 1. Contexto

El negocio es una pastelería/repostería artesanal cuya atención al cliente funciona **100% por WhatsApp y llamadas telefónicas**. No cuenta con caja registradora ni ventas presenciales espontáneas; todo se trabaja por encargo personalizado.

En la operación diaria participan dos roles físicos que necesitan estar sincronizados sin perder tiempo:
1. **Atención / Ventas (la señora):** atiende WhatsApp y llamadas, acuerda diseños, precios, señas y fechas de entrega con los clientes.
2. **Cocina / Producción (el chef):** hornea, rellena, decora y controla qué insumos faltan.

---

## 2. Problema

Actualmente, manejar los pedidos por chat, audios y cuadernos genera fricciones constantes:
- **Pedidos perdidos o incompletos:** los detalles (sabor, porciones, dedicatoria, alergias, hora de entrega) quedan enterrados en conversaciones de WhatsApp o papeles sueltos.
- **Falta de referencia visual en cocina:** el cliente manda una foto de inspiración por WhatsApp, pero el chef no la tiene ordenada junto a la orden de producción o tiene que ir a pedirla en persona.
- **Cambios de última hora:** cuando el cliente cambia la dedicatoria o la hora por chat, cocina puede seguir preparando la versión anterior sin enterarse a tiempo.
- **Comunicación interrumpida:** si el chef tiene una duda sobre un diseño o detecta que falta un ingrediente (crema, chocolate, cajas), tiene que interrumpir su trabajo para avisar en persona o mandar mensajes sueltos que se olvidan.
- **Descontrol de señas y gastos:** cuesta saber rápido cuánto ya pagó el cliente de seña, cuánto falta cobrar al entregar y cuánto se gastó en compras de urgencia.

---

## 3. Solución

Una **web app privada, simple y en tiempo real** (usable como app en el celular de Atención y en la tablet/celular de Cocina) desplegada en **Vercel**, con dos vistas diseñadas a la medida de cada rol:

- **Vista Atención (WhatsApp y Llamadas):** carga pedidos en menos de 30 segundos (usando productos frecuentes o texto libre + foto de referencia), controla señas/saldos, ve alertas de faltantes reportados por cocina, responde dudas del chef y envía mensajes pre-armados por WhatsApp (`wa.me`) con un clic (confirmación de seña y aviso de pedido listo con la foto terminada).
- **Vista Cocina (Chef):** tablero de producción limpio, **sin precios ni distracciones**, ordenado por urgencia de entrega (`Hoy`, `Mañana`, `Próximos`), con foto de referencia ampliable, alertas de cambios recientes (`Pedido modificado`), cambio de estado en un toque, hilo de dudas con Atención, subida de foto del pastel terminado y reporte rápido de faltantes de compra.
- **Modo Demo aislado (Portafolio):** acceso sin credenciales con datos de ejemplo en el navegador para poder mostrar y probar todo el flujo (Atención ↔ Cocina) sin exponer ni alterar los datos reales de la pastelería.

---

## 4. Roles, Permisos y Flujos Operativos

### 4.1 Acceso y Modos
- **Modo Negocio (Real):** pantalla de entrada con **PIN rápido por rol** (`Atención` o `Cocina`). La sesión queda guardada en el dispositivo mediante cookie segura (`httpOnly`) para comodidad diaria.
- **Modo Demo (Portafolio):** botón discreto `"Probar Modo Demo"` que permite alternar libremente entre vista `Atención` y `Cocina` usando datos semilla en memoria/`localStorage`, completamente separado de Supabase.

### 4.2 Flujo de Atención (WhatsApp / Llamadas)
1. **Crear pedido (Formulario híbrido ágil):**
   - **Cliente:** nombre y teléfono WhatsApp.
   - **Entrega:** fecha, hora límite y modalidad (`Retiro en el lugar` o `Delivery` con campo opcional de dirección y costo de envío).
   - **Producto:** elegir de un **catálogo editable de productos frecuentes** (autocompleta nombre y precio base) o escribir un **pedido libre**.
   - **Características:** porciones/tamaño, sabor/relleno, dedicatoria/texto en torta, notas/alergias.
   - **Imagen de referencia:** subida de foto enviada por el cliente (con compresión en cliente antes de subir).
   - **Dinero:** precio total, envío (si aplica) y seña pagada → cálculo automático de **saldo pendiente**.
2. **Edición segura:** si Atención edita un pedido existente, se activa una bandera visual (`modified_since_chef_seen = true`) para que en Cocina aparezca destacado como **"Pedido modificado — revisar"**.
3. **Atajos WhatsApp (`https://wa.me/...`):**
   - **Confirmar pedido y seña:** abre WhatsApp con un mensaje pre-armado con resumen, fecha/hora y saldo pendiente.
   - **Avisar que está listo + saldo:** abre WhatsApp cuando el pedido pasa a `Listo` con el saldo a pagar, y permite descargar/compartir fácilmente la **foto del pastel terminado** que subió el chef.
4. **Entrega final:** Atención marca el pedido como `Entregado` y registra el cobro del saldo pendiente.
5. **Compras y Cuentas:**
   - Recibe en tiempo real los faltantes cargados por el chef, los marca como `Comprado` y puede anotar el monto gastado.
   - Consulta la vista **Mis Cuentas** y gestiona **Productos frecuentes**.

### 4.3 Flujo de Cocina (Chef)
1. **Tablero de producción limpio (sin montos ni datos financieros):**
   - Pedidos agrupados por urgencia (`Hoy`, `Mañana`, `Próximos`).
   - Ficha con especificaciones claras, alergias resaltadas y **foto de referencia ampliable (zoom)**.
   - Badge de alerta **"Pedido modificado"** si Atención editó algo, con botón `"Entendido"` para confirmar lectura.
2. **Cambio de estado en 1 toque:**
   - `Nuevo` → `En preparación` → `Decorando` → `Listo`.
   *(El estado final `Entregado` lo marca Atención).*
3. **Comunicación sin hablar en persona:**
   - **Notas/dudas por pedido:** hilo simple de mensajes entre Chef y Atención dentro de cada orden (ej. *"¿El moño va rosa o blanco?"*).
   - **Foto del producto terminado:** al pasar a `Listo`, el chef puede tomar/subir la foto final del pastel.
4. **Reportar faltantes:**
   - Botón directo **"+ Falta comprar"**: ítem, cantidad, urgencia (`Urgente hoy` / `Para esta semana`) y pedido relacionado opcional.

---

## 5. Alcance del Proyecto

### 5.1 Incluido en el MVP (Obligatorio)
- Acceso por PIN por rol (`Atención` / `Cocina`) en Modo Negocio + **Modo Demo** aislado con selector de rol.
- CRUD completo de pedidos con imagen de referencia y detección de pedido modificado para cocina.
- Tablero de Cocina (KDS) sin precios, con zoom de imagen, flujo de estados y subida de foto de pastel terminado.
- Hilo de notas/dudas por pedido sincronizado entre Atención y Cocina.
- Lista de faltantes de compra (`Urgente hoy` / `Para la semana`) con paso a `Comprado` + registro opcional de gasto.
- Mini catálogo editable de productos frecuentes para agilizar la carga.
- Botones de WhatsApp (`wa.me`) para *Confirmar pedido/seña* y *Avisar pedido listo + saldo*.
- Vista **Mis Cuentas** simple: total cobrado (señas + entregas), saldo pendiente por cobrar, gastos registrados y balance neto.
- Sincronización en tiempo real en Modo Negocio.

### 5.2 Fuera del MVP (Fase 2 — No implementar ahora)
- Integración con API oficial de WhatsApp Business (Meta Cloud API) o envío automático sin intervención humana.
- Parser con IA o lectura automática de texto pegado de WhatsApp.
- Inventario por gramos/recetas (escandallo automático de ingredientes).
- Facturación electrónica, pasarelas de pago online o multi-sucursal.

---

## 6. Arquitectura Técnica

### 6.1 Stack Tecnológico
- **Framework Web:** Next.js (App Router) + TypeScript
- **Estilos e Iconos:** Tailwind CSS (*mobile-first*) + Lucide Icons
- **Hosting / Deploy:** Vercel
- **Backend / Base de Datos / Tiempo Real / Archivos:** Supabase
  - **PostgreSQL:** persistencia relacional
  - **Supabase Storage:** almacenamiento de imágenes (`order-references` y `finished-cakes`)
  - **Supabase Realtime:** actualización en vivo de pedidos, notas y faltantes entre dispositivos

### 6.2 Diagrama de Arquitectura

```text
+--------------------------+        +-----------------------------+
|  Celular / PC Atención   |        |   Tablet / Celular Cocina   |
|  (WhatsApp + Gestión)    |        |   (Producción + Faltantes)  |
+------------+-------------+        +--------------+--------------+
             |                                     |
             +------------------+------------------+
                                |
                                v
             +-------------------------------------+
             |     Next.js App Router (Vercel)     |
             |  - UI Mobile-First (Atención/Chef)  |
             |  - API Routes (Validación PIN + DB) |
             |  - Capa Repositorio (Real vs Demo)  |
             +------------------+------------------+
                                |
          +---------------------+---------------------+
          | (Modo Negocio)                            | (Modo Demo)
          v                                           v
+-----------------------------------+       +-------------------+
|         Supabase Cloud            |       |   LocalStorage /  |
| - PostgreSQL (5 tablas)           |       |   Datos Semilla   |
| - Storage (Fotos ref / terminado) |       +-------------------+
| - Realtime (WebSockets en vivo)   |
+-----------------------------------+
```

### 6.3 Decisiones Clave de Arquitectura y Seguridad
1. **Patrón Repositorio / Adaptador de Datos:**
   - Definir interfaces claras (`OrdersService`, `ShoppingService`, `CatalogService`, `ExpensesService`) con dos implementaciones:
     - `SupabaseRepository` (para Modo Negocio real)
     - `DemoRepository` (para Modo Demo en `localStorage`)
   - La interfaz gráfica no debe acoplarse directo a llamadas SQL en los componentes.
2. **Seguridad del PIN en Modo Negocio:**
   - Los PIN de `Atención` y `Cocina` se configuran como variables de entorno en Vercel (`ATTENDANCE_PIN`, `CHEF_PIN`, `SESSION_SECRET`).
   - La validación ocurre en un Route Handler de Next.js (`/api/auth/pin`), que firma y guarda una cookie `httpOnly` con el rol (`attendance` o `chef`).
   - Las operaciones de escritura en Modo Negocio pasan por Route Handlers / Server Actions verificando la sesión y usando `SUPABASE_SERVICE_ROLE_KEY` en servidor (evitando exponer llaves administrativas o permitir escrituras públicas anónimas).
3. **Optimización de Imágenes:**
   - Comprimir las fotos en el navegador (redimensionar a máx. ~1200px y formato JPEG/WebP ligero) antes de subirlas a Supabase Storage para cuidar el plan gratuito y asegurar carga rápida con datos móviles.

---

## 7. Modelo de Datos (PostgreSQL / Supabase)

### Tablas principales

1. **`orders`**
   - `id` (uuid, PK)
   - `customer_name` (text)
   - `customer_phone` (text)
   - `delivery_at` (timestamptz)
   - `delivery_type` (`'pickup' | 'delivery'`)
   - `delivery_address` (text, nullable)
   - `delivery_fee` (numeric, default 0)
   - `product_title` (text)
   - `portions` (text, nullable)
   - `flavor_details` (text, nullable)
   - `dedication_text` (text, nullable)
   - `allergies_notes` (text, nullable)
   - `reference_image_url` (text, nullable)
   - `finished_image_url` (text, nullable)
   - `status` (`'new' | 'preparing' | 'decorating' | 'ready' | 'delivered'`)
   - `total_price` (numeric)
   - `deposit_paid` (numeric, default 0)
   - `balance_paid_at_delivery` (boolean, default false)
   - `modified_since_chef_seen` (boolean, default false)
   - `created_at` (timestamptz)
   - `updated_at` (timestamptz)

2. **`order_notes`**
   - `id` (uuid, PK)
   - `order_id` (uuid, FK → `orders.id` on delete cascade)
   - `author_role` (`'attendance' | 'chef'`)
   - `message` (text)
   - `is_read` (boolean, default false)
   - `created_at` (timestamptz)

3. **`shopping_items`**
   - `id` (uuid, PK)
   - `item_name` (text)
   - `quantity` (text)
   - `urgency` (`'urgent' | 'week'`)
   - `status` (`'pending' | 'bought'`)
   - `related_order_id` (uuid, FK → `orders.id` nullable)
   - `cost` (numeric, nullable)
   - `created_at` (timestamptz)
   - `bought_at` (timestamptz, nullable)

4. **`catalog_products`**
   - `id` (uuid, PK)
   - `name` (text)
   - `default_price` (numeric)
   - `default_details` (text, nullable)
   - `is_active` (boolean, default true)
   - `created_at` (timestamptz)

5. **`expenses`**
   - `id` (uuid, PK)
   - `description` (text)
   - `amount` (numeric)
   - `shopping_item_id` (uuid, FK → `shopping_items.id` nullable)
   - `expense_date` (date)
   - `created_at` (timestamptz)

### Buckets de Storage (Supabase)
- `order-references`: fotos enviadas por clientes al crear el pedido.
- `finished-cakes`: fotos subidas por el chef cuando el pastel está listo.

---

## 8. Mapa de Pantallas (Rutas Next.js)

| Ruta | Rol principal | Propósito |
| :--- | :--- | :--- |
| `/` | Ambos | Ingreso por PIN (`Atención` / `Cocina`) o acceso directo al **Modo Demo**. |
| `/atencion` | Atención | Agenda de pedidos (`Hoy`, `Mañana`, `Semana`), creación/edición, botones `wa.me`, descarga de foto final, alertas de dudas y faltantes. |
| `/cocina` | Cocina (Chef) | Tablero KDS limpio sin precios, zoom de foto referencia, aviso de pedido editado, cambio de estado, notas/dudas, subir foto terminada, botón `+ Falta comprar`. |
| `/compras` | Ambos | Lista compartida de faltantes en tiempo real (Chef reporta → Atención marca comprado y registra costo). |
| `/cuentas` | Atención | Resumen financiero simple: cobrado, pendiente por cobrar, gastos y balance neto. |
| `/catalogo` | Atención | Administración rápida de productos frecuentes para autocompletar pedidos. |

---

## 9. Plan de Implementación Sugerido (Por Fases)

1. **Fase 1 — Base y Experiencia Completa en Modo Demo:**
   - Inicializar Next.js + TypeScript + Tailwind CSS + Lucide Icons.
   - Definir tipos de dominio y capa de repositorio con `DemoRepository` (`localStorage` + datos realistas de pastelería).
   - Construir las vistas `/`, `/atencion`, `/cocina`, `/compras`, `/cuentas` y `/catalogo` con diseño mobile-first, compresión de imágenes, modal de zoom y enlaces `wa.me`.
2. **Fase 2 — Backend Real en Supabase:**
   - Crear proyecto en Supabase, ejecutar script SQL de las 5 tablas y configurar buckets de Storage.
   - Implementar `SupabaseRepository`, endpoints seguros en `/api/*` y suscripciones Realtime.
3. **Fase 3 — Seguridad por PIN y Deploy en Vercel:**
   - Configurar `/api/auth/pin` con cookies firmadas `httpOnly`.
   - Configurar variables de entorno en Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ATTENDANCE_PIN`, `CHEF_PIN`, `SESSION_SECRET`) y desplegar.
