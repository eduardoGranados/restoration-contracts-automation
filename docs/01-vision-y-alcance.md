# 01 · Visión y alcance

> Estado: **Revisado** (aprobado por el usuario el 2026-12-02).

## Problema
Para cada reclamo a una aseguradora por daños en una propiedad hay que preparar a mano varios PDF: HOJA DE TRABAJO, TEMPERATURAS y CONTRATO. Los datos salen de un texto informal y de fotos de un medidor de humedad. Hacerlo a mano es lento y provoca errores; los PDF de referencia contienen varios.

## Objetivo de la versión 1 (MVP)
Que una **persona autorizada** envíe al sistema los datos de un caso y reciba de vuelta los **PDF rellenados**, siguiendo las reglas de [02-proceso-actual.md](02-proceso-actual.md) y de [plantillas/](plantillas/).

## Alcance v1 (decidido por el usuario)
- **Un solo flujo:** entrada con formato acordado → PDF de salida + resumen de avisos.
- **Sin revisión dentro del sistema.** Si un resultado sale mal, el usuario vuelve a enviar la entrada y el flujo se repite desde cero. No hay edición ni corrección parcial.
- **Varios usuarios autorizados.** Cada uno recibe la respuesta de su propia solicitud.
- **Sin persistencia:** los datos de entrada y salida **no se guardan en ningún sitio** fuera del canal de comunicación con el usuario.
- **Volumen:** entre 2 y 30 casos por semana.

## Fuera de alcance v1
- Revisión o aprobación de los PDF dentro del sistema.
- Envío automático de documentos a aseguradoras u otros terceros.
- Historial o base de datos de casos.

## Métricas de éxito
- **Exactitud:** 100 % de campos correctos en los casos de evaluación, con los PDF de referencia ya corregidos ([06](06-evaluacion.md)).
- **Lecturas del medidor:** 100 % exactas y ninguna lectura falsa.
- **Coste:** medido por caso tras la evaluación. Estimación: céntimos por caso ([05](05-seguridad-y-costos.md)).
- **Tiempo:** el usuario recibe los PDF en pocos minutos tras `/generar`, frente a la preparación manual actual.

## Decisiones tomadas
- Canal: Telegram, con el flujo `/nuevo` … `/generar` ([ADR-0002](adr/0002-canal-telegram.md)).
- Ejecución: en la computadora del usuario para la v1; un VPS más adelante.
- Enfoque técnico, relleno de PDF y privacidad: [ADR-0001](adr/0001-enfoque-tecnico.md), [ADR-0003](adr/0003-relleno-pdf-por-coordenadas.md), [ADR-0004](adr/0004-sin-persistencia.md).
