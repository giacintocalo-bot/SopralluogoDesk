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

## Nota importante su Google Sign-In / Gmail dentro un APK

Tutte le funzionalità locali (Richiesta sopralluogo, Scheda di sopralluogo, GPS, Google Maps, Report fotografico PDF, Intestazione ente, Archivio salvati, Articoli violati, Centro notifiche, esportazione cartelle/ZIP) funzionano direttamente nell'APK.

Per il **login Google / invio Gmail** direttamente dentro l'APK Android:
- Google limita spesso i popup web (`signInWithPopup`) dentro le WebView Android standard (`disallowed_useragent`).
- Per usare il login Google **senza modifiche native**, puoi installare SopralluogoDesk anche come **PWA da Chrome su Android** (Apri l'URL pubblicato in Chrome → menu ⋮ → **Aggiungi a schermata Home** / **Installa app**).
- Se desideri il login Google nativo dentro l'APK standalone, occorrerà aggiungere la firma SHA-1 dell'APK nel progetto Firebase/Google Cloud e un plugin nativo di autenticazione Google (es. `@codetrix-studio/capacitor-google-auth` o Credential Manager).
