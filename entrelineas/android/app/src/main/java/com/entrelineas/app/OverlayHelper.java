package com.entrelineas.app;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.OvershootInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Aviso flotante suave que aparece sobre cualquier app (requiere "Mostrar sobre otras apps").
 * No roba el foco ni bloquea el toque: se ve unos segundos, se toca para abrir o se desliza hacia arriba para irse.
 */
public final class OverlayHelper {
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static View current;
    private static Runnable pendingHide;

    private OverlayHelper() { }

    public static boolean canShow(Context c) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(c);
    }

    private static int dp(Context c, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
    }

    public static void show(final Context ctx, final String title, final String body, final String roomId) {
        if (!canShow(ctx)) return;
        UI.post(() -> {
            try { render(ctx, title, body); } catch (Throwable ignored) { }
        });
    }

    private static void render(final Context ctx, String title, String body) {
        final WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        hide(wm, false);

        LinearLayout card = new LinearLayout(ctx);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 16), dp(ctx, 12));
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xF7FFFFFF, 0xF7F4EEFF});
        bg.setCornerRadius(dp(ctx, 22));
        bg.setStroke(dp(ctx, 1), 0x33EF4880);
        card.setBackground(bg);
        card.setElevation(dp(ctx, 10));

        TextView icon = new TextView(ctx);
        icon.setText("💗");
        icon.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        icon.setGravity(Gravity.CENTER);
        GradientDrawable ib = new GradientDrawable();
        ib.setShape(GradientDrawable.OVAL);
        ib.setColor(0xFFFFE3EE);
        icon.setBackground(ib);
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(ctx, 44), dp(ctx, 44));
        ip.rightMargin = dp(ctx, 12);
        card.addView(icon, ip);

        LinearLayout col = new LinearLayout(ctx);
        col.setOrientation(LinearLayout.VERTICAL);
        TextView t = new TextView(ctx);
        t.setText(title);
        t.setTextColor(0xFF2A1840);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setMaxLines(1);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        col.addView(t);
        if (body != null && !body.isEmpty()) {
            TextView b = new TextView(ctx);
            b.setText(body);
            b.setTextColor(0xFF6B5A85);
            b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            b.setMaxLines(2);
            b.setEllipsize(android.text.TextUtils.TruncateAt.END);
            col.addView(b);
        }
        card.addView(col, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        int width = ctx.getResources().getDisplayMetrics().widthPixels - dp(ctx, 24);
        final WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                Math.min(width, dp(ctx, 460)), WindowManager.LayoutParams.WRAP_CONTENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(ctx, 44);

        final float[] down = new float[1];
        card.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: down[0] = e.getRawY(); return true;
                case MotionEvent.ACTION_MOVE: {
                    float dy = e.getRawY() - down[0];
                    if (dy < 0) v.setTranslationY(dy);
                    return true;
                }
                case MotionEvent.ACTION_UP: {
                    float dy = e.getRawY() - down[0];
                    if (dy < -dp(ctx, 28)) { hide(wm, true); }
                    else if (Math.abs(dy) < dp(ctx, 8)) { openApp(ctx); hide(wm, true); }
                    else v.animate().translationY(0).setDuration(160).start();
                    return true;
                }
                default: return false;
            }
        });

        card.setAlpha(0f);
        card.setTranslationY(-dp(ctx, 90));
        wm.addView(card, lp);
        current = card;
        card.animate().alpha(1f).translationY(0).setDuration(420).setInterpolator(new OvershootInterpolator(1.1f)).start();

        pendingHide = () -> hide(wm, true);
        UI.postDelayed(pendingHide, 6500);
    }

    private static void openApp(Context ctx) {
        Intent i = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (i != null) {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            ctx.startActivity(i);
        }
    }

    private static void hide(final WindowManager wm, boolean animate) {
        final View v = current;
        if (pendingHide != null) { UI.removeCallbacks(pendingHide); pendingHide = null; }
        if (v == null) return;
        current = null;
        Runnable remove = () -> { try { wm.removeView(v); } catch (Throwable ignored) { } };
        if (!animate) { remove.run(); return; }
        v.animate().alpha(0f).translationY(-v.getHeight()).setDuration(260).setListener(new AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(Animator a) { remove.run(); }
        }).start();
    }
}
