/*
 * Copyright 2026 XMart Track
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.notificators;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;

/**
 * Natural online Urdu voices for voice alerts (Google Cloud Text-to-Speech or Microsoft Azure Speech). The
 * server turns the sentence into an MP3 once (kept in media/voice-cache), and the phone plays it; phones fall
 * back to their own voice when this is off or fails. The API key stays on the server (media/voice-cloud.json,
 * only readable by the server), never sent to browsers or phones.
 */
@Singleton
public class XmartCloudVoice {

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartCloudVoice.class);

    public record Settings(String provider, String key, String region, String voice) {
        public boolean enabled() {
            return ("google".equals(provider) || "azure".equals(provider) || "elevenlabs".equals(provider)
                    || "uplift".equals(provider))
                    && key != null && !key.isEmpty() && voice != null && !voice.isEmpty();
        }
    }

    public record Voice(String name, String language, String gender, String label) {
    }

    private static final String ELEVEN = "https://api.elevenlabs.io";
    private static final String UPLIFT = "https://api.upliftai.org";

    /** Uplift AI's Pakistani Urdu voices (Orator) */
    private static final List<Voice> UPLIFT_VOICES = List.of(
            new Voice("v_30s70t3a", "ur-PK", "female", "Uplift News (Urdu, news reader)"),
            new Voice("v_meklc281", "ur-PK", "female", "Uplift Urdu (conversational)"),
            new Voice("v_8eelc901", "ur-PK", "male", "Uplift Info (Urdu, clear)"));

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Path settingsFile;
    private final Path cache;
    private Settings settings = new Settings("off", "", "", "");

    @Inject
    public XmartCloudVoice(Config config) {
        String media = config.getString(Keys.MEDIA_PATH);
        Path base = media != null ? Paths.get(media).toAbsolutePath().normalize() : Paths.get("media");
        settingsFile = base.resolve("voice-cloud.json");
        cache = base.resolve("voice-cache");
        try {
            if (Files.exists(settingsFile)) {
                settings = mapper.readValue(settingsFile.toFile(), Settings.class);
            }
        } catch (IOException e) {
            LOGGER.warn("Voice settings could not be read", e);
        }
    }

    public synchronized Settings getSettings() {
        return settings;
    }

    public synchronized boolean enabled() {
        return settings.enabled();
    }

    /** an empty key keeps the saved one */
    public synchronized void setSettings(Settings value) throws IOException {
        String key = value.key() == null || value.key().isBlank() ? settings.key() : value.key().trim();
        if (!value.provider().equals(settings.provider()) && (value.key() == null || value.key().isBlank())) {
            key = "";
        }
        String voice = value.voice() != null ? value.voice().trim() : "";
        if ("elevenlabs".equals(value.provider()) && voice.startsWith("shared:") && !key.isEmpty()) {
            try {
                // a library voice is added to the account once, then its own id is kept
                voice = elevenVoiceId(new Settings(value.provider(), key, "", voice), voice);
            } catch (IOException | InterruptedException e) {
                LOGGER.warn("ElevenLabs voice could not be added: {}", e.getMessage());
            }
        }
        settings = new Settings(value.provider(), key, value.region() != null ? value.region().trim() : "", voice);
        Files.createDirectories(settingsFile.getParent());
        mapper.writeValue(settingsFile.toFile(), settings);
        try {
            Files.setPosixFilePermissions(settingsFile, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // not a POSIX file system
        }
    }

    public Path file(String hash) {
        return hash != null && hash.matches("[0-9a-f]{64}") ? cache.resolve(hash + ".mp3") : null;
    }

    private static String hash(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** the MP3 of the sentence (made once, then taken from the cache); returns its name or null */
    private volatile String lastError;

    /** why the last sound could not be made (shown on the admin's test button), null when unknown */
    public String lastError() {
        return lastError;
    }

    public String synthesize(String text) {
        return synthesize(text, null);
    }

    public String synthesize(String text, String voiceName) {
        Settings current = getSettings();
        String voice = voiceName != null && !voiceName.isEmpty() ? voiceName : current.voice();
        // a voice given by the test button works before one is saved for everyone
        if (!new Settings(current.provider(), current.key(), current.region(), voice).enabled()
                || text == null || text.isBlank()) {
            return null;
        }
        String name = hash(current.provider() + "|" + voice + "|" + text);
        Path target = cache.resolve(name + ".mp3");
        if (Files.exists(target)) {
            return name;
        }
        try {
            byte[] audio = switch (current.provider()) {
                case "google" -> google(current, voice, text);
                case "elevenlabs" -> elevenLabs(current, voice, text);
                case "uplift" -> uplift(current, voice, text);
                default -> azure(current, voice, text);
            };
            Files.createDirectories(cache);
            Path part = cache.resolve(name + ".part");
            Files.write(part, audio);
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
            return name;
        } catch (IOException | InterruptedException e) {
            LOGGER.warn("Online voice failed: {}", e.getMessage());
            lastError = e.getMessage();
            return null;
        }
    }

    private static String languageOf(String voice) {
        String[] parts = voice.split("-");
        return parts.length >= 2 ? parts[0] + "-" + parts[1] : "ur-IN";
    }

    private HttpResponse<byte[]> send(HttpRequest request) throws IOException, InterruptedException {
        HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() / 100 != 2) {
            String body = new String(response.body(), StandardCharsets.UTF_8);
            throw new IOException("HTTP " + response.statusCode() + " "
                    + body.substring(0, Math.min(body.length(), 300)));
        }
        return response;
    }

    private byte[] google(Settings current, String voice, String text) throws IOException, InterruptedException {
        ObjectNode body = mapper.createObjectNode();
        body.putObject("input").put("text", text);
        body.putObject("voice").put("languageCode", languageOf(voice)).put("name", voice);
        body.putObject("audioConfig").put("audioEncoding", "MP3");
        HttpRequest request = HttpRequest.newBuilder(URI.create(
                "https://texttospeech.googleapis.com/v1/text:synthesize?key="
                        + URLEncoder.encode(current.key(), StandardCharsets.UTF_8)))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        JsonNode result = mapper.readTree(send(request).body());
        return Base64.getDecoder().decode(result.path("audioContent").asText());
    }

    private static String escape(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private String azureHost(Settings current) {
        String region = current.region() == null || current.region().isBlank() ? "eastus" : current.region();
        return "https://" + region.toLowerCase(Locale.ROOT) + ".tts.speech.microsoft.com";
    }

    private byte[] azure(Settings current, String voice, String text) throws IOException, InterruptedException {
        String ssml = "<speak version='1.0' xml:lang='" + languageOf(voice) + "'><voice name='" + escape(voice)
                + "'>" + escape(text) + "</voice></speak>";
        HttpRequest request = HttpRequest.newBuilder(URI.create(azureHost(current) + "/cognitiveservices/v1"))
                .timeout(Duration.ofSeconds(15))
                .header("Ocp-Apim-Subscription-Key", current.key())
                .header("Content-Type", "application/ssml+xml")
                .header("X-Microsoft-OutputFormat", "audio-24khz-48kbitrate-mono-mp3")
                .header("User-Agent", "XMartTrack")
                .POST(HttpRequest.BodyPublishers.ofString(ssml, StandardCharsets.UTF_8))
                .build();
        return send(request).body();
    }

    private byte[] uplift(Settings current, String voice, String text) throws IOException, InterruptedException {
        ObjectNode body = mapper.createObjectNode();
        body.put("voiceId", voice).put("text", text).put("outputFormat", "MP3_22050_128");
        HttpRequest request = HttpRequest.newBuilder(URI.create(UPLIFT + "/v1/synthesis/text-to-speech"))
                .timeout(Duration.ofSeconds(20))
                .header("Authorization", "Bearer " + current.key())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        return send(request).body();
    }

    /**
     * ElevenLabs: a voice from the public library ("shared:owner:id") is added to the account once (then its own
     * id is used); the eleven_v3 model speaks Urdu.
     */
    private String elevenVoiceId(Settings current, String voice) throws IOException, InterruptedException {
        if (!voice.startsWith("shared:")) {
            return voice;
        }
        String[] parts = voice.split(":", 4);
        ObjectNode body = mapper.createObjectNode();
        body.put("new_name", parts.length > 3 ? parts[3] : "Urdu voice");
        HttpRequest request = HttpRequest.newBuilder(URI.create(
                ELEVEN + "/v1/voices/add/" + parts[1] + "/" + parts[2]))
                .timeout(Duration.ofSeconds(15))
                .header("xi-api-key", current.key())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        try {
            return mapper.readTree(send(request).body()).path("voice_id").asText(parts[2]);
        } catch (IOException e) {
            return parts[2]; // already in the account
        }
    }

    private byte[] elevenLabs(Settings current, String voice, String text) throws IOException, InterruptedException {
        ObjectNode body = mapper.createObjectNode();
        body.put("text", text).put("model_id", "eleven_v3");
        HttpRequest request = HttpRequest.newBuilder(URI.create(ELEVEN + "/v1/text-to-speech/"
                + URLEncoder.encode(elevenVoiceId(current, voice), StandardCharsets.UTF_8)
                + "?output_format=mp3_44100_128"))
                .timeout(Duration.ofSeconds(30))
                .header("xi-api-key", current.key())
                .header("Content-Type", "application/json")
                .header("Accept", "audio/mpeg")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        return send(request).body();
    }

    /** the account's own voices, then the Urdu voices of the ElevenLabs library (most used first) */
    private List<Voice> elevenLabsVoices(Settings current) throws IOException, InterruptedException {
        List<Voice> result = new ArrayList<>();
        HttpRequest own = HttpRequest.newBuilder(URI.create(ELEVEN + "/v1/voices"))
                .timeout(Duration.ofSeconds(15)).header("xi-api-key", current.key()).GET().build();
        for (JsonNode voice : mapper.readTree(send(own).body()).path("voices")) {
            result.add(new Voice(voice.path("voice_id").asText(), "mine",
                    voice.path("labels").path("gender").asText(""),
                    voice.path("name").asText() + " (your account)"));
        }
        HttpRequest shared = HttpRequest.newBuilder(URI.create(
                ELEVEN + "/v1/shared-voices?language=ur&page_size=40&sort=usage_character_count_1y"))
                .timeout(Duration.ofSeconds(15)).header("xi-api-key", current.key()).GET().build();
        for (JsonNode voice : mapper.readTree(send(shared).body()).path("voices")) {
            String name = voice.path("name").asText();
            String accent = voice.path("accent").asText("");
            result.add(new Voice("shared:" + voice.path("public_owner_id").asText() + ":"
                    + voice.path("voice_id").asText() + ":" + name, "ur",
                    voice.path("gender").asText(""), name + (accent.isEmpty() ? "" : " (" + accent + ")")));
        }
        return result;
    }

    /** every Urdu voice the chosen service offers (asked from the service with the saved key) */
    public List<Voice> voices() throws IOException, InterruptedException {
        Settings current = getSettings();
        List<Voice> result = new ArrayList<>();
        if (current.key() == null || current.key().isEmpty()) {
            return result;
        }
        if ("google".equals(current.provider())) {
            HttpRequest request = HttpRequest.newBuilder(URI.create(
                    "https://texttospeech.googleapis.com/v1/voices?key="
                            + URLEncoder.encode(current.key(), StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(15)).GET().build();
            for (JsonNode voice : mapper.readTree(send(request).body()).path("voices")) {
                String language = voice.path("languageCodes").path(0).asText();
                if (language.startsWith("ur")) {
                    result.add(new Voice(voice.path("name").asText(), language,
                            voice.path("ssmlGender").asText().toLowerCase(Locale.ROOT), null));
                }
            }
        } else if ("azure".equals(current.provider())) {
            HttpRequest request = HttpRequest.newBuilder(URI.create(
                    azureHost(current) + "/cognitiveservices/voices/list"))
                    .timeout(Duration.ofSeconds(15))
                    .header("Ocp-Apim-Subscription-Key", current.key()).GET().build();
            for (JsonNode voice : mapper.readTree(send(request).body())) {
                String language = voice.path("Locale").asText();
                if (language.startsWith("ur")) {
                    result.add(new Voice(voice.path("ShortName").asText(), language,
                            voice.path("Gender").asText().toLowerCase(Locale.ROOT), null));
                }
            }
        } else if ("uplift".equals(current.provider())) {
            result.addAll(UPLIFT_VOICES);
            return result;
        } else if ("elevenlabs".equals(current.provider())) {
            return elevenLabsVoices(current);
        }
        result.sort((a, b) -> a.name().compareTo(b.name()));
        return result;
    }

}
