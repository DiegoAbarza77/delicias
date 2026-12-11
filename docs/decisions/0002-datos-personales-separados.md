# 0002 — Datos personales separados para análisis y machine learning

Fecha: 2026-12-11 · Estado: aceptada · Relacionada con: 0001

## Contexto y problema
Se quiere conservar el historial de pedidos para dashboards y modelos de machine learning. Los pedidos
contienen datos personales (nombre, teléfono, dirección, textos libres, fotos).

## Decisión
- `customers` (nombre, teléfono único) está aparte de `orders`, que solo guarda `customer_id`.
- La vista `analytics_orders` (con `security_invoker`) expone producto, porciones, estado, montos, fechas y
  `customer_id` seudónimo; **excluye** nombre, teléfono, dirección y textos libres (sabor, dedicatoria, alergias),
  porque pueden contener datos personales.
- Las fotos de clientes no se usan para entrenar sin permiso expreso.
- `analytics_orders` no es accesible con la llave pública (se revocan privilegios a `anon`/`authenticated`).

## Consecuencias
- Un modelo o dashboard debería leer solo `analytics_orders`, con una credencial de solo lectura propia (por crear).
- La dirección de entrega queda en `orders` (se necesita para operar); no está en la vista de análisis.

## Riesgos residuales
- `customer_id` + fecha + producto podrían reidentificar a alguien con conocimiento externo: es seudonimización, no anonimización.
- Sin definir: aviso de privacidad, tiempo de retención y proceso de borrado a pedido del cliente.
- La fusión de clientes se hace por teléfono exacto; "+56 9…" y "9…" cuentan como clientes distintos.

## Cómo revertir
Es una migración de esquema: antes de cambiarla, respaldo y prueba sobre una copia.
