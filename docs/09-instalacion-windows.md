# 09 · Instalación en Windows

> Estado: **Borrador** (2026-12-03), pendiente de probar en un equipo Windows real.
> Para Windows 10 y 11. No incluir datos reales de clientes en este documento.

Cómo dejar el bot de Telegram funcionando en un PC con Windows en lugar del Mac. Hay dos formas:
- **A. Manual:** se arranca en una ventana de PowerShell y funciona mientras esa ventana está abierta. Igual que en el Mac.
- **B. Automática:** una tarea programada lo arranca al encender el PC, sin ventana, aunque nadie haya iniciado sesión, y lo vuelve a arrancar si se cae.

Primero haz las secciones 1 a 5 y después elige A (sección 6) o B (sección 7).

## Antes de empezar

| Qué | Detalle |
|---|---|
| Equipo | Windows 10 u 11 de 64 bits, 4 GB de RAM o más, 2 GB libres en disco |
| Cuenta | Una cuenta de Windows con permisos de administrador (para instalar y crear la tarea) |
| Red | Solo salida a internet (Telegram y la API de Anthropic). **No hace falta abrir puertos**: el bot usa *long polling* |
| Código | Se descarga del repositorio público de GitHub |
| Desde el Mac | Las plantillas en blanco y el `.env` (no están en el repositorio) |

> ⚠️ **Solo puede funcionar un bot a la vez con el mismo token.** Antes de arrancarlo en Windows, para el del Mac (Ctrl+C). Si no, uno de los dos falla con «Ya hay otro proceso del bot funcionando».

Las órdenes con `PS>` se escriben en **PowerShell** del PC Windows. Las que tienen `mac$`, en la terminal del **Mac**.

## 1. Instalar Node.js y Git
Abre PowerShell y ejecuta:
```powershell
PS> winget install OpenJS.NodeJS.LTS
PS> winget install Git.Git
```
- Si no tienes `winget`, descarga los instaladores de <https://nodejs.org> (versión «LTS») y <https://git-scm.com/download/win>, y acepta las opciones por defecto.
- **Cierra PowerShell y ábrelo de nuevo**, y comprueba las versiones:
```powershell
PS> node -v     # v24.x (sirve cualquier versión 22 o superior)
PS> git --version
```

## 2. Llevar el proyecto al PC

### 2.1 Descargar el código desde GitHub
El código está en el repositorio público <https://github.com/eduardoGranados/restoration-contracts-automation>. No hace falta cuenta de GitHub: solo se lee.
```powershell
PS> git clone https://github.com/eduardoGranados/restoration-contracts-automation.git C:\restauracion
```
Queda `C:\restauracion\package.json`. El repositorio **no** contiene casos reales, `.env` ni plantillas.

Sin Git también se puede: en la página del repositorio, **Code → Download ZIP**, y descomprímelo de modo que quede `C:\restauracion\package.json`. Pero así cada actualización es manual (sección 8); con Git basta `git pull`.

### 2.2 Copiar las plantillas y el `.env` desde el Mac
Necesitas, **por separado**:
- las plantillas en blanco: `data/private/plantillas/HOJADETRABAJO(plantilla).pdf` y `data/private/plantillas/TEMPERATURAS(plantilla).pdf`;
- el archivo `.env`, que lleva la clave de Anthropic y el token del bot.

Pásalos al PC con un USB o un medio de confianza. **No** los envíes por correo ni por chats, ni los subas a carpetas compartidas. Después:
1. Crea `C:\restauracion\data\private\plantillas\` y copia ahí las dos plantillas.
2. Copia el `.env` a `C:\restauracion\.env`.

> ⚠️ **No uses el Escritorio ni Documentos** si están sincronizados con OneDrive: subirían el `.env` y las plantillas a la nube. `C:\restauracion` no se sincroniza.

Que solo tu usuario pueda leer el `.env` (docs/05):
```powershell
PS> icacls C:\restauracion\.env /inheritance:r /grant:r "${env:USERNAME}:F"
```

Revisa los valores con el Bloc de notas: `notepad C:\restauracion\.env`. Si prefieres crearlo desde cero, parte de `.env.example`: explica cada variable.

## 3. Instalar dependencias y compilar
```powershell
PS> cd C:\restauracion
PS> npm ci            # instala exactamente las versiones de package-lock.json
PS> npm run check     # tipos + linter + pruebas (no llama a ninguna API)
PS> npm run build     # genera dist\
```
`npm run check` debe terminar con todas las pruebas en verde. Las pruebas solo usan datos ficticios.

> Si PowerShell dice que la ejecución de scripts está deshabilitada al usar `npm`, ejecuta una vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` y vuelve a intentarlo.

