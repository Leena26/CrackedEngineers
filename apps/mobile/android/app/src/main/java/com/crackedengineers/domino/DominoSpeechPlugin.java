package com.crackedengineers.domino;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * "Say what you see": Android's built-in speech recogniser, offline preferred (en-GB), no internet needed
 * once the offline English speech pack is on the device. Nothing is shipped in the app.
 * start({language}) resolves {text} with the final transcript; JS event: partial {text}.
 * Error codes: PERMISSION, NO_RECOGNIZER, OFFLINE, NO_MATCH, BUSY, CANCELLED, FAILED.
 */
@CapacitorPlugin(
    name = "DominoSpeech",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class DominoSpeechPlugin extends Plugin {
    private static final String TAG = "DominoSpeech";

    private SpeechRecognizer recognizer;
    private PluginCall active;
    private String lastPartial = "";

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) begin(call);
        else call.reject("Microphone permission was not given. Type what you see instead.", "PERMISSION");
    }

    private void begin(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("This device has no speech recogniser. Type what you see instead.", "NO_RECOGNIZER");
            return;
        }
        if (active != null) {
            PluginCall old = active;
            active = null;
            old.reject("Stopped", "CANCELLED");
        }
        active = call;
        lastPartial = "";
        final String language = call.getString("language", "en-GB");
        getActivity().runOnUiThread(() -> {
            try {
                destroyRecognizer();
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(listener);
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                // people under stress pause: give them a little longer before it stops
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L);
                recognizer.startListening(intent);
            } catch (Exception e) {
                Log.w(TAG, "start failed", e);
                finishError("Voice could not start. Type what you see instead.", "FAILED");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (recognizer != null) recognizer.stopListening(); // onResults / onError still follow
        });
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        PluginCall c = active;
        active = null;
        getActivity().runOnUiThread(this::destroyRecognizer);
        if (c != null) c.reject("Cancelled", "CANCELLED");
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        destroyRecognizer();
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try {
                recognizer.cancel();
                recognizer.destroy();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
    }

    private void finishText(String text) {
        PluginCall c = active;
        active = null;
        if (c == null) return;
        JSObject ret = new JSObject();
        ret.put("text", text == null ? "" : text);
        c.resolve(ret);
        getActivity().runOnUiThread(this::destroyRecognizer);
    }

    private void finishError(String message, String code) {
        PluginCall c = active;
        active = null;
        if (c != null) c.reject(message, code);
        getActivity().runOnUiThread(this::destroyRecognizer);
    }

    private static String first(Bundle results) {
        if (results == null) return "";
        ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return list == null || list.isEmpty() || list.get(0) == null ? "" : list.get(0);
    }

    private final RecognitionListener listener = new RecognitionListener() {
        @Override public void onReadyForSpeech(Bundle params) {}
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int eventType, Bundle params) {}

        @Override
        public void onPartialResults(Bundle partialResults) {
            String text = first(partialResults);
            if (text.isEmpty()) return;
            lastPartial = text;
            JSObject ev = new JSObject();
            ev.put("text", text);
            notifyListeners("partial", ev);
        }

        @Override
        public void onResults(Bundle results) {
            String text = first(results);
            finishText(text.isEmpty() ? lastPartial : text);
        }

        @Override
        public void onError(int error) {
            Log.w(TAG, "recogniser error " + error);
            // keep whatever was heard before a timeout / stop
            if (!lastPartial.isEmpty() && (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_CLIENT)) {
                finishText(lastPartial);
                return;
            }
            switch (error) {
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    finishError("Microphone permission was not given. Type what you see instead.", "PERMISSION");
                    break;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                case SpeechRecognizer.ERROR_SERVER:
                case 12: // ERROR_LANGUAGE_NOT_SUPPORTED (API 31)
                case 13: // ERROR_LANGUAGE_UNAVAILABLE (API 31)
                    finishError("The offline English speech pack isn't on this device. Type what you see instead.", "OFFLINE");
                    break;
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                    finishText("");
                    break;
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                    finishError("Voice is busy. Try again, or type what you see.", "BUSY");
                    break;
                default:
                    finishError("Voice stopped (error " + error + "). Type what you see instead.", "FAILED");
            }
        }
    };
}
