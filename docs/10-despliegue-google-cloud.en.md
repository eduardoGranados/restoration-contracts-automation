# 10 · Deploying to Google Cloud (e2-micro, manual start)

> Status: **Draft** (2026-12-16), not yet tested on a real machine. The Google Cloud console menus change often, so names may not match exactly.
> English translation of [10-despliegue-google-cloud.md](10-despliegue-google-cloud.md). The Spanish version is the reference: if they differ, follow the Spanish one.
> Do not put real client data in this document.

How to move the bot to a **free** Google Cloud virtual machine so it no longer depends on the Mac. The current way of working stays the same: **you start and stop the bot by hand**, now over SSH. To run it as a service that starts on its own, see [08](08-instalacion-ubuntu.md#6-instalar-el-servicio-systemd) (in Spanish).

The bot's messages and log events are in Spanish. This guide quotes them as they appear, with a translation in parentheses.

## Before you start

| What | Details |
|---|---|
| Account | A Google account with a **credit card** (Google asks for it to verify your identity and to charge you if you go over the free tier) |
| Machine | **e2-micro** (2 shared vCPUs, 1 GB RAM), Ubuntu 24.04 LTS, 30 GB standard disk |
| Expected cost | **USD 0**, within the free tier. The only possible charge is outbound traffic above 1 GB/month: a few cents (section 9) |
| Network | Outbound internet only (Telegram and Anthropic). **No ports need to be opened**: the bot uses *long polling* |
| Code | Downloaded from the public GitHub repository with `git clone` |
| From the Mac | The blank templates (`plantillas`) and the `.env` file (neither is in the repository) |
| Data | Contracts, photos and case texts pass through the Google server's **memory**; nothing is written to disk (ADR-0004). This is a change from running on the Mac: the client should know about it |

> ⚠️ **Only one bot can run at a time with the same token.** Before starting it on Google Cloud, stop the one on the Mac (Ctrl+C). Otherwise one of them fails with «Ya hay otro proceso del bot funcionando» (another bot process is already running).

Conventions in this guide:
- `$` marks commands on the **server**; `mac$` marks commands on the **Mac**.
- The machine is called `bot-restauracion` and lives in zone `us-east1-b`. If you pick another name or zone, change it in the commands.

## Free tier limits (what you must stick to)

It is only free if the machine is created **exactly** like this:

| Resource | Free per month | In this guide |
|---|---|---|
| Machine | 1 **e2-micro** in `us-west1`, `us-central1` or `us-east1` | e2-micro in `us-east1` (closest to Florida) |
| Disk | 30 GB of **standard** disk (*Standard persistent disk*) | 30 GB standard. ⚠️ The console's default (*Balanced*) is **not** free |
| External IP | Not confirmed: check the billing report (section 9) for a charge for the IP | Ephemeral (assigned automatically). The bot needs it to reach the internet |
| Outbound traffic | 1 GB from North America | Photos to Claude and PDFs to Telegram. Large photos are shrunk before sending ([04](04-agentes-y-herramientas.md#implementación-fase-4-2026-12-02)) |

When you create the machine, the console shows an estimated monthly price of several dollars. That is expected: the estimate does not subtract the free tier.

## 1. Account, project and spending alert

1. Go to [console.cloud.google.com](https://console.cloud.google.com) with your Google account and accept the terms. Add the card when asked.
   - At first a trial with USD 300 of credit for 90 days is activated. When it ends, you must **upgrade to a paid account** to keep using the machine; the e2-micro stays free within its limits.
2. Create a project: top menu → **New project** → name `bot-restauracion`.
3. **Spending alert** (important): ☰ menu → **Billing** → **Budgets & alerts** → **Create budget**.
   - Project: `bot-restauracion`. Amount: **USD 1**. Alerts at 50 %, 90 % and 100 %.
   - The alert **only sends an email**: it does not stop spending. If you get one, see section 9.
4. Enable Compute Engine: ☰ menu → **Compute Engine** → **Enable** (takes a couple of minutes).

## 2. Create the virtual machine

☰ menu → **Compute Engine** → **VM instances** → **Create instance**.

The page has a **side menu with sections** (console as of December 2026). Go through them in order:

| Section | What to set |
|---|---|
| **Machine configuration** | Name `bot-restauracion`. Region `us-east1`, zone `us-east1-b`. Series **E2**, type **e2-micro**. Provisioning model, if shown: **Standard** (not *Spot*) |
| **OS and storage** | **Change** → operating system **Ubuntu**, version **Ubuntu 24.04 LTS** (x86/64), disk type **Standard persistent disk**, **30 GB**. ⚠️ The default disk (*Balanced*, 10 GB) is **not** free |
| **Data protection** | **No backups**: the server stores no case data (ADR-0004) and backups are not free |
| **Networking** | Do **not** tick «Allow HTTP/HTTPS traffic». Keep the default (ephemeral) external IP: the bot needs it to reach the internet |
| **Observability** | **Untick** «Install Ops Agent»: it uses memory and the bot already has its own log |
| Security / Advanced | No changes |

Before clicking **Create**, check the summary on the side: it must say **e2-micro** and **30 GB standard persistent disk**. The monthly estimate (about USD 7) does not subtract the free tier; that is expected.

When the machine shows a green ✔, it is running.

## 3. Connect over SSH from the Mac

Use the `gcloud` tool, which manages the SSH keys for you.

```bash
mac$ brew install --cask google-cloud-sdk     # or the installer from cloud.google.com/sdk
mac$ gcloud init                              # sign in and choose the bot-restauracion project
mac$ gcloud config set compute/zone us-east1-b
mac$ gcloud compute ssh bot-restauracion      # the first time it creates your SSH key (passphrase optional)
```

To leave the server: `exit`. You can also connect from the browser with the **SSH** button in the instance list, which is handy if you don't have the Mac with you.

### 3.1 Connecting from a phone (Google Cloud app or browser)
The Google Cloud app for Android and the **SSH** button in the browser log in as **a different Linux user**, created from your Google account. The bot lives in the Mac user's home folder, and Ubuntu does not let one user into another user's folder. Switch to that user with `sudo`:

```bash
$ sudo ls -d /home/*/restauracion     # first time only: shows /home/NAME/restauracion
$ sudo -iu NAME                       # NAME = the Mac user
$ cd ~/restauracion
$ tmux attach -t bot                  # the same bot session you opened from the Mac
```
- To leave without stopping the bot: **Ctrl+B**, then **D**. Then `exit` to return to your own user, and `exit` again to close the session.
- **Always** start and stop the bot as `NAME` (section 6). If you start it as the app's user, it would end up in another folder and another tmux session.

## 4. Prepare the server (once)

### 4.1 Update the system
```bash
$ sudo apt update && sudo apt upgrade -y
```
Ubuntu on Google Cloud already comes with automatic security updates and `tmux`. Google's firewall only lets SSH in, so `ufw` is not needed.

### 4.2 Swap space
With 1 GB of RAM, a large case could run out of memory. 2 GB of *swap* on disk prevents that:
```bash
$ sudo fallocate -l 2G /swapfile
$ sudo chmod 600 /swapfile
$ sudo mkswap /swapfile && sudo swapon /swapfile
$ echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
$ free -h       # «Swap: 2.0Gi»
```

### 4.3 Florida time zone
The system uses today's date to know the current year (rules F1 and C8). It must be Florida's date:
```bash
$ sudo timedatectl set-timezone America/New_York
$ timedatectl   # «Time zone: America/New_York»
```

### 4.4 Node.js 24
The same version as on the Mac, from the official NodeSource repository:
```bash
$ curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
$ sudo bash nodesource_setup.sh
$ sudo apt install -y nodejs
$ node -v       # v24.x
$ rm nodesource_setup.sh
```

## 5. Get the bot onto the server

The code is downloaded from the **public repository** and built on the server. What is not in the repository (the blank templates and the `.env`) is copied separately from the Mac. Real cases and evaluations are **never** copied.

Repository: <https://github.com/eduardoGranados/restoration-contracts-automation>

### 5.1 On the server: download and build the code
```bash
$ sudo apt install -y git      # usually already installed
$ git clone https://github.com/eduardoGranados/restoration-contracts-automation.git ~/restauracion
$ cd ~/restauracion
$ npm ci                       # dependencies at the exact versions in package-lock.json
$ npm run build                # builds into dist/ (slower than on the Mac; relies on the swap from section 4.2)
```
- No GitHub account or key is needed: the repository is public and only read.
- `npm run check` (tests and lint) is run **on the Mac before pushing** changes to the repository. It is not needed on the server, though it also works there.

### 5.2 From the Mac: copy the blank templates
The templates are not in the repository (they are client data). From the project folder on the Mac:
```bash
$ mkdir -p ~/restauracion/data/private/plantillas      # on the server
```
```bash
mac$ gcloud compute scp data/private/plantillas/*.pdf bot-restauracion:~/restauracion/data/private/plantillas/
```
```bash
$ ls ~/restauracion/data/private/plantillas/
# HOJADETRABAJO(plantilla).pdf  TEMPERATURAS(plantilla).pdf
```
Templates only: **never** copy `data/private/cases/` or any other folder.

### 5.3 Configuration (`.env`)
The `.env` holds the Anthropic API key and the bot token. Copy it **separately** and make it readable only by your user:
```bash
mac$ gcloud compute scp .env bot-restauracion:~/restauracion/.env
```
```bash
$ chmod 600 ~/restauracion/.env
$ ls -l ~/restauracion/.env     # -rw-------
```

## 6. Starting and stopping the bot (daily use)

The bot runs inside **tmux**, a terminal that stays open on the server even after you close the SSH connection. Without tmux, the bot would stop when you disconnect.

### Start
```bash
mac$ gcloud compute ssh bot-restauracion
$ cd ~/restauracion
$ tmux new -s bot
$ node dist/bot/main.js 2>&1 | tee -a bot.log
```
- You should see `{"evento":"arranque",…}` (startup). Send `/ayuda` (help) to the bot from Telegram: it must reply.
- Leave tmux **without stopping the bot**: press **Ctrl+B**, release, then press **D**.
- You can now close the connection with `exit`: the bot keeps running.

`caffeinate` is not needed on the server: the machine never sleeps. Use `node dist/bot/main.js` rather than `npm start` because the code was already built in section 5.1 (`npm start` builds again before starting; it also works, but takes longer).

### View the log or stop the bot
```bash
mac$ gcloud compute ssh bot-restauracion
$ tmux attach -t bot        # back to the bot's terminal, with its live log
```
- To **stop** it: **Ctrl+C**. It shuts down cleanly.
- To leave without stopping it: **Ctrl+B**, then **D**.

### Quick checks
| What | Command |
|---|---|
| Is it running? | `pgrep -fl dist/bot/main.js` (no output means it is stopped) |
| Does the bot's terminal exist? | `tmux ls` |
| Last lines of the log without entering tmux | `tail -n 20 ~/restauracion/bot.log` |
| Stop it without entering tmux | `pkill -f dist/bot/main.js` |

**Technical log (`bot.log`):**
- The same JSON lines as on the Mac: startup, new case, generated case (photos, documents, seconds, tokens and cost) and errors.
- It contains no case data, only numbers and Telegram IDs (docs/05).
- It grows slowly. Delete it now and then with `rm ~/restauracion/bot.log` (whether the bot is running or not).

**If Google restarts the machine** (maintenance, rare), the bot does **not** start again on its own, because it is started by hand. If the bot doesn't reply, connect over SSH and check with `pgrep`. If you want it to start on its own, use the service from [08](08-instalacion-ubuntu.md#6-instalar-el-servicio-systemd).

## 7. Updating to a new version

1. On the **Mac**: the changes must be checked (`npm run check` passing), committed and pushed to GitHub (`git push`).
2. On the **server**, stop the bot (section 6) and update:
```bash
$ cd ~/restauracion
$ git pull                     # downloads the changes
$ npm ci                       # needed if dependencies changed; harmless to repeat otherwise
$ npm run build
```
3. Start it again (section 6) and check that `arranque` appears.

`git pull` does not touch the `.env` or the templates: they are not in the repository. If you change something in the `.env` (for example, a new authorized user), edit it with `nano ~/restauracion/.env` and restart the bot. If the blank templates change, repeat section 5.2.

If `git pull` complains about local changes, some code file was edited on the server. Discard them with `git checkout -- .` (this does not affect the `.env` or the templates) and try again.

## 8. Going back to the Mac or tearing it down

- **Use the Mac again**: stop the bot on the server (section 6) and start it on the Mac as usual.
- **Pause the machine without deleting it**: in the console, **VM instances** → `bot-restauracion` → **Stop**. A stopped machine uses no CPU; the disk still counts towards the free 30 GB.
- **Delete everything**: **VM instances** → `bot-restauracion` → **Delete** (also deletes the disk).
- If you stop using the server or think someone has accessed it, also **revoke the token** in @BotFather and the **API key** in the Anthropic Console.

## 9. Keeping an eye on cost

- During the first month, go to **Billing** → **Reports** and filter by the `bot-restauracion` project. It should be USD 0, or cents.
- The only item that can grow is **outbound internet traffic** (*Network Internet Egress*):
  - A case with photos sent as photos uses ~10–15 MB; ~70–100 cases fit in the free 1 GB.
  - Photos sent **as files** are shrunk before being sent to Claude, but they still use more: ask users to send them as photos.
  - Above 1 GB it costs about USD 0.10–0.12 per GB.
- During the first days, also check that there is no charge for the **External IP**. If there is, it is about USD 3–4/month.
- If a budget alert arrives, check the report. If the cost is not traffic, the machine or disk may not be the free ones (section «Free tier limits»).

## 10. Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| «Ya hay otro proceso del bot funcionando» (another bot process is already running) | The bot is still running on the Mac or in another terminal on the server | Stop the other one (`pgrep -fl dist/bot/main.js`) |
| The bot stops by itself on large cases | Out of memory | Check the *swap* (`free -h`, section 4.2) |
| `npm ci` fails on `sharp` or `canvas` | Different Node version or architecture | `node -v` must be v24 and the machine x86/64 (not Arm) |
| «Falta la plantilla …» (template missing) | The templates were not copied | `ls ~/restauracion/data/private/plantillas/`; repeat section 5.2 |
| `git pull` fails with «local changes» | Code was edited on the server | `git checkout -- .` and try again (section 7) |
| `npm run build` runs out of memory | No *swap* | Check the *swap* (`free -h`, section 4.2) |
| «Configuración inválida en .env» (invalid configuration) | `.env` incomplete or badly copied | Check `~/restauracion/.env` (section 5.3) |
| «Falta EMPRESA_CONTRATO_MOLD en .env» (variable missing) | The `.env` predates that variable | Add it with the company name printed on the MOLD contract (see `.env.example`) |
| The contract year or the date is wrong | Time zone | Section 4.3 |
| `gcloud compute ssh` cannot connect | The machine is stopped | Start it in the console (**VM instances** → **Start / Resume**) |

Other bot errors are listed under «Problemas frecuentes» (troubleshooting) in the [README](../README.md#6-problemas-frecuentes).

## 11. Checklist

- [ ] **e2-micro** machine in `us-east1`, `us-central1` or `us-west1`, with a **standard** disk of at most 30 GB.
- [ ] USD 1 budget alert created.
- [ ] No *Ops Agent* and no automatic backups.
- [ ] 2 GB *swap* active and time zone `America/New_York`.
- [ ] Code downloaded with `git clone` and built (`dist/` exists).
- [ ] No real cases on the server (`data/private/` only contains `plantillas/`).
- [ ] `.env` with permissions `600`.
- [ ] The Anthropic API key belongs to a dedicated workspace with a **monthly spend limit**.
- [ ] The bot on the Mac is stopped: only one process with the same token.
- [ ] Full test from Telegram: `/nuevo` (new), text, `/zona` (zone), photos, `/generar` (generate).
- [ ] Users know that **the bot no longer depends on the Mac**, but it does depend on someone starting it after a machine restart.
