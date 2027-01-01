package com.nexora.oneai;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "SpotifyAuth")
public class SpotifyAuthPlugin extends Plugin {
    private static volatile SpotifyAuthPlugin instance;
    private static volatile String pendingCallback;

    @Override
    public void load() {
        instance = this;
        String callback = pendingCallback;
        if (callback != null) notifyListeners("callback", callbackPayload(callback));
    }

    public static void setPendingCallback(String callback) {
        pendingCallback = callback;
        SpotifyAuthPlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("callback", callbackPayload(callback));
    }

    private static JSONObject callbackPayload(String callback) {
        JSONObject value = new JSONObject();
        try { value.put("url", callback); } catch (JSONException ignored) {}
        return value;
    }

    @PluginMethod
    public void openAuthorization(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://accounts.spotify.com/authorize?")) {
            call.reject("URL otorisasi Spotify tidak valid.");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Tidak dapat membuka halaman Spotify.", error);
        }
    }

    @PluginMethod
    public void getPendingCallback(PluginCall call) {
        String callback = pendingCallback;
        if (callback == null) call.resolve();
        else {
            call.resolve(callbackPayload(callback));
            pendingCallback = null;
        }
    }

    @PluginMethod
    public void clearPendingCallback(PluginCall call) {
        pendingCallback = null;
        call.resolve();
    }
}
