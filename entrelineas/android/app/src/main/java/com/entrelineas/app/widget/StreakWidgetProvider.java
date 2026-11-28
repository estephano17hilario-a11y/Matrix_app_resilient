package com.entrelineas.app.widget;

import android.content.Context;
import android.widget.RemoteViews;

import com.entrelineas.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** "Entrelíneas · Racha": días seguidos, la semana en puntitos y la meta de hoy. */
public class StreakWidgetProvider extends BaseWidgetProvider {
    private static final int[] DOT = {R.id.d0, R.id.d1, R.id.d2, R.id.d3, R.id.d4, R.id.d5, R.id.d6};
    private static final int[] LBL = {R.id.l0, R.id.l1, R.id.l2, R.id.l3, R.id.l4, R.id.l5, R.id.l6};
    private static final String[] DAYS = {"D", "L", "M", "X", "J", "V", "S"};

    @Override
    protected RemoteViews build(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_streak);
        int streak = d.optInt("streak", 0);
        boolean done = d.optBoolean("todayDone", false);
        int pages = d.optInt("todayPages", 0);
        int goal = Math.max(1, d.optInt("goal", 10));
        v.setTextViewText(R.id.streak_num, String.valueOf(streak));
        v.setTextViewText(R.id.streak_label, plural(streak, "día seguido", "días seguidos"));
        v.setTextViewText(R.id.streak_flame, streak > 0 ? (done ? "🔥" : "🕯️") : "✨");
        JSONArray last7 = d.optJSONArray("last7");
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, -6);
        for (int i = 0; i < 7; i++) {
            int p = last7 != null ? last7.optInt(i, 0) : 0;
            v.setImageViewResource(DOT[i], p > 0 ? R.drawable.dot_on : R.drawable.dot_off);
            v.setTextViewText(LBL[i], DAYS[cal.get(Calendar.DAY_OF_WEEK) - 1]);
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        String goalTxt = done ? "¡Meta de hoy cumplida! 💗" : "Hoy: " + pages + " / " + goal + " págs.";
        if (!d.has("streak")) goalTxt = "Abre Entrelíneas para empezar";
        v.setTextViewText(R.id.streak_goal, goalTxt);
        v.setOnClickPendingIntent(R.id.root, open(c, 11));
        return v;
    }
}
