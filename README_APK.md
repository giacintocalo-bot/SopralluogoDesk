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

## Condivisione diretta con allegati PDF reali

L'integrazione diretta con l'account Gmail è stata rimossa (evitando i blocchi di accesso Google dentro le WebView Android). Al suo posto, la pipeline installa automaticamente i plugin nativi **`@capacitor/filesystem`** e **`@capacitor/share`**.

Quando premi **«Invia richiesta con app (PDF allegato)»**, **«Invia con app (PDF allegati)»** o **«Condividi»** dall'archivio:
- **Nell'APK Android**: i PDF generati (`Richiesta_Sopralluogo_*.pdf`, `Scheda_Sopralluogo_*.pdf`, `Report_Fotografico_*.pdf` ed eventuali file aggiuntivi) vengono scritti nella cache sicura dell'app e passati come **veri allegati** a Gmail, Outlook, WhatsApp o qualsiasi altra app scelta sul telefono.
- **Nel browser mobile**: usa la condivisione nativa del dispositivo (`navigator.share`) con file PDF allegati.
- **Su computer desktop**: scarica automaticamente i PDF, copia il testo negli appunti e apre il client email predefinito (`mailto:`), perché lo standard `mailto:` non supporta gli allegati automatici.

Tutte le altre funzionalità (GPS, link navigazione Google Maps, intestazione ed emblema ente, articoli violati, archivio locale, esportazione cartelle/ZIP, centro notifiche) funzionano interamente in locale senza richiedere alcun login.
