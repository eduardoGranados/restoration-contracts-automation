# ADR-0001: Enfoque técnico — flujo de trabajo con la Claude API, sin agente autónomo

- **Estado:** Aceptado
- **Fecha:** 2026-12-01

## Contexto
- El proceso es **fijo y bien especificado**: entrada acordada → extraer datos → aplicar reglas → rellenar PDF. No hay que explorar, decidir qué herramientas usar ni trabajar en varios pasos abiertos.
- Claude solo hace falta para dos tareas que el código no resuelve bien:
  1. **Interpretar el texto libre** del caso y convertirlo en datos estructurados (cliente, póliza, zonas, kits, tarp, ítems de MOLD, peticiones de lecturas inventadas…).
  2. **Leer las fotos del medidor**: decidir si la foto tiene lectura y extraer %RH y °F, incluso con la foto girada.
- Todo lo demás son **reglas deterministas** (R1–R9, H1–H7, C0–C7): ordenar, contar filas, fechas, nombres de archivo, coordenadas. El código las aplica de forma exacta, comprobable y gratuita.
- Requisitos: **sin persistencia** (ADR-0004) y la condición del usuario de que **las firmas no se usen para nada ajeno** (ADR-0003).

## Opciones consideradas
| Opción | Descripción | Valoración |
|--------|-------------|------------|
| **A1. Flujo de trabajo (workflow)** | El código orquesta. Claude se llama en pasos concretos con **salidas estructuradas** (esquemas Zod) y devuelve JSON validado | ✅ Lo más simple, barato y predecible. Cada paso se prueba por separado |
| A2. Agente con Tool Runner | Claude decide el orden y llama a herramientas (`betaZodTool`) | ❌ Autonomía que no aporta nada: el orden ya es fijo. Más coste y menos predecible |
| B. Managed Agents | Anthropic aloja el ciclo y un sandbox | ❌ Guarda sesiones y archivos en la infraestructura de Anthropic hasta que se borran: choca con ADR-0004. Sobra para un flujo fijo |
| C. Claude Agent SDK | Arnés de Claude Code como librería | ❌ Pensado para agentes de código/archivos. Excesivo |

## Decisión
**A1: flujo de trabajo en TypeScript**, con `@anthropic-ai/sdk`:
- Modelo `claude-opus-5-5`, `effort` explícito y adaptive thinking (el modelo no permite desactivarlo).
- **Salidas estructuradas** con esquemas Zod para la extracción del texto y la lectura de cada foto.
- **Fallback del servidor ante rechazos** (`fallbacks`), según lo recomendado para este modelo.
- Las reglas de negocio, el cálculo del Dew Point, el orden y las fechas los hace **el código, no Claude**.

> **Actualización 2026-12-02:** el modelo pasa a ser configurable por llamada entre `claude-sonnet-5-5` y `claude-haiku-5-5` (decisión del usuario; elección según [06](../06-evaluacion.md)). Adaptive thinking y `effort` explícito en ambos. El fallback del servidor ante rechazos solo aplica a Sonnet; en Haiku, un rechazo sin salida válida genera un aviso.

## Consecuencias
- ➕ Coste bajo: unas pocas llamadas por caso (1 para el texto + 1 por foto o por lote de fotos).
- ➕ Las reglas son código con pruebas unitarias. Los casos de ejemplo sirven como pruebas de extremo a extremo.
- ➕ Si en el futuro se añaden pasos más abiertos (p. ej. MOLD más complejo), se puede introducir un agente solo en ese paso.
- ➖ Cada cambio de regla requiere cambiar código. Es aceptable, porque las reglas están documentadas.
- Pendiente: decidir si las **lecturas inventadas** (R4) las genera el código (extrapolación de la tendencia) o Claude. Propuesta: el código, por ser reproducible.
