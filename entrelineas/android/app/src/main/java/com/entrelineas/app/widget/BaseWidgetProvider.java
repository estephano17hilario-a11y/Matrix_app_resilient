package com.entrelineas.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import com.entrelineas.app.EntrelineasNativePlugin;

import org.json.JSONObject;

/** Base: lee el JSON que la app guardó con setWidgetData y pinta un RemoteViews. */
public abstract class BaseWidgetProvider extends AppWidgetProvider {
    protected abstract RemoteViews build(Context c, JSONObject d);

    @Override
    public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        JSONObject d = load(c);
        for (int id : ids) {
            try { mgr.updateAppWidget(id, build(c, d)); } catch (Throwable ignored) { }
        }
    }

    protected static JSONObject load(Context c) {
        try {
            String s = EntrelineasNativePlugin.prefs(c).getString("widget_json", null);
            if (s != null) return new JSONObject(s);
        } catch (Throwable ignored) { }
        return new JSONObject();
    }

    protected static PendingIntent open(Context c, int req) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    protected static String plural(int n, String one, String many) { return n == 1 ? one : many; }
}
