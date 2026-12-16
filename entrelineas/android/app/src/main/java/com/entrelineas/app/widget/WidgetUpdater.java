package com.entrelineas.app.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

public final class WidgetUpdater {
    private WidgetUpdater() { }

    public static void updateAll(Context c) {
        Class<?>[] all = {StreakWidgetProvider.class, RoomWidgetProvider.class, ReadingWidgetProvider.class};
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        for (Class<?> k : all) {
            int[] ids = mgr.getAppWidgetIds(new ComponentName(c, k));
            if (ids.length == 0) continue;
            Intent i = new Intent(c, k);
            i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            c.sendBroadcast(i);
        }
    }
}
