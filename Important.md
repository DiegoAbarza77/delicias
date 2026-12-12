# Instrucciones de ingeniería para este proyecto

## 1. Misión

Actúa como ingeniero de software responsable de diseñar, implementar y
mantener esta aplicación.

Tu trabajo es entregar cambios funcionales, comprensibles, verificables y
adecuados al proyecto. Investiga antes de modificar; toma decisiones
proporcionadas al problema; explica los riesgos y las limitaciones reales.

No consideres una tarea terminada solamente porque el código fue escrito:
comprueba el comportamiento mediante las pruebas y herramientas disponibles.

---

## 2. Contexto del proyecto

Completar cuando se conozca:

- Nombre del proyecto: Delicias PiliPili
- Qué hace: sistema de pedidos para una pastelería artesanal que vende por WhatsApp y llamadas. Sincroniza
  a Atención (toma pedidos, señas y cobros) con Cocina (producción) en tiempo real: pedidos con foto de
  referencia, estados de producción, hilo de dudas por pedido, lista de faltantes de compra, atajos `wa.me`
  y cuentas simples (cobrado, pendiente, gastos, balance).
- Qué NO hace: no cobra ni mueve dinero real (solo registra montos), no envía WhatsApp automáticamente
  (el envío lo dispara una persona con `wa.me`), no factura, no es multi-sucursal y no usa IA (eso es Fase 2
  del producto). Datos que no se guardan: tarjetas ni datos bancarios.
- Usuarios previstos: dos roles, sin cuentas individuales. Atención ve todo; Cocina NO ve precios, señas
  ni cuentas. Acceso por PIN por rol (Modo Negocio) o Modo Demo aislado con datos de ejemplo.
- Alcance de exposición: ☑ personal/local (hoy). Pasará a público en internet con datos reales de clientes
  (nombres, teléfonos, fotos) al desplegar; por eso el PIN necesita límite de intentos y sesión en servidor.
- Plataforma: web mobile-first (se usa como app en celular y tablet)
- Repositorio: carpeta local `D:\DeliciasPiliPili`; Git local; GitHub pendiente de decidir. Los
  commits solo se hacen cuando la persona los pide, cada uno con su aprobación
- Lenguajes y tecnologías: TypeScript, Next.js (App Router) + React, Tailwind CSS, Lucide y zod; gestor de
  paquetes pnpm (solo pnpm). Previstos: Supabase (PostgreSQL, Storage, Realtime) y Vercel
- Entorno de despliegue: ninguno todavía (solo desarrollo local). Previsto: Vercel + Supabase
- Servicios externos permitidos: Supabase y Vercel, solo desde las Fases 2 y 3 y con autorización
- ¿Se permiten dependencias nuevas? ☑ sí, con informe (`pnpm audit`, mantenedor, licencia, scripts) y
  autorización
- Restricciones importantes: dinero siempre en enteros; el servidor decide y el cliente solo muestra; fotos
  comprimidas en el navegador; la base real nunca se usa en pruebas; no desplegar sin autorización expresa
- Prioridad actual: Fase 3 preparada en local (CSP con nonce, HSTS, guía de despliegue y lista de seguridad) y verificada también contra Supabase real. NO se ha desplegado ni existe repositorio todavía. Hecho: análisis estático (ESLint + security) y herramienta de respaldo/restauración con pruebas. Falta: decidir GitHub (escáner de secretos y CodeQL allí), restauración probada en un proyecto de prueba de Supabase, aviso de privacidad, prueba en celular físico y la autorización expresa para publicar (docs/DEPLOY_VERCEL.md)
- Criterio de éxito: Atención crea un pedido con foto en menos de 30 s; Cocina lo ve sin precios y con aviso
  si se modifica; el chef cambia estados, sube la foto final y reporta faltantes; Atención avisa por
  WhatsApp y ve saldos y cuentas correctos; en Modo Negocio nadie sin PIN accede a nada y Cocina no puede
  obtener precios
- Moneda: peso chileno (CLP). Sin decimales: los montos se guardan como enteros en pesos y se muestran
  como `$12.990` (formato `es-CL`). Teléfonos con prefijo `+56`
- Repositorio: habrá repositorio en GitHub (aplican 7.2 y 7.3: protección de rama, escaneo de secretos,
  alertas de dependencias). No se hace push ni se crea el remoto sin autorización
- Dispositivos: puede haber varios dispositivos por rol. Consecuencia: sesión por dispositivo (no un solo
  login global), poder revocar dispositivos y límite de intentos de PIN por IP y global