## 4. Hora de Florida
El sistema usa la **fecha de hoy** para el año en curso: fecha sin año (F1) y año impreso del contrato (C8). Tiene que ser la de Florida, aunque el PC esté en otro país. Por eso, en lugar de cambiar la zona horaria de Windows, se le indica solo al bot con la variable `TZ`, como se ve en las secciones 6 y 7.

Comprueba que Node la respeta:
```powershell
PS> $env:TZ = "America/New_York"; node -e "console.log(new Date().toString())"
```
Debe mostrar la hora de Florida, con `GMT-0500` en invierno o `GMT-0400` en verano. Si no, cambia la zona horaria de Windows a «(UTC-05:00) Hora del este (EE. UU. y Canadá)».

## 5. Que el PC no se duerma
Si Windows entra en suspensión, el bot deja de responder. Mientras el PC está enchufado:
```powershell
PS> powercfg /change standby-timeout-ac 0
PS> powercfg /change hibernate-timeout-ac 0
```
(La pantalla sí puede apagarse: no afecta al bot.)

Windows Update puede reiniciar el PC. Con la opción B el bot vuelve a arrancar solo; con la A tendrás que arrancarlo tú.

## 6. Opción A: arranque manual
```powershell
PS> cd C:\restauracion
PS> $env:TZ = "America/New_York"; npm start
```
- Debe aparecer `{"evento":"arranque",…}`. Escribe `/ayuda` al bot desde Telegram: tiene que responder.
- **Para pararlo:** Ctrl+C en esa ventana, o ciérrala.
- Si el Firewall de Windows pregunta si permite a Node.js comunicarse en redes, puedes **cancelar**: el bot solo usa conexiones de salida.

## 7. Opción B: arranque automático (tarea programada)

### 7.1 Script de arranque
Crea `C:\restauracion\iniciar-bot.cmd` con el Bloc de notas y este contenido:
```bat
@echo off
rem Arranca el bot y lo vuelve a arrancar 15 s después si se cae (docs/09).
cd /d C:\restauracion
set TZ=America/New_York
set NODE_ENV=production
:inicio
node dist\bot\main.js >> data\private\bot.log 2>&1
ping -n 16 127.0.0.1 > nul
goto inicio
```
- El registro técnico va a `C:\restauracion\data\private\bot.log`. Solo contiene cifras e IDs de Telegram, nunca datos de los casos (docs/05).
- **Configuración incompleta:** si falta algo en `.env`, el script lo reintenta cada 15 s. El motivo aparece en `bot.log`.
- El `ping` sirve de pausa de 15 s: `timeout` no funciona sin ventana.

### 7.2 Crear la tarea
Abre **PowerShell como administrador** y ejecuta:
```powershell
PS> $accion = New-ScheduledTaskAction -Execute "C:\restauracion\iniciar-bot.cmd" -WorkingDirectory "C:\restauracion"
PS> $disparador = New-ScheduledTaskTrigger -AtStartup
PS> $ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
PS> $cred = Get-Credential -UserName "$env:USERDOMAIN\$env:USERNAME" -Message "Contraseña de tu cuenta de Windows"
PS> Register-ScheduledTask -TaskName "Bot restauracion" -Action $accion -Trigger $disparador -Settings $ajustes `
      -User $cred.UserName -Password $cred.GetNetworkCredential().Password -RunLevel Limited
