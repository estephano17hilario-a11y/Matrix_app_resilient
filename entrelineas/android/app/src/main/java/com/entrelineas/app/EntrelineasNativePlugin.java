package com.entrelineas.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.entrelineas.app.widget.WidgetUpdater;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Puente JS ⇄ nativo: datos de widgets, aviso flotante (overlay) y vigilante de salas. */
@CapacitorPlugin(name = "EntrelineasNative")
public class EntrelineasNativePlugin extends Plugin {
    public static final String PREFS = "el_native";

    public static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void setWidgetData(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.resolve(); return; }
        prefs(getContext()).edit().putString("widget_json", json).apply();
        WidgetUpdater.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void canOverlay(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext()));
        call.resolve(o);
    }

    @PluginMethod
    public void requestOverlay(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) { }
        call.resolve();
    }

    @PluginMethod
    public void showOverlay(PluginCall call) {
        OverlayHelper.show(getContext().getApplicationContext(), call.getString("title", ""), call.getString("body", ""), call.getString("roomId"));
        call.resolve();
    }

    @PluginMethod
    public void startWatcher(PluginCall call) {
        String api = call.getString("api");
        String token = call.getString("token");
        if (api == null || token == null) { call.resolve(); return; }
        prefs(getContext()).edit().putString("api", api).putString("token", token).putBoolean("watcher_on", true).apply();
        WatcherService.start(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stopWatcher(PluginCall call) {
        prefs(getContext()).edit().putBoolean("watcher_on", false).remove("token").apply();
        getContext().stopService(new Intent(getContext(), WatcherService.class));
        call.resolve();
    }
}