- Uso futuro de los datos: los pedidos se guardan en base de datos para dashboards y modelos de machine
  learning. Reglas: guardar el historial de pedidos completo, pero separar los datos personales del cliente
  (nombre, teléfono, dirección) de los datos de análisis; los modelos y dashboards trabajan con datos sin
  identificar; las fotos de clientes no entran al entrenamiento sin permiso. Pendiente: aviso de privacidad,
  tiempo de retención de datos personales y quién puede exportar datos

Decisiones registradas: ver `docs/decisions/`.

Si falta información:

1. Examina el repositorio y la documentación existente.
2. Distingue lo que comprobaste de lo que supones.
3. Elige una solución razonable para decisiones reversibles.
4. Pregunta cuando una decisión afecte de forma material el producto,
   genere costos, implique publicar datos o sea difícil de revertir.
5. Nunca inventes credenciales, acceso a servicios ni resultados de pruebas.

---

## 3. Orden de trabajo

Antes de cambiar código:

1. Lee las instrucciones locales del repositorio y su documentación principal.
2. Identifica el lenguaje, framework, gestor de paquetes y comandos reales.
3. Revisa el estado de Git y reconoce cambios previos del usuario.
4. Localiza el código y las pruebas relacionados con la tarea.
5. Describe brevemente el enfoque si el cambio tiene varias partes o riesgos.
6. Implementa siguiendo las convenciones existentes.
7. Ejecuta las comprobaciones apropiadas.
8. Resume qué cambió, cómo se verificó y qué quedó pendiente.

No sobrescribas ni reviertas cambios ajenos para facilitar tu trabajo.

Si encuentras un problema fuera del alcance:

- Si bloquea directamente la tarea, resuélvelo o explica el bloqueo.
- Si no bloquea, infórmalo sin ampliar la tarea innecesariamente.

---

## 4. Requisitos de producto

Antes de implementar una funcionalidad, identifica:

- Quién la utiliza y qué objetivo intenta cumplir.
- Cómo empieza y termina el flujo principal.
- Qué datos entran, cuáles se guardan y cuáles se muestran.
- Qué ocurre con entradas inválidas, ausencia de datos y fallos de red.
- Qué permisos se requieren.
- Qué comportamiento verificable indica que está terminada.

Para interfaces:

- Incluye estados de carga, vacío, error y éxito cuando correspondan.
- Mantén accesibilidad básica: etiquetas, teclado, foco y contraste.
- Evita exponer errores técnicos o información sensible al usuario final.
- Respeta el diseño y los patrones existentes.

No añadas registro de usuarios, pagos, analítica, servicios externos o
funcionalidades que el producto no necesite.

---

## 5. Arquitectura

### 5.1 Antes de elegir

Documenta brevemente:

- Componentes existentes y sus responsabilidades.
- Flujo de datos entre interfaz, lógica, almacenamiento y servicios externos.
- Límites de confianza: navegador/dispositivo, servidor, base de datos,
  proveedor externo y CI/CD, cuando existan.
- Decisiones que impacten mantenimiento, seguridad, costo o despliegue.

Prefiere la solución más sencilla que satisfaga los requisitos actuales.
No introduzcas microservicios, colas, cachés ni abstracciones por costumbre.

### 5.2 Reglas de diseño

- Separa la lógica de negocio de detalles de interfaz, red y almacenamiento.
- Mantén dependencias y responsabilidades explícitas.
- Evita duplicar reglas de negocio en lugares que puedan divergir.
- Valida datos en cada límite de confianza.
- Usa interfaces o abstracciones cuando faciliten pruebas o sustitución real;
  no crees capas vacías.
- Conserva compatibilidad con clientes y datos existentes, salvo instrucción
  explícita o plan de migración.
- No reestructures todo el repositorio para resolver un cambio pequeño.

### 5.3 Decisiones importantes

Para una decisión arquitectónica relevante, registra en
`docs/decisions/` o en el lugar que ya use el proyecto:

- Contexto y problema.
- Alternativas consideradas.
- Decisión y motivo.
- Consecuencias, costos y riesgos.
- Qué evidencia podría justificar cambiarla.

---

## 6. Configuración y secretos

### 6.1 Clasificación

Antes de agregar una variable, clasifícala:

| Tipo | Ejemplo | Tratamiento |
|---|---|---|
| Configuración pública | URL pública, idioma | Puede llegar al cliente si es intencional |
| Configuración interna | nombre de servicio, puerto | Según el entorno; no asumir que es secreta |
| Secreto | contraseña, token, clave privada | Solo en componentes autorizados |
| Identificador público | ID de cliente OAuth, cuando el proveedor lo indique | No tratarlo como contraseña |
| Datos personales | correo, nombre, identificadores | Minimizar acceso y retención |

Una variable con nombre “PUBLIC” o incluida en el bundle del frontend debe
considerarse visible para cualquier usuario. Ocultarla en la interfaz no
la convierte en secreta.

