package com.nexora.oneai;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class NoxaPlaybackService extends Service {
    public static final String ACTION_START = "com.nexora.oneai.audio.START";
    public static final String ACTION_STOP = "com.nexora.oneai.audio.STOP";
    private static final String CHANNEL_ID = "noxa_music_playback";
    private static final int NOTIFICATION_ID = 7301;

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "Noxa Music Playback", NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Kontrol pemutaran musik Noxa Music");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent == null ? "Noxa Music" : intent.getStringExtra("title");
        String artist = intent == null ? "NEXORA-ONE AI" : intent.getStringExtra("artist");
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pending = launch == null ? null : PendingIntent.getActivity(
            this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0)
        );
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(title == null ? "Noxa Music" : title)
            .setContentText(artist == null ? "NEXORA-ONE AI" : artist)
            .setSubText("Sedang memutar audio")
            .setContentIntent(pending)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(NOTIFICATION_ID, notification);
        return START_STICKY;
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
