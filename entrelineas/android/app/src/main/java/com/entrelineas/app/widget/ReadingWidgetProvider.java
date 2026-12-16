package com.entrelineas.app.widget;

import android.content.Context;
import android.widget.RemoteViews;

import com.entrelineas.app.R;

import org.json.JSONObject;

/** "Entrelíneas · Sigue leyendo": tu libro actual con su barrita y el recordatorio del día. */
public class ReadingWidgetProvider extends BaseWidgetProvider {
    @Override
    protected RemoteViews build(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_reading);
        JSONObject r = d.optJSONObject("reading");
        boolean done = d.optBoolean("todayDone", false);
        int streak = d.optInt("streak", 0);
        if (r == null) {
            v.setTextViewText(R.id.read_title, "Sube tu primer libro");
            v.setTextViewText(R.id.read_page, "Un PDF y a leer juntos");
            v.setProgressBar(R.id.read_bar, 100, 0, false);
        } else {
            int page = Math.max(1, r.optInt("page", 1));
            int pages = Math.max(page, r.optInt("pages", page));
            v.setTextViewText(R.id.read_title, r.optString("title", "Tu libro"));
            v.setTextViewText(R.id.read_page, "Pág. " + page + " de " + pages);
            v.setProgressBar(R.id.read_bar, pages, page, false);
        }
        String hint;
        if (!d.has("streak")) hint = "Lee un ratito hoy 💗";
        else if (done) hint = "Hoy ya encendiste tu llama 🔥";
        else if (streak > 0) hint = "Lee una página y salva tu llama de " + streak + " " + plural(streak, "día", "días") + " 🔥";
        else hint = "Lee una página y enciende tu llama ✨";
        v.setTextViewText(R.id.read_hint, hint);
        v.setOnClickPendingIntent(R.id.root, open(c, 14));
        return v;
    }
}
