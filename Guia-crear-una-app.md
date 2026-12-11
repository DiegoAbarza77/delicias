# Guía para crear una app: arquitectura, seguridad y decisiones

Guía general y reutilizable, escrita a partir de lo que se hizo (y de lo que se hizo mal) en esta app de gastos.
Sirve de lista de verificación para cualquier app con usuarios y datos sensibles.

> **Esto es una guía, no un certificado.** Que un punto esté en la lista no significa que esté cumplido: cada punto
> necesita evidencia (una prueba, una captura, un comando). Las versiones de OWASP, ASVS, CWE o NIST cambian:
> **consúltalas en su fuente oficial** antes de declarar cumplimiento. Ninguna app es "invulnerable".

---

## 1. Cómo trabajar (el método)

1. **Entender antes de tocar.** Leer el código existente, el estado de Git y las decisiones anteriores.
2. **Plan antes de cambios.** Qué se hará, qué archivos, qué riesgos, cómo se revierte. Esperar aprobación.
3. **Cambios pequeños y verificables**, uno a la vez, cada uno con su prueba.
4. **Probar de verdad.** Pruebas automáticas + comprobación en el entorno real (navegador o dispositivo).
   No decir "listo" sin ejecutarlo. Diferenciar *ejecutado*, *pendiente* y *fallido*.
5. **Revisar el diff** antes de confirmar. Un commit por cambio lógico, solo con autorización.
6. **Documentar decisiones** (sección 9) y dejar el estado real, no el deseado.
7. **Informar riesgos residuales.** Lo que quedó sin cubrir se dice, no se esconde.

**Formato de entrega sugerido:** Resultado · Cambios · Verificación · Configuración pendiente · Riesgos · Siguiente paso.

### Fases de un proyecto

| Fase | Contenido |
|---|---|
| 0 | Requisitos y alcance (¿personal o público? ¿qué datos? ¿qué NO hará la app?) |
| 1 | Arquitectura y modelo de amenazas |
| 2 | Tecnologías y dependencias (con informe previo) |
| 3 | Diseño de base de datos |
| 4 | Autenticación y autorización |
| 5 | Backend |
| 6 | Frontend |
| 7 | Funcionalidades del negocio |
| 8 | Pruebas funcionales y de seguridad |
| 9 | Revisión independiente |
| 10 | Endurecimiento y despliegue |
| 11 | Mantenimiento y monitoreo |

Pedir aprobación antes de pasar a la siguiente fase.

---

## 2. Decisiones de alcance (se toman primero porque lo cambian todo)

| Pregunta | Por qué importa |
|---|---|
| ¿Uso personal/familiar o público con usuarios reales? | Define el nivel de rigor, si hace falta MFA, HTTPS, base de datos con roles y revisión externa |
| ¿Qué datos maneja y cuáles NO debe guardar? | Menos datos = menos riesgo. (Ej.: la app de gastos **no guarda dinero ni credenciales bancarias**) |
| ¿Quién puede ver qué? ¿Hay administradores? ¿Ven datos de otros? | Decide el modelo de permisos y la privacidad |
| ¿Se permiten dependencias nuevas? | Cada paquete es superficie de ataque |
| ¿Cuál es el canal de recuperación de cuenta? | Sin correo, la recuperación la hace una persona |

**Regla:** minimización de datos. Si no hace falta, no se pide, no se guarda, no se registra en logs.

---

## 3. Arquitectura

### Capas (el flujo de un pedido)

```
Cliente (app móvil / web)
   │  HTTPS
Proxy inverso (TLS, límites, cabeceras)
   │
API → [cabeceras/CORS/límites] → [autenticación] → [validación] → [autorización] → [negocio] → [datos]
                                                                                              │
                                                                          Base de datos + respaldos cifrados
                                                                                              │
                                                                            Auditoría (solo se agrega)
```

### Principios

