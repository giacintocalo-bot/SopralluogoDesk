from pathlib import Path
import re

APP_PACKAGE = "it.sopralluogodesk.app"
JAVA_DIR = Path("android/app/src/main/java") / Path(*APP_PACKAGE.split("."))
PLUGIN_FILE = JAVA_DIR / "EmailLauncherPlugin.java"
MAIN_ACTIVITY_FILE = JAVA_DIR / "MainActivity.java"
FILE_PATHS_XML = Path("android/app/src/main/res/xml/file_paths.xml")

EMAIL_PLUGIN_JAVA = f"""package {APP_PACKAGE};

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "EmailLauncher")
public class EmailLauncherPlugin extends Plugin {{

    private static final String GMAIL_PACKAGE = "com.google.android.gm";
    private static final String SHARE_SUBDIR = "sopralluogo_share";

    @PluginMethod
    public void openEmail(PluginCall call) {{
        Context context = getContext();
        if (context == null) {{
            call.reject("Contesto Android non disponibile.");
            return;
        }}

        try {{
            String subject = call.getString("subject", "");
            String body = call.getString("body", "");
            boolean preferGmail = Boolean.TRUE.equals(call.getBoolean("preferGmail", true));
            String dialogTitle = call.getString("dialogTitle", "Invia email con allegati");

            String[] toArray = toStringArray(call.getArray("to"));
            String[] ccArray = toStringArray(call.getArray("cc"));
            JSArray attachments = call.getArray("attachments");

            File shareDir = new File(context.getCacheDir(), SHARE_SUBDIR);
            if (!shareDir.exists()) {{
                shareDir.mkdirs();
            }}

            ArrayList<Uri> uris = new ArrayList<>();
            String firstMime = null;
            boolean mixedMime = false;
            String authority = context.getPackageName() + ".fileprovider";

            if (attachments != null) {{
                for (int i = 0; i < attachments.length(); i++) {{
                    JSONObject item = attachments.getJSONObject(i);
                    String rawName = item.optString("filename", "allegato_" + (i + 1) + ".pdf");
                    String safeName = sanitizeFilename(rawName);
                    String mimeType = item.optString("mimeType", "application/pdf");
                    String base64Data = item.optString("base64", "");

                    if (base64Data.isEmpty()) {{
                        continue;
                    }}
                    int commaIdx = base64Data.indexOf(',');
                    if (base64Data.startsWith("data:") && commaIdx >= 0) {{
                        base64Data = base64Data.substring(commaIdx + 1);
                    }}

                    byte[] bytes = Base64.decode(base64Data.trim(), Base64.DEFAULT);
                    File outFile = new File(shareDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {{
                        fos.write(bytes);
                        fos.flush();
                    }}

                    Uri uri = FileProvider.getUriForFile(context, authority, outFile);
                    uris.add(uri);

                    if (firstMime == null) {{
                        firstMime = mimeType;
                    }} else if (!firstMime.equals(mimeType)) {{
                        mixedMime = true;
                    }}
                }}
            }}

            Intent intent;
            if (uris.size() == 1) {{
                intent = new Intent(Intent.ACTION_SEND);
                intent.setType(firstMime != null ? firstMime : "application/pdf");
                intent.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            }} else if (uris.size() > 1) {{
                intent = new Intent(Intent.ACTION_SEND_MULTIPLE);
                intent.setType(mixedMime ? "*/*" : (firstMime != null ? firstMime : "application/pdf"));
                intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            }} else {{
                intent = new Intent(Intent.ACTION_SENDTO);
                intent.setData(Uri.parse("mailto:"));
            }}

            if (toArray.length > 0) {{
                intent.putExtra(Intent.EXTRA_EMAIL, toArray);
            }}
            if (ccArray.length > 0) {{
                intent.putExtra(Intent.EXTRA_CC, ccArray);
            }}
            if (subject != null && !subject.isEmpty()) {{
                intent.putExtra(Intent.EXTRA_SUBJECT, subject);
            }}
            if (body != null && !body.isEmpty()) {{
                intent.putExtra(Intent.EXTRA_TEXT, body);
            }}

            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            // Imposta ClipData esplicito per propagare correttamente i permessi su Android 11-15
            if (!uris.isEmpty()) {{
                ClipData clipData = ClipData.newUri(context.getContentResolver(), "Allegati", uris.get(0));
                for (int i = 1; i < uris.size(); i++) {{
                    clipData.addItem(new ClipData.Item(uris.get(i)));
                }}
                intent.setClipData(clipData);
            }}

            boolean openedGmail = false;
            if (preferGmail && isPackageInstalled(context, GMAIL_PACKAGE)) {{
                Intent gmailIntent = new Intent(intent);
                gmailIntent.setPackage(GMAIL_PACKAGE);
                if (gmailIntent.resolveActivity(context.getPackageManager()) != null) {{
                    try {{
                        grantUriPermissionsForIntent(context, gmailIntent, uris);
                        if (getActivity() != null) {{
                            getActivity().startActivity(gmailIntent);
                        }} else {{
                            gmailIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            context.startActivity(gmailIntent);
                        }}
                        openedGmail = true;
                    }} catch (ActivityNotFoundException ignored) {{
                        openedGmail = false;
                    }}
                }}
            }}

            if (!openedGmail) {{
                grantUriPermissionsForIntent(context, intent, uris);
                Intent chooser = Intent.createChooser(intent, dialogTitle);
                if (!uris.isEmpty()) {{
                    chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    ClipData chooserClip = ClipData.newUri(context.getContentResolver(), "Allegati", uris.get(0));
                    for (int i = 1; i < uris.size(); i++) {{
                        chooserClip.addItem(new ClipData.Item(uris.get(i)));
                    }}
                    chooser.setClipData(chooserClip);
                }}
                if (getActivity() != null) {{
                    getActivity().startActivity(chooser);
                }} else {{
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(chooser);
                }}
            }}

            JSObject result = new JSObject();
            result.put("openedGmail", openedGmail);
            result.put("attachedCount", uris.size());
            call.resolve(result);
        }} catch (Exception e) {{
            call.reject("Errore apertura app email: " + e.getMessage(), e);
        }}
    }}

    @PluginMethod
    public void saveFilesToDocuments(PluginCall call) {{
        Context context = getContext();
        if (context == null) {{
            call.reject("Contesto Android non disponibile.");
            return;
        }}

        try {{
            String rawFolder = call.getString("folderName", "Sopralluogo");
            String safeFolder = sanitizeFilename(rawFolder);
            JSArray files = call.getArray("files");
            if (files == null || files.length() == 0) {{
                call.reject("Nessun file da salvare.");
                return;
            }}

            String baseSubPath = "SopralluogoDesk/" + safeFolder;
            int savedCount = 0;

            for (int i = 0; i < files.length(); i++) {{
                JSONObject item = files.getJSONObject(i);
                String safeName = sanitizeFilename(item.optString("filename", "file_" + (i + 1)));
                String mimeType = item.optString("mimeType", "application/octet-stream");
                String base64Data = item.optString("base64", "");
                if (base64Data.isEmpty()) continue;

                int commaIdx = base64Data.indexOf(',');
                if (base64Data.startsWith("data:") && commaIdx >= 0) {{
                    base64Data = base64Data.substring(commaIdx + 1);
                }}
                byte[] bytes = Base64.decode(base64Data.trim(), Base64.DEFAULT);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {{
                    ContentResolver resolver = context.getContentResolver();
                    String relativePath = Environment.DIRECTORY_DOCUMENTS + "/" + baseSubPath + "/";
                    Uri collection = MediaStore.Files.getContentUri("external");

                    // Sovrascrive eventuale file precedente con stesso nome nella stessa cartella
                    try (Cursor cursor = resolver.query(
                            collection,
                            new String[]{{ MediaStore.MediaColumns._ID }},
                            MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?",
                            new String[]{{ safeName, relativePath }},
                            null
                    )) {{
                        if (cursor != null) {{
                            while (cursor.moveToNext()) {{
                                long id = cursor.getLong(0);
                                Uri existingUri = Uri.withAppendedPath(collection, String.valueOf(id));
                                resolver.delete(existingUri, null, null);
                            }}
                        }}
                    }} catch (Exception ignored) {{}}

                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri itemUri = resolver.insert(collection, values);
                    if (itemUri != null) {{
                        try (OutputStream os = resolver.openOutputStream(itemUri)) {{
                            if (os != null) {{
                                os.write(bytes);
                                os.flush();
                            }}
                        }}
                        ContentValues doneValues = new ContentValues();
                        doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        resolver.update(itemUri, doneValues, null, null);
                        savedCount++;
                    }}
                }} else {{
                    File docsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
                    File targetDir = new File(docsDir, baseSubPath);
                    if (!targetDir.exists()) {{
                        targetDir.mkdirs();
                    }}
                    File outFile = new File(targetDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {{
                        fos.write(bytes);
                        fos.flush();
                    }}
                    savedCount++;
                }}
            }}

            JSObject result = new JSObject();
            result.put("savedCount", savedCount);
            result.put("folderPath", "Documenti/" + baseSubPath);
            call.resolve(result);
        }} catch (Exception e) {{
            call.reject("Errore salvataggio nella cartella Documenti: " + e.getMessage(), e);
        }}
    }}

    private static void grantUriPermissionsForIntent(Context context, Intent intent, ArrayList<Uri> uris) {{
        if (uris.isEmpty()) return;
        PackageManager pm = context.getPackageManager();
        List<ResolveInfo> resolved = pm.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY);
        for (ResolveInfo info : resolved) {{
            String pkg = info.activityInfo.packageName;
            for (Uri uri : uris) {{
                try {{
                    context.grantUriPermission(pkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                }} catch (Exception ignored) {{}}
            }}
        }}
    }}

    private static boolean isPackageInstalled(Context context, String packageName) {{
        try {{
            context.getPackageManager().getPackageInfo(packageName, 0);
            return true;
        }} catch (PackageManager.NameNotFoundException e) {{
            return false;
        }}
    }}

    private static String sanitizeFilename(String raw) {{
        String cleaned = raw.trim().replaceAll("[\\\\\\\\/:*?\\"<>|]+", "_").replaceAll("\\\\s+", "_");
        return cleaned.isEmpty() ? "documento.pdf" : cleaned;
    }}

    private static String[] toStringArray(JSArray arr) {{
        if (arr == null || arr.length() == 0) {{
            return new String[0];
        }}
        ArrayList<String> out = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {{
            try {{
                String val = arr.getString(i);
                if (val != null && !val.trim().isEmpty()) {{
                    out.add(val.trim());
                }}
            }} catch (Exception ignored) {{}}
        }}
        return out.toArray(new String[0]);
    }}
}}
"""