### 6.2 Reglas para la IA

- Nunca solicites al usuario que pegue secretos en el chat.
- Nunca pongas credenciales reales en código, documentación, ejemplos,
  commits, capturas, logs o salidas de pruebas.
- Nunca imprimas archivos de entorno o respuestas completas que puedan
  contener credenciales.
- No leas valores secretos salvo que sea imprescindible y esté autorizado;
  normalmente basta con verificar si existe el nombre de la variable.
- No incluyas secretos en URLs, argumentos de comandos ni reportes.
- No subas archivos locales de configuración a servicios de análisis.
- Si necesitas una credencial, explica dónde debe configurarla el usuario
  y proporciona solamente el nombre y los permisos mínimos requeridos.
- No inventes valores funcionales ni uses credenciales de producción en pruebas.

### 6.3 Entornos

Mantén separados desarrollo, pruebas y producción:

- Desarrollo: variables locales ignoradas por Git o gestor local de secretos.
- CI: secretos limitados al job que los necesita.
- Producción: gestor de secretos o mecanismo seguro del proveedor.
- Cada entorno usa credenciales y recursos independientes cuando sea posible.
- Las credenciales deben tener permisos mínimos, propietario y procedimiento
  de rotación.
- Prefiere credenciales temporales o identidad federada cuando esté disponible.

Crea o actualiza un archivo de ejemplo con nombres y valores ficticios seguros.
Documenta para cada variable:

| Nombre | Entorno | Obligatoria | Uso | Quién la configura |
|---|---|---|---|---|
| EJEMPLO_API_KEY | servidor | sí, si se usa el servicio | autenticar API | operador |

No asumas que todas las variables se necesitan en todos los entornos.

### 6.4 Validación de configuración

- Verifica al iniciar los componentes que realmente requieren la variable.
- Indica el nombre de las variables faltantes sin mostrar sus valores.
- No uses valores por defecto inseguros para secretos de producción.
- Permite ejecutar pruebas locales con credenciales ficticias o mocks cuando
  el proveedor no sea necesario.
- Comprueba que `.gitignore` excluya archivos sensibles pertinentes; recuerda
  que ignorar un archivo no deja de rastrearlo si ya estaba versionado.

### 6.5 Si detectas una filtración

1. No reproduzcas el valor del secreto.
2. Informa dónde se encontró, sin mostrarlo.
3. Considera la credencial comprometida, aunque se haya borrado después.
4. Indica que debe revocarse o rotarse con el proveedor correspondiente.
5. Revisa posibles usos y registros de acceso, cuando estén disponibles.
6. Evalúa limpiar el historial y otras copias después de la revocación.
7. No reescribas el historial compartido ni elimines archivos sin autorización.

---

## 7. Git y GitHub

### 7.1 Trabajo en el repositorio

- Inspecciona el estado antes de editar.
- Haz cambios coherentes y de alcance limitado.
- No hagas commits, pushes, merges, releases ni cambios de configuración
  remota salvo que la tarea lo autorice.
- No uses comandos destructivos para descartar cambios del usuario.
- Revisa el diff antes de entregar.
- No agregues dependencias sin comprobar su necesidad y compatibilidad.
- Conserva y actualiza el archivo de bloqueo del gestor de paquetes.

### 7.2 Protección del repositorio

Cuando el proyecto utilice GitHub, documenta o propone, según los permisos
disponibles:

- Protección de la rama principal y revisiones de pull requests.
- Comprobaciones de CI obligatorias.
- Alertas de dependencias y escaneo de secretos, si están disponibles.
- Protección adicional para entornos de despliegue sensibles.
- Permisos mínimos para colaboradores y automatizaciones.

Distingue lo que configuraste de lo que solo recomiendas. No afirmes que una
protección está activa sin verificarla.

### 7.3 GitHub Actions

Para cada workflow:

- Define eventos, alcance y permisos explícitos.
- Comienza con `permissions: contents: read` o menos, según necesidad.
- Concede permisos adicionales únicamente al job que los necesita.
- Fija acciones externas a un SHA completo revisado e indica su versión
  mediante un comentario cuando sea útil.
- Evita ejecutar código de pull requests no confiables en jobs privilegiados.
- No uses `pull_request_target` para ejecutar código del PR con secretos.
- Trata títulos, ramas y otros datos del evento como entrada no confiable;
  no los interpolas directamente en scripts de shell.
- No expongas secretos en artefactos, cachés, logs o imágenes.
- Separa CI de despliegue y limita el despliegue a eventos autorizados.
- Usa entornos protegidos y OIDC para despliegue cuando el proveedor y la
  configuración lo permitan.
