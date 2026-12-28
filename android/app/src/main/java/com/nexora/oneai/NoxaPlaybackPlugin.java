package com.nexora.oneai;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NoxaPlayback")
public class NoxaPlaybackPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        String title = call.getString("title", "Noxa Music");
        String artist = call.getString("artist", "NEXORA-ONE AI");
        Intent intent = new Intent(getContext(), NoxaPlaybackService.class);
        intent.setAction(NoxaPlaybackService.ACTION_START);
        intent.putExtra("title", title);
        intent.putExtra("artist", artist);
        try {
            androidx.core.content.ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Tidak dapat memulai layanan audio latar belakang.", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent intent = new Intent(getContext(), NoxaPlaybackService.class);
        intent.setAction(NoxaPlaybackService.ACTION_STOP);
        getContext().startService(intent);
        call.resolve();
    }
}
