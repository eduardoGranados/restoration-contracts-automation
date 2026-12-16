# ADR-0002: Telegram (bot) como canal de comunicación

- **Estado:** Aceptado
- **Fecha:** 2026-12-01

## Contexto
Varios usuarios autorizados deben poder enviar un caso (texto + fotos por zona + contrato firmado opcional) y recibir los PDF en respuesta. El equipo ya trabaja con mensajería (WhatsApp).

## Opciones consideradas
- **Telegram (bot):** fotos por zona de forma natural, respuesta inmediata en el mismo chat, autorización por ID de usuario, alta gratuita con @BotFather, sin servidor público (long polling).
- **Email:** agrupar fotos por zona es torpe, la respuesta es lenta, la autorización por remitente es falsificable y hay que leer un buzón (IMAP).
- **WhatsApp Business API:** exige verificar la empresa con Meta y cobra por conversación. Descartado para la v1.

## Decisión
**Bot de Telegram** con *long polling*, que funciona igual en un PC local y en un VPS. Flujo de la v1:

```
/nuevo
<texto del caso>      ← uno o varios mensajes: todo el texto normal es texto del caso
/zona Bedroom         ← o escribir la zona como pie (caption) de la foto o del álbum
[fotos]               ← pertenecen a la última zona indicada
…
[PDF del contrato firmado]   (opcional)
/generar              → PDF + resumen de avisos
```

**Cómo se indica la zona** (revisado el 2026-12-03, decisión del usuario):
- Con `/zona <nombre>` o con el pie de la foto o del álbum.
- Un mensaje de texto suelto **nunca** es una zona. Antes se tomaba como zona un mensaje con solo su nombre, pero una línea corta del texto del caso (un nombre suelto, por ejemplo) se habría tomado por zona sin que nadie lo notara.
- El bot confirma cada zona indicada.

**Otros comandos:**
- `/estado`: qué lleva el caso (caracteres de texto, fotos por zona, contrato).
- `/cancelar`: descarta el caso.
- `/ayuda` (y `/start`): explica el flujo.

**Fotos en los avisos:** las fotos de Telegram no traen nombre, así que el bot las numera por zona en orden de llegada: «Bedroom #3». Si se envían como archivo, se añade el nombre del archivo.

- **Autorización:** lista de IDs de Telegram en la configuración, mantenida a mano por el administrador. Los mensajes de usuarios no autorizados se ignoran.
- **Fotos:** se aceptan tanto como foto (comprimida) como archivo. Si las pruebas muestran que la compresión impide leer el medidor, se exigirán como archivo.
- La lógica de negocio **no depende del canal**: el bot es un adaptador. Cambiar a otro canal en el futuro no afecta a las reglas.

## Consecuencias
- ➕ Experiencia parecida a WhatsApp. El bot puede responder "faltan datos" o con avisos al momento.
- ➖ Telegram conserva el historial del chat en sus servidores. El usuario lo acepta como parte del canal.
- ➖ Límites de la Bot API: archivos de hasta 20 MB de descarga y 50 MB de subida. Es suficiente para estos PDF y fotos.
- Una sesión en memoria por chat. Si el proceso se reinicia, el caso en curso se pierde y hay que repetir `/nuevo`.
