# Registro de decisiones de arquitectura (ADR)

Cada ADR documenta **una** decisión: contexto, opciones, decisión y consecuencias. Los ADR no se borran: si una decisión cambia, se escribe uno nuevo que reemplaza al anterior.

**Estados:** Propuesto · Aceptado · Rechazado · Reemplazado por ADR-XXXX

| # | Decisión | Estado |
|---|----------|--------|
| [0001](0001-enfoque-tecnico.md) | Flujo de trabajo con la Claude API (Messages API + salidas estructuradas), sin agente autónomo | Aceptado |
| [0002](0002-canal-telegram.md) | Telegram (bot) como canal de comunicación | Aceptado |
| [0003](0003-relleno-pdf-por-coordenadas.md) | Relleno local de PDF planos por coordenadas; firmas intocables | Aceptado |
| [0004](0004-sin-persistencia.md) | Sin persistencia de datos de casos | Aceptado |

## Plantilla

```markdown
# ADR-XXXX: <título>

- **Estado:** Propuesto
- **Fecha:** AAAA-MM-DD

## Contexto
## Opciones consideradas
## Decisión
## Consecuencias
```