def write_email_plugin() -> None:
    JAVA_DIR.mkdir(parents=True, exist_ok=True)
    PLUGIN_FILE.write_text(EMAIL_PLUGIN_JAVA, encoding="utf-8")
    print(f"Creato plugin nativo: {PLUGIN_FILE}")


def patch_main_activity() -> None:
    if not MAIN_ACTIVITY_FILE.exists():
        raise FileNotFoundError(f"MainActivity.java non trovato in {MAIN_ACTIVITY_FILE}")

    content = MAIN_ACTIVITY_FILE.read_text(encoding="utf-8")
    if "registerPlugin(EmailLauncherPlugin.class)" in content:
        print("MainActivity.java già aggiornato con EmailLauncherPlugin.")
        return

    updated = f"""package {APP_PACKAGE};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        registerPlugin(EmailLauncherPlugin.class);
        super.onCreate(savedInstanceState);
    }}
}}
"""
    # Conserva solo se la classe era vuota/standard; altrimenti inserisce la registrazione in modo sicuro
    if re.search(r"public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}", content):
        MAIN_ACTIVITY_FILE.write_text(updated, encoding="utf-8")
    else:
        if "import android.os.Bundle;" not in content:
            content = content.replace(
                "import com.getcapacitor.BridgeActivity;",
                "import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;",
            )
        if "super.onCreate(savedInstanceState);" in content:
            content = content.replace(
                "super.onCreate(savedInstanceState);",
                "registerPlugin(EmailLauncherPlugin.class);\n        super.onCreate(savedInstanceState);",
                1,
            )
        else:
            content = re.sub(
                r"(public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{)",
                r"\1\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(EmailLauncherPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n",
                content,
                count=1,
            )
        MAIN_ACTIVITY_FILE.write_text(content, encoding="utf-8")

    print("MainActivity.java aggiornato: registrato EmailLauncherPlugin.")


def ensure_file_paths() -> None:
    FILE_PATHS_XML.parent.mkdir(parents=True, exist_ok=True)
    if not FILE_PATHS_XML.exists():
        FILE_PATHS_XML.write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<paths xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <external-path name="my_images" path="." />\n'
            '    <cache-path name="sopralluogo_cache" path="." />\n'
            '</paths>\n',
            encoding="utf-8",
        )
        print(f"Creato {FILE_PATHS_XML}")
        return

    content = FILE_PATHS_XML.read_text(encoding="utf-8")
    if "<cache-path" not in content:
        content = content.replace(
            "</paths>",
            '    <cache-path name="sopralluogo_cache" path="." />\n</paths>',
        )
        FILE_PATHS_XML.write_text(content, encoding="utf-8")
        print("Aggiunto <cache-path> a file_paths.xml.")
    else:
        print("file_paths.xml già include <cache-path>.")


if __name__ == "__main__":
    write_email_plugin()
    patch_main_activity()
    ensure_file_paths()
