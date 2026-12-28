package com.nexora.oneai;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import androidx.annotation.Nullable;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

public class NoxaPlaybackService extends MediaSessionService {
    public static final String ACTION_PLAY = "com.nexora.oneai.audio.PLAY";
    public static final String ACTION_PAUSE = "com.nexora.oneai.audio.PAUSE";
    public static final String ACTION_STOP = "com.nexora.oneai.audio.STOP";
    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override public void onCreate() {
        super.onCreate();
        player = new ExoPlayer.Builder(this).build();
        mediaSession = new MediaSession.Builder(this, player).build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        int result = super.onStartCommand(intent, flags, startId);
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_PLAY.equals(action)) {
                String url = intent.getStringExtra("url");
                if (url != null) {
                    MediaItem item = new MediaItem.Builder()
                        .setUri(url)
                        .setMediaMetadata(new androidx.media3.common.MediaMetadata.Builder()
                            .setTitle(intent.getStringExtra("title"))
                            .setArtist(intent.getStringExtra("artist"))
                            .build())
                        .build();
                    player.setMediaItem(item);
                    player.prepare();
                    player.play();
                }
            } else if (ACTION_PAUSE.equals(action)) {
                player.pause();
            } else if (ACTION_STOP.equals(action)) {
                player.stop();
                player.clearMediaItems();
                stopSelf();
            }
        }
        return START_NOT_STICKY;
    }

    @Nullable @Override public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override public void onTaskRemoved(@Nullable Intent rootIntent) {
        if (player != null && !player.getPlayWhenReady()) {
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        if (mediaSession != null) mediaSession.release();
        if (player != null) player.release();
        super.onDestroy();
    }
}
