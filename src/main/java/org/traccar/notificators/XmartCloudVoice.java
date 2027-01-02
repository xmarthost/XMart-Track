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
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Natural online Urdu voices for voice alerts (Google Cloud Text-to-Speech or Microsoft Azure Speech). The
 * server turns the sentence into an MP3 once (kept in media/voice-cache), and the phone plays it; phones fall
 * back to their own voice when this is off or fails. The API key stays on the server (media/voice-cloud.json,
 * only readable by the server), never sent to browsers or phones.
 */
@Singleton
public class XmartCloudVoice {

    private static final Logger LOGGER = LoggerFactory.getLogger(XmartCloudVoice.class);

    /**
     * key = the first API key, moreKeys = backup keys of the same service (tried in turn when a key has no credit
     * left), voiceSource = the voice as chosen ("shared:..." library voice of ElevenLabs is added to every account).
     */
    public record Settings(
            String provider, String key, String region, String voice, List<String> moreKeys, String voiceSource) {

        public Settings(String provider, String key, String region, String voice) {
            this(provider, key, region, voice, List.of(), voice);
        }

        /** every saved key, first one first, no empty or repeated keys */
        public List<String> keys() {
            List<String> result = new ArrayList<>();
            if (key != null && !key.isBlank()) {
                result.add(key);
            }
            for (String more : moreKeys != null ? moreKeys : List.<String>of()) {
                if (more != null && !more.isBlank() && !result.contains(more)) {
                    result.add(more);
                }
            }
            return result;
        }

        Settings withKey(String value) {
            return new Settings(provider, value, region, voice, List.of(), voiceSource);
        }

        public boolean enabled() {
            return ("google".equals(provider) || "azure".equals(provider) || "elevenlabs".equals(provider)
                    || "uplift".equals(provider))
                    && key != null && !key.isEmpty() && voice != null && !voice.isEmpty();
        }
    }

    /** a change from the admin screen: key = a key to ADD, removeKeys = ids (keyId) of keys to remove */
    public record Update(String provider, String key, String region, String voice, List<String> removeKeys) {
    }

    /** a saved key as the admin screen shows it: never the key itself */
    public record KeyInfo(String id, String hint, boolean paused, String error) {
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

    /** short id of a key (part of its SHA-256), used to remove it and to remember that it ran out of credit */
    public static String keyId(String key) {
        return hash("key|" + key).substring(0, 12);
    }

    private static String hint(String key) {
        return key.length() <= 8 ? "…" : "…" + key.substring(key.length() - 4);
    }

    /** the admin screen's list of keys */
    public List<KeyInfo> keyInfo() {
        Settings current = getSettings();
        List<KeyInfo> result = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (String key : current.keys()) {
            String id = keyId(key);
            Long until = pausedUntil.get(id);
            result.add(new KeyInfo(id, hint(key), until != null && until > now, keyErrors.get(id)));
        }
        return result;
    }