- **El cliente no es de confianza.** Todo se valida y autoriza en el servidor, aunque la pantalla ya lo haya validado.
- **Denegar por defecto.** Una ruta nueva es privada hasta que se decida lo contrario.
- **Un solo punto** de autenticación y de autorización, no uno por ruta.
- **Los cálculos de negocio viven en el servidor** (balances, totales, estados). El cliente solo los muestra.
- **Un solo archivo habla con el servidor** en el cliente (`api.ts`): facilita cambiar la URL, el token y el manejo de errores.
- **Mínimo privilegio:** cada rol, cuenta de base de datos y token puede hacer lo imprescindible.
- **Falla cerrado (fail secure):** ante un error se niega el acceso, no se concede.
- **Separar entornos:** desarrollo, pruebas y producción con credenciales distintas.

### Qué elegir y por qué (criterios, no marcas)

| Decisión | Criterio |
|---|---|
| Base de datos | Archivo (SQLite): simple, un servidor, sin roles ni RLS. Servidor (PostgreSQL): roles de mínimo privilegio, RLS, TLS, respaldos continuos. Para público, la segunda |
| Sesiones | Tokens opacos con hash en base (fáciles de revocar) suelen ser mejores que JWT para una app propia. JWT solo si hay varios servicios que validan sin consultar |
| Web vs móvil | Web: cookie `HttpOnly; Secure; SameSite` + CSRF. Móvil: almacén seguro del sistema + cabecera `Authorization` |
| Dependencias | Preferir la biblioteca estándar y paquetes pequeños, muy usados y mantenidos |
| Dinero | **Enteros** (unidad mínima) o decimales exactos. Nunca `float` |

### Datos financieros

- Montos como enteros; máximo razonable por monto; validar moneda y fechas.
- Totales y balances calculados en el servidor, dentro de transacciones.
- **Idempotencia** en operaciones que no deben repetirse (crear un cobro, registrar un pago): una clave única por intento.
- Registrar quién cambió qué y cuándo (auditoría). No guardar CVV ni datos de tarjeta innecesarios.
- Exportaciones (CSV): neutralizar celdas que empiecen con `= + - @` (inyección de fórmulas) y verificar permisos.

---

## 4. Modelo de amenazas (hacerlo antes de programar)

Para cada flujo de datos y cada límite de confianza, repasar **STRIDE**:

| Letra | Pregunta | Ejemplo |
|---|---|---|
| **S**poofing | ¿Alguien puede hacerse pasar por otro? | Credenciales robadas, token robado |
| **T**ampering | ¿Pueden alterar datos? | Cambiar un monto desde el cliente, editar la base |
| **R**epudiation | ¿Alguien puede negar lo que hizo? | Un admin borra y lo niega: falta auditoría |
| **I**nformation disclosure | ¿Se filtra algo? | IDOR, logs con datos, errores con trazas |
| **D**enial of service | ¿Pueden tumbar el servicio? | Fuerza bruta de hashes, cuerpos enormes |
| **E**levation of privilege | ¿Un usuario gana permisos? | Mass assignment, rutas admin sin guardia |

Documentar: activos críticos, superficie de ataque, atacantes posibles (curioso, externo, interno, con malware),
impacto y probabilidad, mitigación y **riesgo residual**. Si una amenaza no aplica, escribir por qué.

---

## 5. Lista de verificación de seguridad

Marca cada punto **solo con evidencia**.

### 5.1 Control de acceso (el fallo más común)
- [ ] Toda ruta privada exige sesión y comprueba **propiedad del recurso** (`WHERE id = ? AND usuario_id = ?`).
- [ ] Nunca se confía en ids de usuario, roles o permisos enviados por el cliente.
- [ ] Rutas de administración con guardia de rol; los admins no ven datos privados sin necesidad (mínimo privilegio).
- [ ] Listas permitidas de campos (evita *mass assignment*).
- [ ] Pruebas: el usuario A no puede leer, editar, borrar ni exportar lo del usuario B, **aunque conozca el id**.
- [ ] Los UUID no reemplazan la autorización.

### 5.2 Autenticación
- [ ] Contraseñas con hash lento y con sal única (Argon2id, o scrypt/bcrypt bien configurados). Nunca en texto plano ni algoritmo propio.
- [ ] Contraseñas largas permitidas (con tope para evitar hashes gigantes); mínimo razonable (12) y lista de contraseñas comunes.
- [ ] Mensajes de error iguales para "correo inexistente" y "contraseña incorrecta"; tiempo parecido (hash de relleno).
- [ ] Límite de intentos **por IP y por cuenta**, persistente, con espera progresiva.
- [ ] Recuperación con token aleatorio, temporal y de un solo uso (o un proceso humano verificado).
- [ ] MFA (idealmente obligatorio para administradores); passkeys si es viable.
- [ ] Reautenticación para acciones críticas (cambiar contraseña, borrar cuenta, acciones de admin).

