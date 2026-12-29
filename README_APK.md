# Generazione APK Android con GitHub Actions — SopralluogoDesk

Questa repository è già predisposta per compilare automaticamente l'APK Android di **SopralluogoDesk** tramite **GitHub Actions** e **Capacitor**, senza dover installare Android Studio sul PC.

## Cosa è stato configurato

- `capacitor.config.json` — configurazione app Android (`it.sopralluogodesk.app`, nome `SopralluogoDesk`, cartella web `dist`).
- `.github/workflows/build-android-apk.yml` — pipeline automatica che:
  1. Compila l'app web (`npm run build`).
  2. Genera il progetto Android con Capacitor.
  3. Configura i permessi Android (`INTERNET`, GPS fine/grossolano, Fotocamera, Galleria immagini, Notifiche, e visibilità per aprire direttamente **Google Maps**).
  4. Applica le icone launcher da `public/pwa-512x512.png` e `public/pwa-maskable-512x512.png`.
  5. Compila l'APK e lo rende scaricabile negli **Artifacts** di GitHub.
- `public/manifest.webmanifest`, `public/sw.js` e icone in `public/` — supporto completo anche come **Web App installabile (PWA)** su Android/Chrome e desktop.

## Passaggi per ottenere l'APK

1. Sincronizza / invia il progetto su **GitHub** (dal pulsante GitHub in AI Studio).
2. Apri il tuo repository su GitHub e vai nella scheda **Actions**.
3. Se il workflow non è ancora partito automaticamente al push su `main`, seleziona **Build Android APK** a sinistra e clicca **Run workflow**.
4. Attendi circa 3–5 minuti che la build diventi verde.
5. Apri la run completata e scarica **`SopralluogoDesk-APK`** dalla sezione **Artifacts**.
6. Estrai lo ZIP sul telefono Android e installa `SopralluogoDesk-debug.apk` (consentendo l'installazione da origini sconosciute se richiesto).

## Invio email nativo con allegati PDF veri (senza login)

Durante la build su GitHub Actions viene aggiunto automaticamente un plugin nativo Android dedicato (**`EmailLauncherPlugin`** via `scripts/setup-android-email-plugin.py`), senza bisogno di login Google OAuth né di plugin di terze parti:

- Premendo **«Trasmetti Sopralluogo»** o **«Trasmetti Richiesta»** nell'APK Android, si apre la scelta dell'app (Gmail, Email, Outlook, WhatsApp, ecc. — oppure direttamente Gmail con **«Gmail diretto»**) con:
  - **Destinatario (`A:`)** e **`Cc:`** già compilati
  - **Oggetto** e **testo** già compilati
  - **Allegati PDF reali** condivisi tramite `FileProvider` (`ACTION_SEND` / `ACTION_SEND_MULTIPLE` con permessi `FLAG_GRANT_READ_URI_PERMISSION` e `ClipData`)
- È attiva di default l'opzione **«PDF unico (Scheda + Report fotografico)»**, che unisce scheda tecnica e foto in un solo file `Fascicolo_Sopralluogo_*.pdf` così l'allegato non si perde mai.
- Premendo **«Salva cartella»** nell'APK Android, i PDF e il backup JSON vengono salvati direttamente nella cartella fisica visibile **`Documenti/SopralluogoDesk/<Sopralluogo_...>/`** tramite `MediaStore` (senza richiedere permessi extra su Android 10+).
- Su browser mobile usa la condivisione nativa con file (`navigator.share`); su computer desktop scarica i PDF, copia il testo negli appunti e apre il client email.

Tutte le altre funzionalità (GPS, link navigazione Google Maps, intestazione ed emblema ente, articoli violati, archivio locale, esportazione cartelle/ZIP, centro notifiche) funzionano interamente in locale senza richiedere alcun login.
