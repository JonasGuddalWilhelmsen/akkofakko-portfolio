package no.akkofakko.app;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A read-only HTTP feed for the user's own tools.
 *
 * - GET only. There is no way to write through it.
 * - Every request needs the token, as "Authorization: Bearer <token>" or
 *   "?token=<token>". Without it: 401.
 * - The page hands over snapshots through publish(); this class never reaches
 *   into the app's storage itself.
 * - Binds to the local network only when asked; otherwise loopback.
 */
final class FeedServer {

    private final ConcurrentHashMap<String, String> payloads = new ConcurrentHashMap<>();
    private ServerSocket socket;
    private Thread accept;
    private ExecutorService workers;
    private volatile boolean running;
    private volatile String token = "";
    private volatile int port;

    boolean isRunning() { return running; }
    int getPort() { return port; }

    void publish(String name, String json) {
        if (json == null) payloads.remove(name);
        else payloads.put(name, json);
    }

    synchronized void start(int wantedPort, String wantedToken, boolean allowLan) throws IOException {
        stop();
        this.token = wantedToken == null ? "" : wantedToken;
        this.socket = new ServerSocket();
        this.socket.setReuseAddress(true);
        InetAddress address = allowLan ? null : InetAddress.getByName("127.0.0.1");
        this.socket.bind(new InetSocketAddress(address, wantedPort));
        this.port = socket.getLocalPort();
        this.workers = Executors.newFixedThreadPool(4);
        this.running = true;
        this.accept = new Thread(this::loop, "akkofakko-feed");
        this.accept.setDaemon(true);
        this.accept.start();
    }

    synchronized void stop() {
        running = false;
        try { if (socket != null) socket.close(); } catch (IOException ignored) { }
        socket = null;
        if (workers != null) workers.shutdownNow();
        workers = null;
    }

    private void loop() {
        while (running) {
            try {
                Socket client = socket.accept();
                client.setSoTimeout(5000);
                workers.execute(() -> handle(client));
            } catch (IOException e) {
                if (running) {
                    /* a busy accept loop is worse than dropping one connection */
                }
            }
        }
    }

    private void handle(Socket client) {
        try (Socket socket = client) {
            InputStream in = new BufferedInputStream(socket.getInputStream());
            String request = readLine(in);
            if (request == null) return;
            String path = "/";
            String[] parts = request.split(" ");
            if (parts.length > 1) path = parts[1];

            /* headers, only to find the token */
            String auth = null;
            for (int i = 0; i < 40; i++) {
                String line = readLine(in);
                if (line == null || line.isEmpty()) break;
                int colon = line.indexOf(':');
                if (colon > 0 && line.substring(0, colon).equalsIgnoreCase("Authorization")) {
                    auth = line.substring(colon + 1).trim();
                }
            }

            String queryToken = null;
            int q = path.indexOf('?');
            if (q >= 0) {
                for (String pair : path.substring(q + 1).split("&")) {
                    if (pair.startsWith("token=")) queryToken = pair.substring(6);
                }
                path = path.substring(0, q);
            }

            boolean bearerOk = !token.isEmpty() && ("Bearer " + token).equals(auth);
            boolean queryOk = queryToken != null && !token.isEmpty() && token.equals(queryToken);
            if (!(bearerOk || queryOk)) {
                respond(socket, 401, "{\"error\":\"missing or wrong token\"}");
                return;
            }
            if (path.equals("/") || path.isEmpty()) {
                respond(socket, 200, index());
            } else if (path.equals("/weight") || path.equals("/weighins")) {
                respond(socket, 200, orEmpty("weight"));
            } else if (path.equals("/days")) {
                respond(socket, 200, orEmpty("days"));
            } else if (path.equals("/meta")) {
                respond(socket, 200, orEmpty("meta"));
            } else if (path.equals("/all")) {
                respond(socket, 200, "{\"generated\":" + json(orEmpty("generated")) +
                        ",\"weight\":" + orEmpty("weight") + ",\"days\":" + orEmpty("days") + "}");
            } else {
                respond(socket, 404, "{\"error\":\"unknown endpoint\"}");
            }
        } catch (Exception ignored) {
            /* a broken client is not our problem */
        }
    }

    private String index() {
        return "{\"app\":\"Akko Fakko\",\"readOnly\":true,\"generated\":" + json(orEmpty("generated")) +
                ",\"endpoints\":[\"/weight\",\"/days\",\"/meta\",\"/all\"]," +
                "\"note\":\"Read-only. Weight in kilograms, food in grams.\"}";
    }

    private String orEmpty(String name) {
        String value = payloads.get(name);
        return value == null ? "null" : value;
    }

    private static String json(String raw) {
        if (raw == null || raw.equals("null")) return "null";
        return "\"" + raw.replace("\"", "\\\"") + "\"";
    }

    private static String readLine(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') return sb.toString().trim();
            if (c != '\r') sb.append((char) c);
            if (sb.length() > 4096) return sb.toString();
        }
        return sb.length() == 0 ? null : sb.toString().trim();
    }

    private static void respond(Socket socket, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        String head = "HTTP/1.1 " + status + (status == 200 ? " OK" : status == 401 ? " Unauthorized" : " Not Found") + "\r\n" +
                "Content-Type: application/json; charset=utf-8\r\n" +
                "Content-Length: " + bytes.length + "\r\n" +
                "Access-Control-Allow-Origin: *\r\n" +
                "Cache-Control: no-store\r\n" +
                "Connection: close\r\n\r\n";
        OutputStream out = new BufferedOutputStream(socket.getOutputStream());
        out.write(head.getBytes(StandardCharsets.UTF_8));
        out.write(bytes);
        out.flush();
    }
}