### 5.3 Sesiones y tokens
- [ ] Token aleatorio de ≥ 256 bits; en la base solo su **hash**.
- [ ] Expiración por inactividad y tope absoluto; cierre de sesión que invalida de verdad; revocar por dispositivo.
- [ ] Cambiar contraseña cierra las demás sesiones; suspender una cuenta corta el acceso al instante.
- [ ] Web: cookie `HttpOnly; Secure; SameSite`, protección CSRF. **No** guardar tokens en `localStorage`.
- [ ] Móvil: almacén seguro del sistema (Keychain/Keystore).
- [ ] Si se usa JWT: validar firma, algoritmo permitido, emisor, audiencia y expiración; vida corta; sin datos sensibles dentro.

### 5.4 Entradas, validación y base de datos
- [ ] Todo se valida en el **servidor** con tipos, longitudes, rangos y formatos (ids, fechas, meses, enums).
- [ ] Consultas **siempre parametrizadas**; nunca concatenar entrada en SQL. Campos de orden/filtro dinámicos solo desde una lista permitida.
- [ ] Límites de tamaño de cuerpo, de listas (paginación con máximo) y de tiempo (timeouts).
- [ ] Claves foráneas, `CHECK`, transacciones; migraciones versionadas con **respaldo previo** y prueba sobre una copia.
- [ ] Cuenta de base de datos de la app sin privilegios de administración; la base no es pública.
- [ ] Respaldos cifrados y **restauración probada**.
- [ ] Nunca ejecutar operaciones destructivas sobre datos reales sin autorización; las pruebas usan una base temporal.

