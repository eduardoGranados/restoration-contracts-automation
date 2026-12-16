# 08 · Instalación en un servidor Ubuntu

> Estado: **Borrador** (2026-12-03), pendiente de probar en un servidor real.
> Probado para Ubuntu Server 24.04 LTS; debería servir igual en 22.04.
> No incluir datos reales de clientes en este documento.

Cómo dejar el bot de Telegram funcionando en una máquina Ubuntu (un VPS o un equipo propio) en lugar del Mac. Allí funciona como **servicio del sistema**: arranca solo al encender la máquina, se reinicia si se cae y no depende de que haya una terminal abierta.

## Antes de empezar

| Qué | Detalle |
|---|---|
| Máquina | Ubuntu 24.04 LTS, 1 CPU, **2 GB de RAM** (1 GB basta con poco uso), 10 GB de disco |
| Acceso | SSH con un usuario con `sudo` (en esta guía, `admin`) |
| Red | Solo salida a internet (Telegram y la API de Anthropic). **No hace falta abrir ningún puerto de entrada**: el bot usa *long polling* |
| Código | Se descarga del repositorio público de GitHub con `git clone` |
| Desde el Mac | Las plantillas en blanco y el `.env` (no están en el repositorio) |

> ⚠️ **Solo puede funcionar un bot a la vez con el mismo token.** Antes de arrancarlo en Ubuntu, para el del Mac (Ctrl+C). Si no, uno de los dos falla con «Ya hay otro proceso del bot funcionando».

Convenciones de esta guía:
- `servidor` es la IP o el nombre de la máquina Ubuntu.
- `$` son órdenes en el **servidor** y `mac$` órdenes en el **Mac**.

## 1. Preparar el servidor

### 1.1 Actualizar el sistema y protegerlo
```bash
$ sudo apt update && sudo apt upgrade -y
$ sudo apt install -y unattended-upgrades git
$ sudo dpkg-reconfigure -plow unattended-upgrades   # responde «Sí»: parches de seguridad automáticos
```

Cortafuegos: solo SSH de entrada (el bot no necesita nada más):
```bash
$ sudo ufw allow OpenSSH
$ sudo ufw enable
```

Recomendado si es un VPS: entrar por SSH **solo con clave**, sin contraseña. Si ya entras con tu clave, en `/etc/ssh/sshd_config` pon `PasswordAuthentication no` y reinicia SSH:
```bash
$ sudo systemctl restart ssh
```
Antes de cerrar la sesión, comprueba en otra ventana que puedes volver a entrar.

### 1.2 Zona horaria de Florida
El sistema usa la **fecha de hoy** para el año en curso: fecha sin año (F1) y año impreso del contrato (C8). Tiene que ser la de Florida, no la del servidor:
```bash
$ sudo timedatectl set-timezone America/New_York
$ timedatectl   # comprueba «Time zone: America/New_York»
```

### 1.3 Node.js 24
El proyecto necesita Node.js 22 o superior; se usa la versión 24 (LTS), la misma del Mac. Se instala desde el repositorio oficial de NodeSource:
```bash
$ curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
$ less nodesource_setup.sh          # opcional: revisa el script antes de ejecutarlo
$ sudo bash nodesource_setup.sh
$ sudo apt install -y nodejs
$ node -v                            # v24.x
$ rm nodesource_setup.sh
```

### 1.4 Usuario y carpetas del servicio
El bot no funciona con tu usuario ni con `root`. Usa un usuario de sistema propio, sin contraseña y sin acceso por SSH:
```bash
$ sudo adduser --system --group --home /var/lib/restauracion restauracion
$ sudo mkdir -p /opt/restauracion
$ sudo chown restauracion:restauracion /opt/restauracion
```
- `/opt/restauracion`: el código (copia del repositorio), las plantillas y el `.env`.
- `/var/lib/restauracion`: la caché de `npm` del usuario del servicio.
- El bot no guarda datos de casos en disco (ADR-0004).

## 2. Descargar el código y copiar las plantillas

