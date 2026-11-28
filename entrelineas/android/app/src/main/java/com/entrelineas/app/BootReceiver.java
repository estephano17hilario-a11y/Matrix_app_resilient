package com.entrelineas.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import com.entrelineas.app.widget.WidgetUpdater;

/** Tras reiniciar el teléfono: reactiva el vigilante (si estaba activo) y repinta los widgets. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (EntrelineasNativePlugin.prefs(ctx).getBoolean("watcher_on", false)) WatcherService.start(ctx);
            WidgetUpdater.updateAll(ctx);
        } catch (Throwable ignored) { }
    }
}
