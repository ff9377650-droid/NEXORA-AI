package com.nexora.oneai;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(NoxaPlaybackPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