### 2.1 El código, desde GitHub
El código está en el repositorio público <https://github.com/eduardoGranados/restoration-contracts-automation>. Se descarga con el usuario del servicio, directamente en su carpeta:
```bash
$ sudo -u restauracion git clone https://github.com/eduardoGranados/restoration-contracts-automation.git /opt/restauracion
```
No hace falta cuenta de GitHub ni clave: el repositorio es público y solo se lee.

### 2.2 Las plantillas en blanco, desde el Mac
Las plantillas no están en el repositorio (son datos del cliente). Cópialas por SSH. **Nunca** copies `data/private/cases/` ni otras carpetas de `data/private/`.

En el **Mac**, desde la carpeta del proyecto:
```bash
mac$ scp data/private/plantillas/*.pdf admin@servidor:~/
```
En el **servidor**:
```bash
$ sudo -u restauracion mkdir -p /opt/restauracion/data/private/plantillas
$ sudo mv ~/*\(plantilla\).pdf /opt/restauracion/data/private/plantillas/
$ sudo chown -R restauracion:restauracion /opt/restauracion/data
$ ls /opt/restauracion/data/private/plantillas/
# HOJADETRABAJO(plantilla).pdf  TEMPERATURAS(plantilla).pdf
```

## 3. Configuración (`.env`)

El `.env` lleva la clave de Anthropic y el token del bot. Cópialo **aparte**, sin dejarlo en carpetas compartidas ni en el correo:
```bash
mac$ scp .env admin@servidor:~/env-restauracion
```
```bash
$ sudo mv ~/env-restauracion /opt/restauracion/.env
$ sudo chown restauracion:restauracion /opt/restauracion/.env
$ sudo chmod 600 /opt/restauracion/.env     # solo el usuario del servicio puede leerlo (docs/05)
```

Revisa los valores:
```bash
$ sudo -u restauracion nano /opt/restauracion/.env
```
Si prefieres crearlo a mano, parte de `.env.example`: tiene la explicación de cada variable.

## 4. Instalar dependencias y compilar
```bash
$ cd /opt/restauracion
$ sudo -u restauracion npm ci          # instala exactamente las versiones de package-lock.json
$ sudo -u restauracion npm run check   # tipos + linter + pruebas (no llama a ninguna API)
$ sudo -u restauracion npm run build   # genera dist/
```
`npm run check` debe terminar con todas las pruebas en verde. Las pruebas solo usan datos ficticios.

## 5. Primera prueba a mano
Antes de instalarlo como servicio, arráncalo en primer plano para ver que todo está bien (y **con el bot del Mac parado**):
```bash
$ cd /opt/restauracion
$ sudo -u restauracion node dist/bot/main.js
```
- Debe aparecer `{"evento":"arranque",…}`.
- Escribe `/ayuda` al bot desde Telegram: tiene que responder.
- Para pararlo: **Ctrl+C**.