    /**
     * Saves the service, region and voice. A key given here is ADDED to the saved keys (several free / paid
     * accounts: when one has no credit left the next one is used); keys listed in removeKeys are removed. Another
     * service starts with no keys (keys of one service do not work for another).
     */
    public synchronized void setSettings(Update value) throws IOException {
        String provider = value.provider() != null ? value.provider() : "off";
        List<String> keys = provider.equals(settings.provider()) ? new ArrayList<>(settings.keys()) : new ArrayList<>();
        if (value.removeKeys() != null) {
            keys.removeIf(k -> value.removeKeys().contains(keyId(k)));
        }
        String added = value.key() != null ? value.key().trim() : "";
        if (!added.isEmpty() && !keys.contains(added)) {
            keys.add(added);
            pausedUntil.remove(keyId(added));
            keyErrors.remove(keyId(added));
        }
        String voice = value.voice() != null ? value.voice().trim() : "";
        String source = voice.equals(settings.voice()) && settings.voiceSource() != null
                ? settings.voiceSource() : voice;
        if ("elevenlabs".equals(provider) && voice.startsWith("shared:") && !keys.isEmpty()) {
            try {
                // a library voice is added to the account once, then its own id is kept
                voice = elevenVoiceId(new Settings(provider, keys.get(0), "", voice), voice);
            } catch (IOException | InterruptedException e) {
                LOGGER.warn("ElevenLabs voice could not be added: {}", e.getMessage());
            }
        }
        accountVoices.clear();
        settings = new Settings(provider, keys.isEmpty() ? "" : keys.get(0),
                value.region() != null ? value.region().trim() : "", voice,
                keys.size() > 1 ? List.copyOf(keys.subList(1, keys.size())) : List.of(), source);
        Files.createDirectories(settingsFile.getParent());
        mapper.writeValue(settingsFile.toFile(), settings);
        try {
            Files.setPosixFilePermissions(settingsFile, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // not a POSIX file system
        }
    }

    /**
     * The iPhone copy of a saved sound: WAV (16 kHz mono PCM), the format an iOS notification sound may have
     * (no MP3). Made once with ffmpeg next to the MP3 and kept like it; null without ffmpeg or the MP3.
     */
    public Path wav(String hash) {
        Path mp3 = file(hash);
        if (mp3 == null || !Files.exists(mp3)) {
            return null;
        }
        Path target = cache.resolve(hash + ".wav");
        if (Files.exists(target)) {
            return target;
        }
        Path part = cache.resolve(hash + ".wav.part");
        try {
            Process process = new ProcessBuilder("ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                    "-i", mp3.toString(), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-t", "29",
                    "-f", "wav", part.toString()).redirectErrorStream(true).start();
            process.getInputStream().readAllBytes();
            if (process.waitFor() == 0 && Files.size(part) > 44) {
                Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
                return target;
            }
        } catch (IOException e) {
            LOGGER.warn("iPhone voice sound not made (ffmpeg): {}", e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        try {
            Files.deleteIfExists(part);
        } catch (IOException ignored) {
            // nothing left to clean
        }
        return null;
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

    /** a key without credit (or refused) is skipped for this long, then tried again (credit may be renewed) */
    static final long PAUSE_MS = 6 * 3600_000L;

    private final Map<String, Long> pausedUntil = new ConcurrentHashMap<>();
    private final Map<String, String> keyErrors = new ConcurrentHashMap<>();
    // the chosen ElevenLabs library voice in each backup key's account (added there on first use)
    private final Map<String, String> accountVoices = new ConcurrentHashMap<>();

    /** makes the sound with one key (replaced in tests) */
    interface Engine {
        byte[] make(Settings withKey, String voice, String text) throws IOException, InterruptedException;
    }

    private Engine engine = this::callService;

    void setEngine(Engine engine) {
        this.engine = engine;
    }

    private byte[] callService(Settings current, String voice, String text) throws IOException, InterruptedException {
        return switch (current.provider()) {
            case "google" -> google(current, voice, text);
            case "elevenlabs" -> elevenLabs(current, voice, text);
            case "uplift" -> uplift(current, voice, text);
            default -> azure(current, voice, text);
        };
    }

    /** no credit left / key refused: worth trying the next key and leaving this one alone for a while */
    static boolean outOfCredit(String message) {
        String m = message == null ? "" : message.toLowerCase(Locale.ROOT);
        return m.startsWith("http 401") || m.startsWith("http 402") || m.startsWith("http 403")
                || m.startsWith("http 429") || m.contains("quota") || m.contains("credit")
                || m.contains("limit") || m.contains("insufficient");
    }

    /** the voice to use with a backup key: an ElevenLabs library voice must first be added to that account */
    private String voiceFor(Settings current, String key, String voice, boolean chosenHere) {
        if (key.equals(current.key()) || chosenHere || !"elevenlabs".equals(current.provider())) {
            return voice;
        }
        String source = current.voiceSource();
        if (source == null || !source.startsWith("shared:")) {
            return voice; // the account's own voice: works only with its key, the error says so
        }
        return accountVoices.computeIfAbsent(keyId(key), id -> {
            try {
                return elevenVoiceId(current.withKey(key), source);
            } catch (IOException | InterruptedException e) {
                return source.split(":", 4).length > 2 ? source.split(":", 4)[2] : voice;
            }
        });
    }

    private static final String[] URDU_NUMBERS = (
            "صفر ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس"
            + " بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس"
            + " اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس"
            + " اکاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ"
            + " سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچھتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی"
            + " چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکیانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے"
            + " اٹھانوے ننانوے").split(" ");

    /** 95 -> "پچانوے", 120 -> "ایک سو بیس", 1500 -> "ایک ہزار پانچ سو" */
    static String urduNumber(long n) {
        if (n < 0 || n >= 100_000) {
            return String.valueOf(n);
        }
        if (n < 100) {
            return URDU_NUMBERS[(int) n];
        }
        List<String> words = new ArrayList<>();
        if (n >= 1000) {
            words.add(urduNumber(n / 1000) + " ہزار");
            n %= 1000;
        }
        if (n >= 100) {
            words.add(URDU_NUMBERS[(int) (n / 100)] + " سو");
            n %= 100;
        }
        if (n > 0) {
            words.add(URDU_NUMBERS[(int) n]);
        }
        return String.join(" ", words);
    }

    /**
     * What the AI voice is given: numbers in an Urdu sentence as Urdu words (AI voices often read "95" in English
     * or digit by digit).
     */
    static String forVoice(String text) {
        if (text == null || !text.matches("(?s).*[\\u0600-\\u06FF].*")) {
            return text;
        }
        Matcher m = Pattern.compile("\\d{1,5}").matcher(text);
        StringBuilder result = new StringBuilder();
        while (m.find()) {
            m.appendReplacement(result, urduNumber(Long.parseLong(m.group())));
        }
        m.appendTail(result);
        return result.toString();
    }

    /** the saved sound of a sentence (null when the voice is off) */
    private String nameOf(Settings current, String voice, String text) {
        return hash(current.provider() + "|" + voice + "|" + forVoice(text));
    }

    /** saved sounds: how many files and how many bytes */
    public Map<String, Long> savedInfo() {
        long files = 0;
        long bytes = 0;
        if (Files.isDirectory(cache)) {
            try (var list = Files.list(cache)) {
                for (Path file : list.filter(f -> f.toString().endsWith(".mp3")).toList()) {
                    files++;
                    bytes += Files.size(file);
                }
            } catch (IOException e) {
                LOGGER.warn("Saved voices could not be counted: {}", e.getMessage());
            }
        }
        return Map.of("files", files, "bytes", bytes);
    }

    /** deletes every saved sound (each is made again by the AI the next time it is needed); returns how many */
    public int clearSaved() {
        int count = 0;
        if (Files.isDirectory(cache)) {
            try (var list = Files.list(cache)) {
                for (Path file : list.filter(f -> f.toString().endsWith(".mp3") || f.toString().endsWith(".wav")
                        || f.toString().endsWith(".part"))
                        .toList()) {
                    // counted: the sounds themselves (an iPhone copy goes with its MP3)
                    if (Files.deleteIfExists(file) && file.toString().endsWith(".mp3")) {
                        count++;
                    }
                }
            } catch (IOException e) {
                LOGGER.warn("Saved voices could not be deleted: {}", e.getMessage());
            }
        }
        return count;
    }

    /** deletes the saved sound of one sentence, so the next time it is made again */
    public boolean forget(String text, String voiceName) {
        Settings current = getSettings();
        String voice = voiceName != null && !voiceName.isEmpty() ? voiceName : current.voice();
        if (text == null || voice == null) {
            return false;
        }
        try {
            String name = nameOf(current, voice, text);
            Files.deleteIfExists(cache.resolve(name + ".wav"));
            return Files.deleteIfExists(cache.resolve(name + ".mp3"));
        } catch (IOException e) {
            return false;
        }
    }

    /** one sentence made at a time per sound file: two alerts with the same sentence wait for one AI call */
    private final Map<String, Object> making = new ConcurrentHashMap<>();
    /** ElevenLabs (and the others) refuse more than a few requests at once (HTTP 429): two at a time */
    private final Semaphore slots = new Semaphore(2);

    /** "too many requests at once" is not "no credit": wait a moment and try the same key again */
    static boolean busy(String message) {
        String m = message == null ? "" : message.toLowerCase(Locale.ROOT);
        return m.startsWith("http 429") && (m.contains("concurrent") || m.contains("too_many") || m.contains("rate"));
    }

    public String synthesize(String text, String voiceName) {
        Settings current = getSettings();
        boolean chosen = voiceName != null && !voiceName.isEmpty();
        String voice = chosen ? voiceName : current.voice();
        if (text == null || text.isBlank() || voice == null) {
            return synthesizeNow(text, voiceName);
        }
        String name = nameOf(current, voice, text);
        Object lock = making.computeIfAbsent(name, k -> new Object());
        try {
            synchronized (lock) {
                return synthesizeNow(text, voiceName);
            }
        } finally {
            making.remove(name, lock);
        }
    }

    private String synthesizeNow(String text, String voiceName) {
        Settings current = getSettings();
        boolean chosenHere = voiceName != null && !voiceName.isEmpty();
        String voice = chosenHere ? voiceName : current.voice();
        // a voice given by the test button works before one is saved for everyone
        if (!new Settings(current.provider(), current.key(), current.region(), voice).enabled()
                || text == null || text.isBlank()) {
            return null;
        }
        String name = nameOf(current, voice, text);
        String spokenText = forVoice(text);
        Path target = cache.resolve(name + ".mp3");
        if (Files.exists(target)) {
            return name;
        }
        long now = System.currentTimeMillis();
        List<String> keys = current.keys();
        List<String> ready = keys.stream().filter(k -> pausedUntil.getOrDefault(keyId(k), 0L) <= now).toList();
        List<String> order = new ArrayList<>(ready);
        // every key paused: try them all anyway (credit may be back), the paused ones last
        keys.stream().filter(k -> !ready.contains(k)).forEach(order::add);
        List<String> errors = new ArrayList<>();
        for (String key : order) {
            String id = keyId(key);
            try {
                byte[] audio = make(current.withKey(key), voiceFor(current, key, voice, chosenHere), spokenText);
                Files.createDirectories(cache);
                Path part = cache.resolve(name + ".part");
                Files.write(part, audio);
                Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
                pausedUntil.remove(id);
                keyErrors.remove(id);
                if (!errors.isEmpty()) {
                    LOGGER.info("Online voice made with key {} after {} failed", hint(key), errors.size());
                }
                lastError = null;
                return name;
            } catch (IOException | InterruptedException e) {
                String message = String.valueOf(e.getMessage());
                LOGGER.warn("Online voice failed with key {}: {}", hint(key), message);
                keyErrors.put(id, message.substring(0, Math.min(message.length(), 200)));
                if (busy(message)) {
                    keyErrors.remove(id); // only busy: the next key (or the same one a moment later) works
                } else if (outOfCredit(message)) {
                    pausedUntil.put(id, now + PAUSE_MS);
                }
                errors.add("key " + hint(key) + ": " + message);
                if (e instanceof InterruptedException) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
        lastError = errors.isEmpty() ? null : String.join(" | ", errors);
        return null;
    }

    /** the AI call, at most two at a time; "busy" (HTTP 429 too many at once): up to 2 more tries */
    private byte[] make(Settings settings, String voice, String text) throws IOException, InterruptedException {
        for (int attempt = 0;; attempt++) {
            if (!slots.tryAcquire(20, TimeUnit.SECONDS)) {
                throw new IOException("voice service busy");
            }
            try {
                return engine.make(settings, voice, text);
            } catch (IOException e) {
                if (attempt >= 2 || !busy(e.getMessage())) {
                    throw e;
                }
            } finally {
                slots.release();
            }
            Thread.sleep(1500L * (attempt + 1));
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
        Settings saved = getSettings();
        IOException failed = null;
        for (String key : saved.keys()) {
            try {
                return voices(saved.withKey(key));
            } catch (IOException e) {
                failed = e;
            }
        }
        if (failed != null) {
            throw failed;
        }
        return new ArrayList<>();
    }

    private List<Voice> voices(Settings current) throws IOException, InterruptedException {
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
