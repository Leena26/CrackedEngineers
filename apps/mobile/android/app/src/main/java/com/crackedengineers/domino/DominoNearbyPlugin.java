package com.crackedengineers.domino;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.Intent;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.ConnectionsStatusCodes;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Device-to-device mesh using Google Nearby Connections (Bluetooth + Wi-Fi Direct), no internet needed.
 * P2P_CLUSTER: every device advertises and discovers at once and accepts every connection.
 * JS events: peerConnected {endpointId,name}, peerLost {endpointId}, message {endpointId,data}, log {message}.
 */
@CapacitorPlugin(name = "DominoNearby")
public class DominoNearbyPlugin extends Plugin {
    private static final String TAG = "DominoNearby";
    private static final String SERVICE_ID = "com.domino.mesh";
    private static final Strategy STRATEGY = Strategy.P2P_CLUSTER;
    private static final int PERM_REQUEST = 4711;

    private ConnectionsClient client;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String localName = "Domino";
    private boolean running = false;

    /** endpointId -> remote name, for connected peers. */
    private final Map<String, String> connected = new ConcurrentHashMap<>();
    /** endpointId -> remote name, for discovered (in range) endpoints. */
    private final Map<String, String> discovered = new ConcurrentHashMap<>();
    /** endpointId -> remote name, connection handshake in progress. */
    private final Map<String, String> pending = new ConcurrentHashMap<>();

    @Override
    public void load() {
        client = Nearby.getConnectionsClient(getContext());
    }

    // ---------------- permissions ----------------