Si sale un error, consulta la tabla «Problemas frecuentes» del [README](../README.md#6-problemas-frecuentes).

## 6. Instalar el servicio (systemd)

Crea el archivo del servicio:
```bash
$ sudo nano /etc/systemd/system/restauracion-bot.service
```
con este contenido:
```ini
[Unit]
Description=Bot de Telegram - contratos de restauracion
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=restauracion
Group=restauracion
WorkingDirectory=/opt/restauracion
ExecStart=/usr/bin/node dist/bot/main.js
Environment=NODE_ENV=production
Environment=TZ=America/New_York
Restart=on-failure
RestartSec=15

# Protección: el bot solo lee su carpeta y no escribe en disco (ADR-0004).
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
MemoryMax=1500M

[Install]
WantedBy=multi-user.target
```

Actívalo y arráncalo:
```bash
$ sudo systemctl daemon-reload
$ sudo systemctl enable --now restauracion-bot
$ systemctl status restauracion-bot      # debe decir «active (running)»
```
- `enable` hace que arranque solo al encender la máquina.
- `Restart=on-failure` lo reinicia a los 15 s si se cae.
- **Configuración incompleta:** si el token es incorrecto o falta una plantilla, el servicio se reinicia una y otra vez. El registro dice el motivo (sección 7).

## 7. Uso diario del servicio

| Qué | Orden |
|---|---|
| Ver si funciona | `systemctl status restauracion-bot` |
| Ver el registro en directo | `journalctl -u restauracion-bot -f` |
| Registro de hoy | `journalctl -u restauracion-bot --since today` |
| Parar | `sudo systemctl stop restauracion-bot` |
| Arrancar | `sudo systemctl start restauracion-bot` |
| Reiniciar (tras cambiar `.env`) | `sudo systemctl restart restauracion-bot` |
| Que no arranque al encender | `sudo systemctl disable restauracion-bot` |

**Registro técnico:**
- Son las mismas líneas JSON que en el Mac: arranque, caso nuevo, caso generado (fotos, documentos, segundos, tokens y coste) y errores.
- No contiene datos de los casos, solo cifras e IDs de Telegram (docs/05).
- Lo guarda el *journal* de Ubuntu, que borra lo antiguo según su configuración.

**Añadir un usuario:**
1. Añade su ID a `AUTHORIZED_USER_IDS` en `/opt/restauracion/.env`.
2. Ejecuta `sudo systemctl restart restauracion-bot`.

## 8. Actualizar a una versión nueva

1. En el **Mac**: los cambios tienen que estar comprobados (`npm run check` en verde), con commit y subidos a GitHub (`git push`).
2. En el **servidor**:
```bash
$ cd /opt/restauracion
$ sudo -u restauracion git rev-parse --short HEAD   # apunta la versión actual, por si hay que volver a ella
$ sudo systemctl stop restauracion-bot
$ sudo -u restauracion git pull
$ sudo -u restauracion npm ci
$ sudo -u restauracion npm run check
$ sudo -u restauracion npm run build
$ sudo systemctl start restauracion-bot
$ journalctl -u restauracion-bot -n 5    # debe aparecer «arranque»
```
- `git pull` no toca el `.env` ni las plantillas: no están en el repositorio.
- Si `npm run check` falla, **no** arranques la versión nueva. Vuelve a la anterior con `sudo -u restauracion git checkout <versión apuntada>`, y repite `npm ci` y `npm run build` antes de arrancar. Para volver después a las actualizaciones normales: `sudo -u restauracion git checkout main`.
- Si `git pull` se queja de cambios locales, es que se editó código en el servidor. Descártalos con `sudo -u restauracion git checkout -- .` (no afecta al `.env` ni a las plantillas) y repite.
- Si cambian las plantillas en blanco, repite la sección 2.2.

## 9. Desinstalar
```bash
$ sudo systemctl disable --now restauracion-bot
$ sudo rm /etc/systemd/system/restauracion-bot.service
$ sudo systemctl daemon-reload
$ sudo rm -rf /opt/restauracion /var/lib/restauracion
$ sudo deluser --system restauracion
```
Si el servidor deja de usarse o crees que alguien ha accedido a él, **revoca también el token** en @BotFather y la **clave** en la Console de Anthropic.

## 10. Lista de comprobación de seguridad

- [ ] Sistema actualizado y parches de seguridad automáticos (`unattended-upgrades`).
- [ ] Cortafuegos activo, solo SSH de entrada (`sudo ufw status`).
- [ ] SSH solo con clave, sin contraseña.
- [ ] El bot funciona con el usuario `restauracion`, no con `root` (`systemctl status` → «User»).
- [ ] `.env` con permisos `600` y dueño `restauracion` (`ls -l /opt/restauracion/.env`).
- [ ] En el servidor no hay casos reales (`data/private/` solo tiene `plantillas/`).
- [ ] La clave de Anthropic es de un workspace propio con **límite de gasto mensual**.
- [ ] Zona horaria `America/New_York`.
- [ ] El bot del Mac está parado: solo un proceso con el mismo token.
- [ ] Prueba completa desde Telegram: `/nuevo`, texto, `/zona`, fotos, `/generar`.
