# ADR-0004: Sin persistencia de datos de casos

- **Estado:** Aceptado
- **Fecha:** 2026-12-01

## Contexto
El usuario exige que los datos de entrada y salida **no se guarden en ningún sitio** fuera del canal de comunicación (Telegram).

## Decisión
- Los casos se procesan **en memoria** o en una carpeta temporal por caso, que se **borra al responder** (también si hay error).
- **No hay base de datos** ni historial de casos.
- Los **registros técnicos** (logs) no contienen datos personales: ni nombres, ni direcciones, ni teléfonos, ni correos, ni números de póliza o claim, ni fotos. Solo identificadores técnicos, tiempos y tipos de error.
- **API de Claude:** el texto del caso y las fotos del medidor se envían para su procesamiento. Anthropic aplica su política estándar de retención de la API, que el usuario acepta. El contrato firmado **no** se envía (ADR-0003). Si en el futuro se exige retención cero, habrá que gestionarlo con Anthropic.
- **Telegram:** conserva el historial del chat. El usuario lo acepta como canal.
- Los casos de ejemplo de `data/private/` se usan solo en desarrollo y pruebas, nunca en producción, y no van al repositorio.

## Consecuencias
- ➕ Superficie de datos mínima.
- ➖ No se puede reprocesar ni consultar un caso antiguo: hay que reenviarlo. Es coherente con el alcance de la v1.
- ➖ Depurar errores es más difícil sin datos. Mitigación: avisos detallados al usuario en el chat, que sí conserva el contexto.