    private String[] requiredPermissions() {
        List<String> p = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 31) {
            p.add(Manifest.permission.BLUETOOTH_SCAN);
            p.add(Manifest.permission.BLUETOOTH_ADVERTISE);
            p.add(Manifest.permission.BLUETOOTH_CONNECT);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            p.add(Manifest.permission.NEARBY_WIFI_DEVICES);
        }
        p.add(Manifest.permission.ACCESS_FINE_LOCATION);
        p.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        return p.toArray(new String[0]);
    }

    private List<String> missingPermissions() {
        List<String> missing = new ArrayList<>();
        for (String perm : requiredPermissions()) {
            if (ContextCompat.checkSelfPermission(getContext(), perm) != PackageManager.PERMISSION_GRANTED) {
                missing.add(perm);
            }
        }
        return missing;
    }

    private boolean bluetoothEnabled() {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter a = bm == null ? null : bm.getAdapter();
        return a != null && a.isEnabled();
    }

    private long lastBtPrompt = 0;

    /** Ask Android to switch Bluetooth on (system dialog), at most every 20 s. */
    private void promptBluetooth() {
        long now = System.currentTimeMillis();
        if (now - lastBtPrompt < 20000) return;
        lastBtPrompt = now;
        try {
            Intent i = new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE);
            getActivity().startActivity(i);
        } catch (Exception e) {
            log("Could not ask to turn on Bluetooth: " + e.getMessage());
        }
    }

    private boolean locationEnabled() {
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        return lm != null && LocationManagerCompat.isLocationEnabled(lm);
    }

    // ---------------- plugin methods ----------------

    @PluginMethod
    public void start(PluginCall call) {
        String name = call.getString("name", "Domino");
        List<String> missing = missingPermissions();
        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(getActivity(), missing.toArray(new String[0]), PERM_REQUEST);
            call.reject("Waiting for Bluetooth/location permission", "PERMISSIONS");
            return;
        }
        if (!bluetoothEnabled()) {
            promptBluetooth();
            call.reject("Bluetooth is off", "BLUETOOTH_OFF");
            return;
        }
        if (running && name.equals(localName)) {
            call.resolve();
            return;
        }
        if (running) stopAll();
        localName = name;
        running = true;
        startAdvertising();
        startDiscovery();
        if (!locationEnabled()) log("Location is off: some devices need it on to find peers");
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopAll();
        call.resolve();
    }

    @PluginMethod
    public void send(PluginCall call) {
        String endpointId = call.getString("endpointId");
        String data = call.getString("data", "");
        if (endpointId == null || !connected.containsKey(endpointId)) {
            call.reject("Not connected to " + endpointId);
            return;
        }
        byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > ConnectionsClient.MAX_BYTES_DATA_SIZE) {
            call.reject("Payload too large: " + bytes.length);
            return;
        }
        client.sendPayload(endpointId, Payload.fromBytes(bytes))
                .addOnSuccessListener(v -> call.resolve())
                .addOnFailureListener(e -> call.reject("Send failed: " + e.getMessage()));
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("running", running);
        JSArray peers = new JSArray();
        for (Map.Entry<String, String> e : connected.entrySet()) {
            JSObject p = new JSObject();
            p.put("endpointId", e.getKey());
            p.put("name", e.getValue());
            peers.put(p);
        }
        ret.put("peers", peers);
        ret.put("locationEnabled", locationEnabled());
        ret.put("bluetoothEnabled", bluetoothEnabled());
        JSArray miss = new JSArray();
        for (String m : missingPermissions()) miss.put(m);
        ret.put("missingPermissions", miss);
        call.resolve(ret);
    }

    @Override
    protected void handleOnDestroy() {
        stopAll();
        super.handleOnDestroy();
    }

    // ---------------- nearby ----------------

    private void stopAll() {
        running = false;
        main.removeCallbacksAndMessages(null);
        try {
            client.stopAdvertising();
            client.stopDiscovery();
            client.stopAllEndpoints();
        } catch (Exception ignored) {
        }
        for (String id : connected.keySet()) emitLost(id);
        connected.clear();
        discovered.clear();
        pending.clear();
    }

    private void startAdvertising() {
        AdvertisingOptions opts = new AdvertisingOptions.Builder().setStrategy(STRATEGY).build();
        client.startAdvertising(localName, SERVICE_ID, lifecycle, opts)
                .addOnSuccessListener(v -> log("Advertising as " + displayName(localName)))
                .addOnFailureListener(e -> {
                    if (isStatus(e, ConnectionsStatusCodes.STATUS_ALREADY_ADVERTISING)) return;
                    log("Advertising failed: " + e.getMessage());
                    retryLater(this::startAdvertising, 5000);
                });
    }

    private void startDiscovery() {
        DiscoveryOptions opts = new DiscoveryOptions.Builder().setStrategy(STRATEGY).build();
        client.startDiscovery(SERVICE_ID, discovery, opts)
                .addOnSuccessListener(v -> log("Looking for nearby devices"))
                .addOnFailureListener(e -> {
                    if (isStatus(e, ConnectionsStatusCodes.STATUS_ALREADY_DISCOVERING)) return;
                    log("Discovery failed: " + e.getMessage());
                    retryLater(this::startDiscovery, 5000);
                });
    }

    /** Discovery only reports an endpoint once; restart it so lost peers are found again. */
    private void restartDiscovery() {
        if (!running) return;
        client.stopDiscovery();
        retryLater(this::startDiscovery, 1000);
    }

    private void retryLater(Runnable r, long ms) {
        main.postDelayed(() -> {
            if (running) r.run();
        }, ms);
    }

    private void requestConnection(String endpointId) {
        if (!running || connected.containsKey(endpointId) || pending.containsKey(endpointId)) return;
        String name = discovered.get(endpointId);
        pending.put(endpointId, name == null ? "?" : name);
        client.requestConnection(localName, endpointId, lifecycle)
                .addOnFailureListener(e -> {
                    pending.remove(endpointId);
                    if (isStatus(e, ConnectionsStatusCodes.STATUS_ALREADY_CONNECTED_TO_ENDPOINT)) return;
                    log("Connect to " + displayName(name) + " failed: " + e.getMessage());
                    // Retry with jitter while it is still in range.
                    retryLater(() -> {
                        if (discovered.containsKey(endpointId)) requestConnection(endpointId);
                    }, 2000 + (long) (Math.random() * 3000));
                });
    }

    private final EndpointDiscoveryCallback discovery = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String endpointId, @NonNull DiscoveredEndpointInfo info) {
            if (!SERVICE_ID.equals(info.getServiceId())) return;
            String remote = info.getEndpointName();
            discovered.put(endpointId, remote);
            log("Found " + displayName(remote));
            // Tie-break so both sides don't dial at once: the smaller name dials first,
            // the other side dials too after a delay in case it was never discovered.
            long delay = localName.compareTo(remote) < 0 ? 0 : 4000;
            retryLater(() -> requestConnection(endpointId), delay);
        }

        @Override
        public void onEndpointLost(@NonNull String endpointId) {
            discovered.remove(endpointId);
        }
    };

    private final ConnectionLifecycleCallback lifecycle = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String endpointId, @NonNull ConnectionInfo info) {
            pending.put(endpointId, info.getEndpointName());
            client.acceptConnection(endpointId, payloads)
                    .addOnFailureListener(e -> log("Accept failed: " + e.getMessage()));
        }

        @Override
        public void onConnectionResult(@NonNull String endpointId, @NonNull ConnectionResolution result) {
            String name = pending.remove(endpointId);
            if (name == null) name = discovered.get(endpointId);
            if (result.getStatus().isSuccess()) {
                connected.put(endpointId, name == null ? endpointId : name);
                log("Connected to " + displayName(name));
                JSObject ev = new JSObject();
                ev.put("endpointId", endpointId);
                ev.put("name", name == null ? endpointId : name);
                notifyListeners("peerConnected", ev);
            } else {
                log("Connection to " + displayName(name) + " rejected (" + result.getStatus().getStatusCode() + ")");
                retryLater(() -> {
                    if (discovered.containsKey(endpointId)) requestConnection(endpointId);
                }, 3000);
            }
        }

        @Override
        public void onDisconnected(@NonNull String endpointId) {
            String name = connected.remove(endpointId);
            discovered.remove(endpointId);
            log("Lost " + displayName(name));
            emitLost(endpointId);
            restartDiscovery();
        }
    };

    private final PayloadCallback payloads = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String endpointId, @NonNull Payload payload) {
            if (payload.getType() != Payload.Type.BYTES || payload.asBytes() == null) return;
            JSObject ev = new JSObject();
            ev.put("endpointId", endpointId);
            ev.put("data", new String(payload.asBytes(), StandardCharsets.UTF_8));
            notifyListeners("message", ev);
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String endpointId, @NonNull PayloadTransferUpdate update) {
        }
    };

    private void emitLost(String endpointId) {
        JSObject ev = new JSObject();
        ev.put("endpointId", endpointId);
        notifyListeners("peerLost", ev);
    }

    private static boolean isStatus(Exception e, int code) {
        return e instanceof com.google.android.gms.common.api.ApiException
                && ((com.google.android.gms.common.api.ApiException) e).getStatusCode() == code;
    }

    private static String displayName(String endpointName) {
        if (endpointName == null) return "device";
        int i = endpointName.lastIndexOf('|');
        return i < 0 ? endpointName : endpointName.substring(0, i);
    }

    private void log(String msg) {
        Log.i(TAG, msg);
        JSObject ev = new JSObject();
        ev.put("message", msg);
        notifyListeners("log", ev);
    }
}