### 5.5 API y red
- [ ] HTTPS obligatorio (TLS moderno) y HSTS cuando ya hay HTTPS.
- [ ] CORS con **lista explícita** de orígenes (nunca `*` con credenciales).
- [ ] Cabeceras: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`/`frame-ancestors`,
      `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`,
      `Cache-Control: no-store` para datos sensibles. Probar que no rompan nada.
- [ ] Errores genéricos al cliente; el detalle solo en el registro del servidor. Sin trazas en producción.
- [ ] Servidor escucha solo en local por defecto; exponerlo es una decisión consciente.
- [ ] Detrás de un proxy: configurar confianza en el proxy (para ver la IP real) **solo** si existe el proxy.
- [ ] Sin endpoints de depuración ni documentación interna expuestos.

### 5.6 Frontend
- [ ] Salida codificada según el contexto; nada de `eval`, `new Function`, `innerHTML`/`dangerouslySetInnerHTML` con contenido no confiable.
- [ ] Sin secretos en el código cliente (las variables públicas del bundle son visibles para todos).
- [ ] CSP en la web; sin scripts de terceros innecesarios; protección contra clickjacking.
- [ ] No registrar datos financieros ni tokens en la consola.
- [ ] La validación del cliente es comodidad, no seguridad.

### 5.7 Secretos y criptografía
- [ ] Solo bibliotecas criptográficas reconocidas (`node:crypto`, etc.); nada inventado.
- [ ] Secretos fuera del repositorio, de los logs y de las imágenes; `.env.example` sin valores reales.
- [ ] Gestor de secretos en producción; rotación planificada.
- [ ] Detección automática de secretos en el repositorio (y en el historial).
- [ ] Nunca desactivar la validación de certificados para "arreglar" un error.

### 5.8 Cadena de suministro
Antes de instalar un paquete: justificar la necesidad, comprobar que es el oficial (¡typosquatting!), mantenedor,
avisos conocidos (OSV, NVD, GitHub Advisory), dependencias transitivas, scripts de instalación, licencia y
mantenimiento. **Presentar informe y pedir autorización.** Después: auditar, revisar el archivo *lock*, generar un SBOM
y no forzar actualizaciones sin analizar el impacto.

### 5.9 Archivos (si se permiten subidas)
- [ ] Validar extensión, MIME y **contenido real**; límites de tamaño y cantidad; nombres generados por el servidor.
- [ ] Guardar fuera de carpetas públicas; no ejecutables; autorización en cada descarga; enlaces temporales.
- [ ] Procesar documentos no confiables aislados; prevenir *zip bombs* y *path traversal*; quitar metadatos.

### 5.10 Registro, auditoría y detección
- [ ] Registrar: inicios de sesión (éxito y fallo), cambios de contraseña/permisos, accesos denegados, exportaciones, acciones de admin.
- [ ] **Nunca** registrar contraseñas, tokens completos, secretos ni datos financieros innecesarios.
- [ ] Auditoría que solo se agrega (con integridad); retención definida; alertas ante patrones anómalos.

### 5.11 Despliegue
- [ ] Servicios sin privilegios de administrador; contenedores oficiales, no privilegiados; puertos mínimos.
- [ ] Entornos separados; CI/CD con permisos mínimos; respaldos y recuperación ante desastres probados.
- [ ] **No desplegar públicamente sin autorización expresa.**
- [ ] No exponer el socket de Docker ni servicios internos.

---

## 6. Amenazas habituales: qué las frena

| Amenaza | Defensa principal |
|---|---|
| SQL/NoSQL/comando/plantilla | Consultas parametrizadas, sin concatenar, sin ejecutar texto del usuario |
| XSS (reflejado, almacenado, DOM) | Codificar la salida, CSP, no usar `innerHTML` con datos de usuarios |
| CSV/fórmulas | Prefijar `'` a celdas que empiecen con `= + - @` |
| Fuerza bruta / *credential stuffing* / *spraying* | Límites por IP y cuenta, MFA, contraseñas filtradas, bloqueo progresivo |
| Enumeración de cuentas | Mensajes y tiempos iguales; en registro abierto es difícil de eliminar del todo → limitar y documentar |
| *Session hijacking/fixation*, replay | Tokens aleatorios, rotación al elevar privilegios, HTTPS, expiración |
| IDOR/BOLA/BFLA/BOPLA | Propiedad en cada consulta, guardias por rol, listas permitidas de campos |
| CSRF | Cookie `SameSite` + token CSRF (solo si hay cookies; con `Authorization` explícito no aplica) |
| SSRF / *open redirect* | No hacer pedidos a URLs del usuario; listas de destinos permitidos |
| *Path traversal* | No construir rutas con texto del usuario; nombres generados |
| *Race conditions* | Transacciones, restricciones únicas, idempotencia |
| ReDoS / abuso de recursos | Evitar expresiones regulares vulnerables, límites de tamaño/tiempo/concurrencia |
| *Clickjacking* | `frame-ancestors 'none'` / `X-Frame-Options` |
| Prototype pollution / deserialización | No fusionar objetos del usuario a ciegas; solo JSON y esquemas |
| Cadena de suministro | Sección 5.8 |
| Manipulación de la lógica financiera | Cálculos en el servidor, enteros, idempotencia, auditoría |

Si una amenaza no aplica (por ejemplo, no hay subida de archivos), **escribir por qué** en el modelo de amenazas.

---

## 7. Pruebas

| Tipo | Qué comprueba | Herramientas habituales |
|---|---|---|
| Unitarias e integración | La lógica y las rutas | Ejecutor de pruebas del lenguaje |
| **Autorización** | A no ve lo de B; usuario normal no entra a admin; sesión vencida/revocada no entra | Pruebas propias (las más importantes) |
| Inyección y XSS | Entradas maliciosas no hacen daño | Casos reproducibles + fuzzing |
| Cabeceras y CORS | Presentes y con los valores esperados | Pruebas automáticas + navegador real |
| Lógica financiera | Montos exactos, sin duplicados, totales correctos | Pruebas propias |
| SAST / DAST / SCA / secretos | Código, app en ejecución, dependencias, claves filtradas | Semgrep, CodeQL, OWASP ZAP, OSV-Scanner, `pnpm audit`, Gitleaks, Trivy |
| Restauración de respaldos | Que el respaldo realmente sirve | Prueba periódica |

Reglas: probar ataques **solo** en entornos locales y autorizados, con datos ficticios. Una prueba que falla se arregla;
**no se desactiva un control para que pase**. Reportar honestamente: ejecutadas, pendientes, fallidas.

