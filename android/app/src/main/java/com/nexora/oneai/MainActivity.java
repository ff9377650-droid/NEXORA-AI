package com.nexora.oneai;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(NoxaPlaybackPlugin.class);
        registerPlugin(SpotifyAuthPlugin.class);
        super.onCreate(savedInstanceState);
        captureSpotifyCallback(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureSpotifyCallback(intent);
    }

    private void captureSpotifyCallback(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "com.nexora.oneai".equals(data.getScheme())
                && "spotify-callback".equals(data.getHost())) {
            SpotifyAuthPlugin.setPendingCallback(data.toString());
        }
    }
}
