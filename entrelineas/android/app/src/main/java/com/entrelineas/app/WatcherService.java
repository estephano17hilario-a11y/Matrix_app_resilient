package com.entrelineas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.entrelineas.app.widget.WidgetUpdater;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Vigilante discreto: mantiene abierto el canal en vivo (SSE) con el servidor para avisar
 * "tu pareja empezó a leer" aunque la app esté cerrada. Aviso flotante si hay permiso; si no, notificación.
 */
public class WatcherService extends Service {
    private static final String CH_WATCH = "vigilante";
    private static final String CH_ALERT = "salas_vivo";
    private volatile boolean running = false;
    private Thread worker;
    private volatile HttpURLConnection conn;

    public static void start(Context c) {
        try {
            ContextCompat.startForegroundService(c, new Intent(c, WatcherService.class));
        } catch (Throwable ignored) { }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannels();
        Notification n = new NotificationCompat.Builder(this, CH_WATCH)
                .setSmallIcon(R.drawable.ic_stat_book)
                .setContentTitle("Entrelíneas está atenta a tus salas")
                .setContentText("Te avisamos cuando tu pareja empiece a leer")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setOngoing(true)
                .setShowWhen(false)
                .setContentIntent(launchIntent())
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(7001, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(7001, n);
        } catch (Throwable t) { stopSelf(); return START_NOT_STICKY; }
        if (!running) {
            running = true;
            worker = new Thread(this::loop, "el-watcher");
            worker.setDaemon(true);
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        try { if (conn != null) conn.disconnect(); } catch (Throwable ignored) { }
        super.onDestroy();
    }

    private PendingIntent launchIntent() {
        Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (i == null) i = new Intent();
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel w = new NotificationChannel(CH_WATCH, "Vigilante de salas", NotificationManager.IMPORTANCE_MIN);
        w.setDescription("Mantiene el aviso en vivo de tus salas de lectura");
        w.setShowBadge(false);
        nm.createNotificationChannel(w);
        NotificationChannel a = new NotificationChannel(CH_ALERT, "Avisos de salas", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(a);
    }

    private void loop() {
        int backoff = 2000;
        while (running) {
            String api = EntrelineasNativePlugin.prefs(this).getString("api", null);
            String token = EntrelineasNativePlugin.prefs(this).getString("token", null);
            if (api == null || token == null || !EntrelineasNativePlugin.prefs(this).getBoolean("watcher_on", false)) { stopSelf(); return; }
            try {
                URL url = new URL(api.replaceAll("/$", "") + "/api/stream");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestProperty("Authorization", "Bearer " + token);
                conn.setRequestProperty("Accept", "text/event-stream");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(75000);
                if (conn.getResponseCode() == 401) { EntrelineasNativePlugin.prefs(this).edit().putBoolean("watcher_on", false).apply(); stopSelf(); return; }
                try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                    backoff = 2000;
                    String line;
                    while (running && (line = r.readLine()) != null) {
                        if (line.startsWith("data:")) handle(line.substring(5).trim());
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                try { if (conn != null) conn.disconnect(); } catch (Throwable ignored) { }
            }
            if (!running) return;
            try { Thread.sleep(backoff); } catch (InterruptedException e) { return; }
            backoff = Math.min(backoff * 2, 30000);
        }
    }

    private void handle(String json) {
        try {
            JSONObject o = new JSONObject(json);
            String t = o.optString("t");
            if ("room".equals(t) || "library".equals(t)) { return; }
            if (!"inbox".equals(t)) return;
            JSONObject item = o.optJSONObject("item");
            if (item == null) return;
            String kind = item.optString("kind");
            if ("achievement".equals(kind) || MainActivity.visible) return;
            String title = item.optString("title");
            String body = item.optString("body");
            if (OverlayHelper.canShow(this)) {
                OverlayHelper.show(getApplicationContext(), title, body, null);
            } else {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                Notification n = new NotificationCompat.Builder(this, CH_ALERT)
                        .setSmallIcon(R.drawable.ic_stat_book)
                        .setContentTitle(title).setContentText(body)
                        .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                        .setAutoCancel(true).setContentIntent(launchIntent())
                        .setPriority(NotificationCompat.PRIORITY_HIGH).build();
                nm.notify((int) (System.currentTimeMillis() % 100000) + 8000, n);
            }
        } catch (Throwable ignored) { }
    }
}