Casos mínimos: inyección SQL sin efecto · XSS sin ejecución · aislamiento entre usuarios · rutas admin cerradas ·
sesión vencida/revocada rechazada · token manipulado rechazado · intentos repetidos limitados · errores sin detalles
internos · montos no manipulables desde el cliente · solicitudes duplicadas sin efecto doble · sin secretos en el
repositorio · respaldo restaurable.

---

## 8. Criterios de "terminado"

Una funcionalidad está terminada cuando: funciona · valida entradas · controla permisos · tiene pruebas relevantes ·
pasó la revisión de seguridad · no causa regresiones · está documentada · sus riesgos residuales están identificados.
Una vulnerabilidad crítica o alta sin resolver **bloquea el despliegue**. Toda excepción necesita justificación,
control compensatorio, responsable y aprobación humana.

---

## 9. Cómo registrar decisiones

Un archivo por decisión en `docs/decisions/NNNN-titulo.md`:

```markdown
# NNNN — Título corto

Fecha · Estado (propuesta / aceptada / reemplazada por NNNN) · Relacionada con: …

## Contexto y problema
Qué pasaba y por qué había que decidir.

## Alternativas consideradas
| Opción | Ventaja | Desventaja |

## Decisión
Qué se eligió, con los detalles que cambian el código.

## Consecuencias
Qué cambia para quien desarrolla y para quien usa. Pruebas que lo respaldan.

## Riesgos residuales
Lo que NO queda cubierto.

## Cómo revertir
```

Las decisiones **no se borran**: si cambian, la nueva reemplaza a la anterior y se enlazan (ver 0003 → 0004).

### Documentos que debe tener un proyecto serio

`README` · `SECURITY` (cómo reportar fallos) · `ARCHITECTURE` · `THREAT_MODEL` · `SECURITY_CHECKLIST` ·
`SECURITY_AUDIT` · `DEPENDENCY_AUDIT` · `PRIVACY` · `TESTING` · `INCIDENT_RESPONSE` · `CHANGELOG` · `AGENTS`.
Deben reflejar el **estado real**, no solo lo planificado.

---

## 10. Lecciones aprendidas en esta app (para no repetirlas)

| Qué pasó | Lección |
|---|---|
| Se empezó sin login y con el servidor abierto a la red | Seguridad desde el diseño: añadir login "después" obliga a migrar datos y a heredarlos con cuidado |
| Los montos se guardaron como `REAL` | Decidir enteros desde el primer día; migrar dinero después es riesgoso |
| `cors()` abierto y sin cabeceras | Un valor por defecto cómodo no es un valor por defecto seguro; ver decisión 0005 |
| La web guarda el token en `localStorage` | Funciona, pero un XSS lo roba; usar cookie `HttpOnly` en web |
| Un test borró/sobrescribió datos reales una vez | Las pruebas **nunca** tocan la base real (`DB_PATH` temporal) y solo borran lo que ellas crearon |
| Metro mostraba código viejo | Reiniciar con `--clear` antes de concluir que "no funciona" |
| React Compiler no trata como *hook* a funciones que no empiezan con `use` | Respetar la convención de nombres |
| El navegador integrado bloquea `alert`/`confirm` | Probar con avisos propios (toast) en vez de cuadros del sistema |
| Hubo que reiniciar contraseñas desde el panel admin | Sin correo de recuperación, el proceso humano debe ser seguro y quedar auditado |
| Pedir ver datos de otros usuarios al admin | Decisión de privacidad explícita (0004), luego revertida por mínimo privilegio |

---

## 11. Reglas de oro (resumen de una página)

1. El servidor decide; el cliente solo muestra.
2. Todo lo que llega es hostil hasta que se valida.
3. Cada consulta filtra por dueño.
4. Secretos fuera del código y de los logs.
5. El dinero es entero y se calcula en el servidor.
6. Una dependencia nueva es un riesgo nuevo: informe y autorización.
7. Probar de verdad; no decir "listo" sin evidencia.
8. Respaldo antes de migrar; restauración probada.
9. Cada decisión queda escrita, con sus riesgos.
10. No desplegar, no hacer *push* y no tocar datos reales sin permiso.
