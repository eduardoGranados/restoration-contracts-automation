# 10 · Despliegue en Google Cloud (e2-micro, arranque manual)

> Estado: **Borrador** (2026-12-16), pendiente de probar en una máquina real. Los menús de la consola de Google Cloud cambian a menudo: los nombres pueden no coincidir exactamente.
> No incluir datos reales de clientes en este documento.

Cómo llevar el bot a una máquina virtual **gratuita** de Google Cloud para que no dependa del Mac. Se mantiene la forma de trabajo actual: **tú arrancas y paras el bot a mano**, ahora por SSH. Para dejarlo como servicio que arranca solo, ver [08](08-instalacion-ubuntu.md#6-instalar-el-servicio-systemd).

## Antes de empezar

| Qué | Detalle |
|---|---|
| Cuenta | Una cuenta de Google con **tarjeta** (Google la pide para verificar la identidad y cobrar si se supera lo gratuito) |
| Máquina | **e2-micro** (2 vCPU compartidas, 1 GB de RAM), Ubuntu 24.04 LTS, disco estándar de 30 GB |
| Coste esperado | **0 USD**, dentro del nivel gratuito. El único gasto posible es el tráfico de salida por encima de 1 GB/mes: unos céntimos (sección 9) |
| Red | Solo salida a internet (Telegram y Anthropic). **No hace falta abrir ningún puerto**: el bot usa *long polling* |
| Código | Se descarga del repositorio público de GitHub con `git clone` |
| Desde el Mac | Las plantillas en blanco y el `.env` (no están en el repositorio) |
| Datos | Los contratos, fotos y textos de los casos pasan por la **memoria** del servidor de Google; no se guardan en disco (ADR-0004). Es un cambio respecto al Mac: conviene que el cliente lo sepa |

> ⚠️ **Solo puede funcionar un bot a la vez con el mismo token.** Antes de arrancarlo en Google Cloud, para el del Mac (Ctrl+C). Si no, uno de los dos falla con «Ya hay otro proceso del bot funcionando».

Convenciones de esta guía:
- `$` son órdenes en el **servidor** y `mac$` órdenes en el **Mac**.
- La máquina se llama `bot-restauracion` y está en la zona `us-east1-b`. Si eliges otra, cámbialo en las órdenes.

## Límites del nivel gratuito (lo que hay que respetar)

Solo es gratis si la máquina se crea **exactamente** así:

| Recurso | Gratis al mes | En esta guía |
|---|---|---|
| Máquina | 1 **e2-micro** en `us-west1`, `us-central1` o `us-east1` | e2-micro en `us-east1` (la más cercana a Florida) |
| Disco | 30 GB de disco **estándar** (*Standard persistent disk*) | 30 GB estándar. ⚠️ El que propone la consola por defecto (*Balanced*) **no** es gratis |
| IP externa | Sin confirmar: comprueba en el informe de facturación (sección 9) que no aparece un cargo por la IP | Efímera (la que se asigna sola). Hace falta para que el bot salga a internet |
| Tráfico de salida | 1 GB desde Norteamérica | Fotos a Claude y PDF a Telegram. Fotos grandes reducidas antes de enviarlas ([04](04-agentes-y-herramientas.md#implementación-fase-4-2026-12-02)) |

Al crear la máquina, la consola muestra un precio mensual estimado de varios dólares. Es normal: esa estimación no descuenta el nivel gratuito.

## 1. Cuenta, proyecto y alerta de gasto

1. Entra en [console.cloud.google.com](https://console.cloud.google.com) con tu cuenta de Google y acepta las condiciones. Añade la tarjeta cuando lo pida.
   - Al principio se activa una prueba con 300 USD de crédito para 90 días. Al terminar, hay que **pasar a una cuenta de pago** para seguir usando la máquina; la e2-micro sigue siendo gratis dentro de sus límites.
2. Crea un proyecto: menú superior → **Nuevo proyecto** → nombre `bot-restauracion`.
3. **Alerta de gasto** (importante): menú ☰ → **Facturación** → **Presupuestos y alertas** → **Crear presupuesto**.
   - Proyecto: `bot-restauracion`. Importe: **1 USD**. Avisos al 50 %, 90 % y 100 %.
   - La alerta **solo avisa por correo**: no corta el gasto. Si llega, revisa la sección 9.
4. Activa Compute Engine: menú ☰ → **Compute Engine** → **Habilitar** (tarda un par de minutos).

## 2. Crear la máquina virtual

Menú ☰ → **Compute Engine** → **Instancias de VM** → **Crear instancia**.

La página tiene un **menú lateral con apartados** (consola de diciembre de 2026). Recórrelos en orden:

| Apartado | Qué poner |
|---|---|
| **Configuración de la máquina** (*Machine configuration*) | Nombre `bot-restauracion`. Región `us-east1`, zona `us-east1-b`. Serie **E2**, tipo **e2-micro**. Modelo de aprovisionamiento, si aparece: **Estándar** (no *Spot*) |
| **SO y almacenamiento** (*OS and storage*) | **Cambiar** → sistema **Ubuntu**, versión **Ubuntu 24.04 LTS** (x86/64), tipo de disco **Disco persistente estándar** (*Standard persistent disk*), **30 GB**. ⚠️ El disco por defecto (*Balanced*, 10 GB) **no** es gratis |
| **Protección de datos** (*Data protection*) | **Sin copias de seguridad** (*No backups*): el servidor no guarda datos de casos (ADR-0004) y las copias no son gratis |
| **Redes** (*Networking*) | **No** marques «Permitir tráfico HTTP/HTTPS». Deja la IP externa por defecto (efímera): el bot la necesita para salir a internet |
| **Observabilidad** (*Observability*) | **Desmarca** «Instalar Ops Agent»: gasta memoria y el bot ya tiene su propio registro |
| Seguridad / Avanzado | Sin cambios |

Antes de pulsar **Crear**, revisa el resumen del lateral: debe decir **e2-micro** y **disco persistente estándar de 30 GB**. La estimación mensual (unos 7 USD) no descuenta el nivel gratuito; es normal.

Cuando la máquina aparezca con un ✔ verde, ya está funcionando.

## 3. Conectarse por SSH desde el Mac

Se usa la herramienta `gcloud`, que gestiona las claves SSH sola.

```bash
mac$ brew install --cask google-cloud-sdk     # o el instalador de cloud.google.com/sdk
mac$ gcloud init                              # inicia sesión y elige el proyecto bot-restauracion
mac$ gcloud config set compute/zone us-east1-b
mac$ gcloud compute ssh bot-restauracion      # la primera vez crea tu clave SSH (puedes dejar la frase vacía o poner una)
```

Para salir del servidor: `exit`. También se puede entrar desde el navegador con el botón **SSH** de la lista de instancias, útil si no tienes el Mac a mano.

### 3.1 Entrar desde el móvil (app de Google Cloud o navegador)
La app de Google Cloud para Android y el botón **SSH** del navegador entran con **otro usuario de Linux**, creado a partir de tu cuenta de Google. El bot está en la carpeta del usuario del Mac, y Ubuntu no deja entrar en la carpeta de otro usuario. Hay que pasarse a ese usuario con `sudo`:

```bash
$ sudo ls -d /home/*/restauracion     # solo la primera vez: muestra /home/NOMBRE/restauracion
$ sudo -iu NOMBRE                     # NOMBRE = el usuario del Mac
$ cd ~/restauracion
$ tmux attach -t bot                  # la misma sesión del bot que abriste desde el Mac
```
- Para salir sin parar el bot: **Ctrl+B** y después **D**. Luego `exit` para volver a tu usuario, y otra vez `exit` para cerrar la sesión.
- Arranca y para el bot **siempre como `NOMBRE`** (sección 6). Si lo arrancas con el usuario de la app, quedaría en otra carpeta y en otra sesión de tmux.

## 4. Preparar el servidor (una sola vez)

### 4.1 Actualizar el sistema
```bash
$ sudo apt update && sudo apt upgrade -y
```
Ubuntu en Google Cloud ya trae activados los parches de seguridad automáticos y `tmux`. El cortafuegos de Google solo deja entrar SSH, así que no hace falta `ufw`.

### 4.2 Memoria de intercambio (swap)
Con 1 GB de RAM, un caso grande podría quedarse sin memoria. 2 GB de *swap* en disco lo evitan:
```bash
$ sudo fallocate -l 2G /swapfile
$ sudo chmod 600 /swapfile
$ sudo mkswap /swapfile && sudo swapon /swapfile
$ echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
$ free -h       # «Swap: 2.0Gi»
```

### 4.3 Zona horaria de Florida
El sistema usa la fecha de hoy para el año en curso (F1, C8). Tiene que ser la de Florida:
```bash
$ sudo timedatectl set-timezone America/New_York
$ timedatectl   # «Time zone: America/New_York»
```

### 4.4 Node.js 24
La misma versión que en el Mac, desde el repositorio oficial de NodeSource:
```bash
$ curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
$ sudo bash nodesource_setup.sh
$ sudo apt install -y nodejs
$ node -v       # v24.x
$ rm nodesource_setup.sh
```

## 5. Llevar el bot al servidor

El código se descarga del **repositorio público** y se compila en el servidor. Lo que no está en el repositorio (las plantillas en blanco y el `.env`) se copia aparte desde el Mac. **No se copian** los casos reales ni las evaluaciones.

Repositorio: <https://github.com/eduardoGranados/restoration-contracts-automation>

### 5.1 En el servidor: descargar el código y compilarlo
```bash
$ sudo apt install -y git      # normalmente ya viene instalado
$ git clone https://github.com/eduardoGranados/restoration-contracts-automation.git ~/restauracion
$ cd ~/restauracion
$ npm ci                       # dependencias con las versiones exactas de package-lock.json
$ npm run build                # compila a dist/ (tarda algo más que en el Mac; usa el swap de la sección 4.2)
```
- No hace falta cuenta de GitHub ni clave: el repositorio es público y solo se lee.
- `npm run check` (pruebas y lint) se ejecuta **en el Mac antes de subir** cambios al repositorio. En el servidor no es necesario, aunque también funciona.

### 5.2 Desde el Mac: copiar las plantillas en blanco
Las plantillas no están en el repositorio (son datos del cliente). Desde la carpeta del proyecto en el Mac:
```bash
$ mkdir -p ~/restauracion/data/private/plantillas      # en el servidor
```
```bash
mac$ gcloud compute scp data/private/plantillas/*.pdf bot-restauracion:~/restauracion/data/private/plantillas/
```
```bash
$ ls ~/restauracion/data/private/plantillas/
# HOJADETRABAJO(plantilla).pdf  TEMPERATURAS(plantilla).pdf
```
Solo las plantillas: **nunca** copies `data/private/cases/` ni otras carpetas.

### 5.3 La configuración (`.env`)
El `.env` lleva la clave de Anthropic y el token del bot. Se copia **aparte** y queda legible solo por tu usuario:
```bash
mac$ gcloud compute scp .env bot-restauracion:~/restauracion/.env
```
```bash
$ chmod 600 ~/restauracion/.env
$ ls -l ~/restauracion/.env     # -rw-------
```

## 6. Arrancar y parar el bot (uso diario)

El bot se arranca dentro de **tmux**, una terminal que sigue abierta en el servidor aunque cierres la conexión SSH. Sin tmux, el bot se pararía al desconectarte.

### Arrancar
```bash
mac$ gcloud compute ssh bot-restauracion
$ cd ~/restauracion
$ tmux new -s bot
$ node dist/bot/main.js 2>&1 | tee -a bot.log
```
- Debe aparecer `{"evento":"arranque",…}`. Escribe `/ayuda` al bot desde Telegram: tiene que responder.
- Sal de tmux **sin parar el bot**: pulsa **Ctrl+B**, suelta, y pulsa **D**.
- Ya puedes cerrar la conexión con `exit`: el bot sigue funcionando.

En el servidor no hace falta `caffeinate`: la máquina nunca se duerme. Se usa `node dist/bot/main.js` en vez de `npm start` porque ya se compiló en la sección 5.1 (`npm start` compila otra vez antes de arrancar; también funciona, pero tarda más).

### Ver el registro o parar el bot
```bash
mac$ gcloud compute ssh bot-restauracion
$ tmux attach -t bot        # vuelves a la terminal del bot y ves su registro en directo
```
- Para **pararlo**: **Ctrl+C**. Se cierra de forma ordenada.
- Para salir sin pararlo: **Ctrl+B** y después **D**.

### Comprobaciones rápidas
| Qué | Orden |
|---|---|
| ¿Está funcionando? | `pgrep -fl dist/bot/main.js` (si no imprime nada, está parado) |
| ¿Existe la terminal del bot? | `tmux ls` |
| Últimas líneas del registro sin entrar en tmux | `tail -n 20 ~/restauracion/bot.log` |
| Pararlo sin entrar en tmux | `pkill -f dist/bot/main.js` |

**Registro técnico (`bot.log`):**
- Son las mismas líneas JSON que en el Mac: arranque, caso nuevo, caso generado (fotos, documentos, segundos, tokens y coste) y errores.
- No contiene datos de los casos, solo cifras e IDs de Telegram (docs/05).
- Crece poco a poco. Bórralo de vez en cuando con `rm ~/restauracion/bot.log` (con el bot parado o no, da igual).

**Si Google reinicia la máquina** (mantenimiento, poco frecuente), el bot **no** vuelve a arrancar solo, porque se arranca a mano. Si el bot no responde, entra por SSH y comprueba con `pgrep`. Si quieres que arranque solo, usa el servicio de [08](08-instalacion-ubuntu.md#6-instalar-el-servicio-systemd).

## 7. Actualizar a una versión nueva

1. En el **Mac**: los cambios tienen que estar comprobados (`npm run check` en verde), con commit y subidos a GitHub (`git push`).
2. En el **servidor**, para el bot (sección 6) y actualiza:
```bash
$ cd ~/restauracion
$ git pull                     # descarga los cambios
$ npm ci                       # necesario si cambiaron las dependencias; si no, no pasa nada por repetirlo
$ npm run build
```
3. Arráncalo otra vez (sección 6) y comprueba que aparece `arranque`.

`git pull` no toca el `.env` ni las plantillas: no están en el repositorio. Si cambias algo del `.env` (por ejemplo, un usuario autorizado nuevo), edítalo con `nano ~/restauracion/.env` y reinicia el bot. Si cambian las plantillas en blanco, repite la sección 5.2.

Si `git pull` se queja de cambios locales, es que se editó algún archivo del código en el servidor. Descártalos con `git checkout -- .` (no afecta al `.env` ni a las plantillas) y repite.

## 8. Volver al Mac o desmontarlo

- **Volver a usar el Mac**: para el bot en el servidor (sección 6) y arráncalo en el Mac como siempre.
- **Pausar la máquina sin borrarla**: en la consola, **Instancias de VM** → `bot-restauracion` → **Detener**. Parada no gasta CPU; el disco sigue contando para los 30 GB gratuitos.
- **Borrarlo todo**: **Instancias de VM** → `bot-restauracion` → **Borrar** (borra también el disco).
- Si dejas de usar el servidor o crees que alguien ha accedido a él, **revoca también el token** en @BotFather y la **clave** en la Console de Anthropic.

## 9. Vigilar el coste

- El primer mes, entra en **Facturación** → **Informes** y filtra por el proyecto `bot-restauracion`. Debería ser 0 USD, o céntimos.
- El único concepto que puede crecer es el **tráfico de salida a internet** (*Network Internet Egress*):
  - Un caso con fotos enviadas como foto gasta ~10–15 MB; caben ~70–100 casos en el 1 GB gratuito.
  - Las fotos enviadas **como archivo** se reducen antes de enviarlas a Claude, pero aun así gastan más: pide a los usuarios que las envíen como foto.
  - Por encima de 1 GB se pagan unos 0,10–0,12 USD por GB.
- Los primeros días, comprueba también que no aparece un cargo por la **IP externa** (*External IP*). Si aparece, son unos 3–4 USD/mes.
- Si llega una alerta de presupuesto, revisa el informe. Si el gasto no es tráfico, puede que la máquina o el disco no sean los gratuitos (sección «Límites»).

## 10. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| «Ya hay otro proceso del bot funcionando» | El bot sigue en marcha en el Mac o en otra terminal del servidor | Para el otro (`pgrep -fl dist/bot/main.js`) |
| El bot se para solo con casos grandes | Sin memoria | Comprueba el *swap* (`free -h`, sección 4.2) |
| `npm ci` falla con `sharp` o `canvas` | Versión de Node o arquitectura distinta | `node -v` debe ser v24 y la máquina x86/64 (no Arm) |
| «Falta la plantilla …» | No llegaron las plantillas | `ls ~/restauracion/data/private/plantillas/`; repite la sección 5.2 |
| `git pull` falla por «local changes» | Se editó código en el servidor | `git checkout -- .` y repite (sección 7) |
| `npm run build` se queda sin memoria | Sin *swap* | Comprueba el *swap* (`free -h`, sección 4.2) |
| «Configuración inválida en .env» | `.env` incompleto o mal copiado | Revisa `~/restauracion/.env` (sección 5.3) |
| «Falta EMPRESA_CONTRATO_MOLD en .env» | El `.env` es anterior a esa variable | Añádela con el nombre impreso en el contrato de MOLD (ver `.env.example`) |
| El año del contrato o de la fecha sale mal | Zona horaria | Sección 4.3 |
| `gcloud compute ssh` no conecta | La máquina está detenida | Arráncala en la consola (**Instancias de VM** → **Iniciar**) |

El resto de errores del bot están en «Problemas frecuentes» del [README](../README.md#6-problemas-frecuentes).

## 11. Lista de comprobación

- [ ] Máquina **e2-micro** en `us-east1`, `us-central1` o `us-west1`, con disco **estándar** de 30 GB como máximo.
- [ ] Alerta de presupuesto de 1 USD creada.
- [ ] Sin *Ops Agent* ni copias de seguridad automáticas.
- [ ] *Swap* de 2 GB activo y zona horaria `America/New_York`.
- [ ] Código descargado con `git clone` y compilado (`dist/` existe).
- [ ] En el servidor no hay casos reales (`data/private/` solo tiene `plantillas/`).
- [ ] `.env` con permisos `600`.
- [ ] La clave de Anthropic es de un workspace propio con **límite de gasto mensual**.
- [ ] El bot del Mac está parado: solo un proceso con el mismo token.
- [ ] Prueba completa desde Telegram: `/nuevo`, texto, `/zona`, fotos, `/generar`.
- [ ] Los usuarios saben que **ahora el bot no depende del Mac**, pero sí de que alguien lo arranque tras un reinicio de la máquina.