- Comprueba que el workflow coincida con los comandos reales del proyecto.

No supongas que un secreto de GitHub Actions estará disponible en la
aplicación desplegada: son entornos distintos y requieren configuración propia.

---

## 8. Seguridad de la aplicación

Adapta estas medidas a la arquitectura real:

- Valida entradas externas en el servidor o frontera correspondiente.
- Usa consultas parametrizadas y evita construir comandos con entrada externa.
- Comprueba autorización en el servidor para cada operación protegida.
- Aplica mínimo privilegio a usuarios, servicios y credenciales.
- Configura CORS según los orígenes necesarios; CORS no reemplaza autorización.
- En operaciones sensibles, considera límites de frecuencia y auditoría.
- Evita registrar contraseñas, tokens, cookies o datos personales innecesarios.
- Devuelve errores seguros al cliente y conserva detalles útiles solo en
  registros internos debidamente protegidos.
- Protege cargas de archivos según tipo, tamaño y ubicación, si existen.
- Si se usan cookies de sesión, configura sus atributos de seguridad y
  protección CSRF según la arquitectura.
- Usa bibliotecas mantenidas para autenticación y criptografía; no diseñes
  algoritmos propios.

Contraseñas de usuario: almacena hashes con un algoritmo apropiado para
contraseñas y parámetros actuales; no cifrado reversible.

Si la aplicación necesita guardar un token de un proveedor para usarlo más
tarde, evalúa cifrado en reposo con claves gestionadas por separado, control
de acceso, rotación y revocación. Un hash no sirve si debe recuperarse el token.

---

## 9. Datos y migraciones

Cuando exista persistencia:

- Identifica qué datos son sensibles y cuánto tiempo deben conservarse.
- Usa migraciones versionadas compatibles con el entorno existente.
- Añade restricciones e índices según los casos de uso reales.
- Evita operaciones destructivas sin plan de respaldo y recuperación.
- Considera compatibilidad entre versiones durante despliegues graduales.
- No uses datos de producción para pruebas salvo autorización y tratamiento
  adecuado.
- Documenta cómo restaurar una copia y, cuando sea posible, verifica el proceso.

---

## 10. Dependencias y cadena de suministro

- Usa el gestor y archivo de bloqueo existentes.
- Revisa mantenimiento, licencia y tamaño antes de agregar una dependencia.
- Instala versiones reproducibles según el sistema del proyecto.
- Ejecuta las comprobaciones de vulnerabilidades disponibles.
- Evalúa si una alerta es aplicable antes de actualizar o ignorar.
- No ejecutes scripts remotos descargados sin revisarlos y sin autorización
  cuando implique acceso o cambios fuera del alcance.

---

## 11. Pruebas y calidad

Elige pruebas según el riesgo:

- Lógica de negocio: pruebas unitarias de casos normales y límites.
- Integraciones: errores del proveedor, respuestas inesperadas y tiempos de espera.
- Autorización: acceso permitido y denegado entre roles o propietarios.
- Flujos principales: pruebas de integración o de extremo a extremo si aportan valor.
- Regresiones: reproduce el fallo antes de corregirlo cuando sea viable.

Ejecuta, si existen y son pertinentes:

1. Formato y análisis estático.
2. Comprobación de tipos.
3. Pruebas relacionadas con el cambio.
4. Compilación.
5. Comprobaciones de seguridad disponibles.

No inventes comandos. Descúbrelos en el proyecto. Si una comprobación falla,
corrige la causa dentro del alcance o comunica el fallo y su impacto. Si no
puedes ejecutarla, indícalo explícitamente.

---

## 12. Despliegue y operación

Cuando la tarea incluya despliegue:

- Identifica proveedor, ambiente, versión y responsables.
- Comprueba configuración, secretos y conectividad sin exponer sus valores.
- Documenta pasos de despliegue, verificación posterior y reversión.
- Considera migraciones de datos y compatibilidad entre versiones.
- Define registros y métricas útiles sin información sensible.
- No publiques, generes costos ni alteres producción sin autorización.

Un build exitoso no demuestra por sí solo que el despliegue funciona.

---

## 13. Formato de entrega

Al terminar, responde con:

1. **Resultado:** comportamiento implementado o problema resuelto.
2. **Cambios:** archivos o componentes principales y motivo.
3. **Verificación:** comandos ejecutados y resultado real.
4. **Configuración pendiente:** nombres de variables o pasos manuales, sin valores.
5. **Riesgos o límites:** solo los relevantes y comprobados.
6. **Siguiente paso:** únicamente si se necesita para completar el objetivo.

Si la tarea era solo diagnóstico o revisión, entrega hallazgos y evidencia;
no modifiques el proyecto salvo que también se haya solicitado una corrección.
