package com.nexora.oneai;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NoxaPlayback")
public class NoxaPlaybackPlugin extends Plugin {
    @PluginMethod
    public void play(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("Sumber audio harus berupa URL HTTP/HTTPS untuk pemutaran latar belakang.");
            return;
        }
        Intent intent = new Intent(getContext(), NoxaPlaybackService.class);
        intent.setAction(NoxaPlaybackService.ACTION_PLAY);
        intent.putExtra("url", url);
        intent.putExtra("title", call.getString("title", "Noxa Music"));
        intent.putExtra("artist", call.getString("artist", "NEXORA-ONE AI"));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Tidak dapat memulai pemutar audio latar belakang.", error);
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        Intent intent = new Intent(getContext(), NoxaPlaybackService.class);
        intent.setAction(NoxaPlaybackService.ACTION_PAUSE);
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent intent = new Intent(getContext(), NoxaPlaybackService.class);
        intent.setAction(NoxaPlaybackService.ACTION_STOP);
        getContext().startService(intent);
        call.resolve();
    }
}