PS> Start-ScheduledTask -TaskName "Bot restauracion"
```
- **Sin límite de tiempo:** `-ExecutionTimeLimit ([TimeSpan]::Zero)` es imprescindible. Por defecto, Windows para las tareas a las 72 horas.
- **Contraseña:** con la contraseña guardada en la tarea, el bot funciona aunque no haya nadie con la sesión iniciada. Si entras con una cuenta Microsoft y un PIN, la tarea necesita la **contraseña** de la cuenta, no el PIN.
- **Comprobación:** tras unos segundos, `Get-Content C:\restauracion\data\private\bot.log -Tail 5` debe mostrar `"evento":"arranque"`.

### 7.3 Uso diario de la tarea
| Qué | Orden (PowerShell como administrador) |
|---|---|
| Ver el registro en directo | `Get-Content C:\restauracion\data\private\bot.log -Tail 20 -Wait` |
| ¿Está funcionando? | `Get-ScheduledTask -TaskName "Bot restauracion"` (Estado: *Running*) |
| Arrancar | `Start-ScheduledTask -TaskName "Bot restauracion"` |
| Parar | Las dos órdenes de abajo |
| Reiniciar (tras cambiar `.env`) | Parar y luego arrancar |
| Que no arranque al encender | `Disable-ScheduledTask -TaskName "Bot restauracion"` |

**Parar el bot.** Primero se para la tarea, para que el script no lo vuelva a arrancar, y después el proceso del bot:
```powershell
PS> Stop-ScheduledTask -TaskName "Bot restauracion"
PS> Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
      Where-Object { $_.CommandLine -like '*dist\bot\main.js*' } |
      Invoke-CimMethod -MethodName Terminate
```
La segunda orden solo cierra el bot, no otros programas de Node. Pararlo así no pierde nada: un caso a medias se descarta y el usuario lo reenvía con `/nuevo`.

**Añadir un usuario:**
1. Añade su ID a `AUTHORIZED_USER_IDS` en `C:\restauracion\.env`.
2. Reinicia el bot.

## 8. Actualizar a una versión nueva
1. En el Mac: los cambios tienen que estar comprobados (`npm run check` en verde), con commit y subidos a GitHub (`git push`).
2. Para el bot: Ctrl+C en la opción A, o las órdenes de «Parar» en la B.
3. Ejecuta:
```powershell
PS> cd C:\restauracion
PS> git pull
PS> npm ci
PS> npm run check
PS> npm run build
```
4. Arranca el bot (A o B) y comprueba la línea `"evento":"arranque"`.

- `git pull` no toca el `.env`, las plantillas ni `bot.log`: no están en el repositorio.
- Si `npm run check` falla, **no** arranques la versión nueva y avisa.
- Si `git pull` se queja de cambios locales, es que se editó código en el PC. Descártalos con `git checkout -- .` (no afecta al `.env` ni a las plantillas) y repite.
- Si lo descargaste con **Download ZIP**: descarga el zip nuevo, descomprímelo sobre `C:\restauracion` aceptando **reemplazar** (no trae `.env`, plantillas ni `bot.log`, así que se conservan) y sigue desde `npm ci`.

## 9. Desinstalar
```powershell
PS> Stop-ScheduledTask -TaskName "Bot restauracion"            # si usabas la opción B
PS> Unregister-ScheduledTask -TaskName "Bot restauracion" -Confirm:$false
PS> Remove-Item -Recurse -Force C:\restauracion
```
Si el PC deja de usarse para esto o crees que alguien ha accedido a él, **revoca también el token** en @BotFather y la **clave** en la Console de Anthropic.

## 10. Problemas frecuentes
Además de los de la tabla del [README](../README.md#6-problemas-frecuentes):

| Síntoma | Qué hacer |
|---|---|
| `npm` no se reconoce | Cierra y abre PowerShell tras instalar Node.js |
| «La ejecución de scripts está deshabilitada» | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| La tarea está en *Running* pero el bot no responde | Mira `bot.log`: probablemente reintenta por un error de configuración |
| La tarea no arranca al encender | En el Programador de tareas, revisa que la contraseña guardada siga siendo válida (si la cambiaste, vuelve a crear la tarea) |
| El bot se para a los 3 días | Falta `-ExecutionTimeLimit ([TimeSpan]::Zero)` al crear la tarea |
| Fechas del día anterior o siguiente | Revisa la sección 4 (`TZ`) |

## 11. Lista de comprobación

- [ ] Node.js 22 o superior (`node -v`) y Git (`git --version`).
- [ ] Proyecto descargado con `git clone` en `C:\restauracion`, fuera de OneDrive.
- [ ] `.env` solo legible por tu usuario (`icacls C:\restauracion\.env`).
- [ ] En el PC no hay casos reales: `data\private\` solo tiene `plantillas\` y `bot.log`.
- [ ] La clave de Anthropic es de un workspace propio con **límite de gasto mensual**.
- [ ] `TZ=America/New_York` comprobado (sección 4).
- [ ] El PC no se suspende mientras está enchufado.
- [ ] El bot del Mac está parado: solo un proceso con el mismo token.
- [ ] Prueba completa desde Telegram: `/nuevo`, texto, `/zona`, fotos, `/generar`.
