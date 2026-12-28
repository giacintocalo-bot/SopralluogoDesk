from pathlib import Path

manifest_path = Path("android/app/src/main/AndroidManifest.xml")
content = manifest_path.read_text(encoding="utf-8")

permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
]

missing = [p for p in permissions if p.split('"')[1] not in content]
if missing:
    insert_block = "\n    ".join(missing) + "\n"
    content = content.replace("</manifest>", f"    {insert_block}</manifest>")

# Consente ad Android 11+ di aprire direttamente Google Maps e Gmail/app email con allegati
if "com.google.android.gm" not in content:
    queries_block = (
        "    <queries>\n"
        '        <package android:name="com.google.android.apps.maps" />\n'
        '        <package android:name="com.google.android.gm" />\n'
        "        <intent>\n"
        '            <action android:name="android.intent.action.VIEW" />\n'
        '            <data android:scheme="https" />\n'
        "        </intent>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.VIEW" />\n'
        '            <data android:scheme="geo" />\n'
        "        </intent>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.SENDTO" />\n'
        '            <data android:scheme="mailto" />\n'
        "        </intent>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.SEND" />\n'
        '            <data android:mimeType="application/pdf" />\n'
        "        </intent>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.SEND_MULTIPLE" />\n'
        '            <data android:mimeType="application/pdf" />\n'
        "        </intent>\n"
        "        <intent>\n"
        '            <action android:name="android.intent.action.SEND_MULTIPLE" />\n'
        '            <data android:mimeType="*/*" />\n'
        "        </intent>\n"
        "    </queries>\n"
    )
    if "<queries>" in content and "</queries>" in content:
        start = content.index("<queries>")
        end = content.index("</queries>") + len("</queries>")
        # Remove leading spaces before <queries> if present
        while start > 0 and content[start - 1] == " ":
            start -= 1
        content = content[:start] + queries_block + content[end:].lstrip("\n")
    else:
        content = content.replace("</manifest>", f"{queries_block}</manifest>")

# Assicura che la feature GPS sia opzionale per compatibilità su tutti i dispositivi
if "android.hardware.location.gps" not in content:
    content = content.replace(
        "</manifest>",
        '    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n</manifest>',
    )

manifest_path.write_text(content, encoding="utf-8")
print("AndroidManifest.xml aggiornato con permessi GPS, fotocamera, notifiche e Google Maps.")
