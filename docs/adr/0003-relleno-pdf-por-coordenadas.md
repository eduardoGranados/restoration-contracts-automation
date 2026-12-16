# ADR-0003: Relleno local de PDF planos por coordenadas; firmas intocables

- **Estado:** Aceptado
- **Fecha:** 2026-12-01

## Contexto
- Las 3 plantillas son **PDF planos, sin campos de formulario**.
- El CONTRATO contiene **firmas e iniciales de clientes**. Regla C0: el sistema nunca crea, copia ni mueve firmas. El usuario acepta enviar datos a la API de Claude con la condición de que **las firmas no se usen para nada ajeno**.

## Decisión
1. **Relleno por coordenadas, en local.** Cada plantilla tiene un archivo de configuración con la página, la posición, la fuente, el tamaño y el ancho máximo de cada campo. El código escribe texto sobre el PDF. Si un texto no cabe, se reduce la fuente hasta un mínimo y, si aun así no cabe, se recorta según la regla del campo (p. ej. R8) y se avisa.
2. **CONTRATO solo sobre el PDF firmado que llega en la entrada del caso.** El sistema añade texto encima y no modifica nada más.
3. **El contrato firmado nunca se envía a la API de Claude.** No hace falta: sus datos salen del texto del caso. A Claude solo le llegan el texto del caso y las fotos del medidor.
4. **No hay plantilla de CONTRATO.** El duplicado que llevaba la firma de un cliente se borró. Las coordenadas se miden una vez sobre un contrato de ejemplo y se guardan en configuración.
5. **Librerías (decididas)**, ambas TypeScript/JavaScript para Node.js, de código abierto y ejecutadas en local:
   - **`pdf-lib`** (MIT) para **escribir**: abre el PDF existente, escribe texto en coordenadas con fuente estándar (Times Roman en todos los documentos, regla general 6 de `02`) y mide el ancho del texto para comprobar si cabe.
   - **`pdfjs-dist`** (Apache 2.0, lector de Mozilla) para **leer**: detecta el año impreso del contrato (C8), localiza las etiquetas para ayudar a medir coordenadas y extrae el texto de los PDF generados en la evaluación.
   - Descartadas: PDFKit (no edita PDF existentes), librerías con componentes nativos (instalación compleja), herramientas comerciales (coste innecesario) y librerías de Python (otro lenguaje).

## Consecuencias
- ➕ Las firmas no salen del equipo del usuario, salvo por el propio canal de Telegram.
- ➕ El resultado es determinista: mismos datos, mismo PDF.
- ➖ Hay que medir una vez las coordenadas de cada campo y ajustarlas si cambia una plantilla. Mitigación: una herramienta de prueba que genere un PDF con todos los campos rellenos para revisarlo a ojo.
- Las versiones del formulario en uso tienen los campos en el mismo sitio (confirmado): un único mapa de coordenadas. Si el año impreso no es el año en curso, se avisa (C8).
