package no.akkofakko.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;

/**
 * Keeps the read-only feed answering while the app is in the background.
 *
 * Android stops a process that only exists to hold a socket, so the feed runs
 * in a foreground service with a quiet notification. Nothing else in this app
 * runs in the background, and switching the feed off stops the service.
 */
public class FeedService extends Service {

    static final String ACTION_START = "no.akkofakko.app.FEED_START";
    static final String ACTION_STOP = "no.akkofakko.app.FEED_STOP";
    static final String EXTRA_PORT = "port";
    static final String EXTRA_TOKEN = "token";
    static final String EXTRA_LAN = "lan";

    private static final String CHANNEL = "feed";
    private static final int NOTIFICATION_ID = 4712;

    private static FeedServer server;

    /** The one server instance, so the activity can publish into it. */
    static FeedServer server() {
        return server;
    }

    static void start(Context context, int port, String token, boolean allowLan) {
        Intent intent = new Intent(context, FeedService.class);
        intent.setAction(ACTION_START);
        intent.putExtra(EXTRA_PORT, port);
        intent.putExtra(EXTRA_TOKEN, token);
        intent.putExtra(EXTRA_LAN, allowLan);
        context.startForegroundService(intent);
    }

    static void stop(Context context) {
        context.startService(new Intent(context, FeedService.class).setAction(ACTION_STOP));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            if (server != null) {
                server.stop();
                server = null;
            }
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        int port = intent == null ? 0 : intent.getIntExtra(EXTRA_PORT, 0);
        String token = intent == null ? "" : intent.getStringExtra(EXTRA_TOKEN);
        boolean allowLan = intent == null || intent.getBooleanExtra(EXTRA_LAN, false);

        startForeground(NOTIFICATION_ID, notification(port, allowLan));
        if (server == null || !server.isRunning()) {
            server = new FeedServer();
        }
        try {
            if (!server.isRunning()) {
                server.start(port, token, allowLan);
            }
        } catch (Exception e) {
            /* the page reports this through feedStatus() */
        }
        return START_STICKY;
    }

    private Notification notification(int port, boolean allowLan) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null && manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Read-only feed",
                    NotificationManager.IMPORTANCE_MIN);
            channel.setDescription("Shows while the feed for your own tools is on.");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
                .setContentTitle("Akko Fakko feed is on")
                .setContentText("Read-only, on port " + port + (allowLan ? ", local network" : ", this device only"))
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentIntent(open)
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        if (server != null) {
            server.stop();
            server = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
