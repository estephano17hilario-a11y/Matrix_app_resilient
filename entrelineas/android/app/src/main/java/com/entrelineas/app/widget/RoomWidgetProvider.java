package com.entrelineas.app.widget;

import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;

import com.entrelineas.app.R;

import org.json.JSONObject;

/** "Entrelíneas · Sala": estado de la sala, con quién lees y atajo para entrar. */
public class RoomWidgetProvider extends BaseWidgetProvider {
    @Override
    protected RemoteViews build(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_room);
        JSONObject room = d.optJSONObject("room");
        if (room == null) {
            v.setTextViewText(R.id.room_name, "Sin sala todavía");
            v.setTextViewText(R.id.room_status, "Crea una y pásale el código a tu pareja");
            v.setTextViewText(R.id.room_partner, "");
            v.setTextViewText(R.id.room_btn, "Abrir Entrelíneas");
            v.setViewVisibility(R.id.room_code, View.GONE);
        } else {
            boolean reading = "reading".equals(room.optString("status"));
            String partner = room.optString("partner", "");
            boolean here = room.optBoolean("partnerHere", false);
            v.setTextViewText(R.id.room_name, room.optString("name", "Nuestra sala"));
            if (reading) {
                String book = room.optString("book", "");
                v.setTextViewText(R.id.room_status, "Leyendo «" + book + "» · pág. " + room.optInt("page", 1));
                v.setTextViewText(R.id.room_btn, "Unirme a la lectura");
            } else {
                v.setTextViewText(R.id.room_status, "Sin lectura activa");
                v.setTextViewText(R.id.room_btn, "Abrir sala");
            }
            if (partner == null || partner.isEmpty() || "null".equals(partner)) {
                v.setTextViewText(R.id.room_partner, "Esperando a tu pareja…");
            } else {
                v.setTextViewText(R.id.room_partner, (here ? "🟢 " : "⚪ ") + partner + (here ? " está en la sala" : " no está ahora"));
            }
            v.setViewVisibility(R.id.room_code, View.VISIBLE);
            v.setTextViewText(R.id.room_code, "Código " + room.optString("code", ""));
        }
        v.setOnClickPendingIntent(R.id.root, open(c, 12));
        v.setOnClickPendingIntent(R.id.room_btn, open(c, 13));
        return v;
    }
}
