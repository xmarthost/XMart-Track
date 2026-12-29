/*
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
package org.traccar.whatsapp;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * WhatsApp setups, one per account that sends from its own WhatsApp: the main account (owner 0, the
 * administrator's) and each dealer the administrator connects. Kept on the server only, in media/whatsapp
 * (files readable by the server alone); tokens and secrets are encrypted there (AES-GCM, key in
 * media/whatsapp/secret.key) and never go back to the browser. Also the send log and the Chatwoot contact /
 * conversation ids of each number.
 */
@Singleton
public class WaStore {

    private static final Logger LOGGER = LoggerFactory.getLogger(WaStore.class);

    /** setting names that hold secrets */
    public static final Set<String> SECRETS = Set.of("senderSecret", "chatwootToken", "webhookSecret", "metaToken");
    /** every setting the admin page may change */
    public static final Set<String> FIELDS = Set.of(
            "provider", "senderUrl", "senderAccount", "senderSecret",
            "chatwootUrl", "chatwootAccount", "chatwootInbox", "chatwootToken", "webhookSecret",
            "wabaId", "phoneId", "appId", "metaToken", "graphVersion", "countryCode",
            "language", "brand", "minGap", "dealersUseSender");

    private static final int LOG_SIZE = 500;

    /**
     * settings: the fields above (provider "sender" = XMart Sender, "official" = Meta through Chatwoot,
     * "off" = no WhatsApp for this account's customers); events: alert type -> on/off; templates: name|language
     * -> what Meta said.
     */
    public record Account(long ownerId, Map<String, String> settings, Map<String, Boolean> events,
                          Map<String, TemplateState> templates) {

        public String get(String key) {
            String value = settings.get(key);
            return value != null ? value.trim() : "";
        }

        public String get(String key, String fallback) {
            String value = get(key);
            return value.isEmpty() ? fallback : value;
        }

        public String provider() {
            return get("provider", ownerId == 0 ? "sender" : "off");
        }

        public String language() {
            return "en".equals(get("language")) ? "en" : "ur";
        }

        public String brand() {
            return get("brand", "XMart Track").replaceAll("[{}<>\"']", "");
        }

        public boolean eventOn(String key) {
            Boolean on = events.get(key);
            if (on != null) {
                return on;
            }
            WaTemplates.Template template = WaTemplates.forEvent(key);
            return template != null && template.onByDefault();
        }
    }

    public record TemplateState(String status, String category, String reason, String id, long checked) {
    }

    public record LogEntry(String ref, long time, String to, String event, String template, String provider,
                           String status, String error, Long messageId, Long conversationId) {

        public LogEntry with(String newStatus, String newError) {
            return new LogEntry(ref, time, to, event, template, provider, newStatus,
                    newError != null ? newError : error, messageId, conversationId);
        }

        public LogEntry sent(Long newMessageId, Long newConversationId) {
            return new LogEntry(ref, time, to, event, template, provider, "queued", error,
                    newMessageId, newConversationId);
        }
    }

    private final ObjectMapper mapper = new ObjectMapper();
    private final Path folder;
    private final Map<Long, Account> accounts = new ConcurrentHashMap<>();
    private final Map<Long, Deque<LogEntry>> logs = new ConcurrentHashMap<>();
    private final Map<Long, Map<String, long[]>> contacts = new ConcurrentHashMap<>();
    private byte[] key;

    @Inject
    public WaStore(Config config) {
        String media = config.getString(Keys.MEDIA_PATH);
        Path base = media != null ? Paths.get(media).toAbsolutePath().normalize() : Paths.get("media");
        folder = base.resolve("whatsapp");
        load();
    }

    /** for tests */
    public WaStore(Path folder) {
        this.folder = folder;
        load();
    }

    private void load() {
        if (!Files.isDirectory(folder)) {
            return;
        }
        try (var list = Files.list(folder)) {
            for (Path file : list.toList()) {
                String name = file.getFileName().toString();
                if (name.matches("account-\\d+\\.json")) {
                    Account stored = mapper.readValue(file.toFile(), Account.class);
                    Map<String, String> settings = new LinkedHashMap<>();
                    stored.settings().forEach((k, v) -> settings.put(k, SECRETS.contains(k) ? decrypt(v) : v));
                    accounts.put(stored.ownerId(), new Account(stored.ownerId(), settings,
                            stored.events() != null ? stored.events() : Map.of(),
                            stored.templates() != null ? stored.templates() : Map.of()));
                } else if (name.matches("log-\\d+\\.json")) {
                    long owner = Long.parseLong(name.replaceAll("\\D", ""));
                    List<LogEntry> entries = mapper.readValue(file.toFile(), new TypeReference<>() { });
                    logs.put(owner, new ArrayDeque<>(entries));
                } else if (name.matches("contacts-\\d+\\.json")) {
                    long owner = Long.parseLong(name.replaceAll("\\D", ""));
                    contacts.put(owner, new ConcurrentHashMap<>(
                            mapper.readValue(file.toFile(), new TypeReference<Map<String, long[]>>() { })));
                }
            }
        } catch (IOException | RuntimeException e) {
            LOGGER.warn("WhatsApp setups could not be read", e);
        }
    }

    public Account get(long ownerId) {
        return accounts.get(ownerId);
    }

    public List<Account> all() {
        return new ArrayList<>(accounts.values());
    }

    /** the main account's setup; before it is saved: XMart Sender, as before */
    public Account main() {
        Account main = accounts.get(0L);
        return main != null ? main : new Account(0, Map.of(), Map.of(), Map.of());
    }

    public synchronized void save(Account account) throws IOException {
        accounts.put(account.ownerId(), account);
        Map<String, String> stored = new LinkedHashMap<>();
        account.settings().forEach((k, v) -> stored.put(k, SECRETS.contains(k) && !v.isEmpty() ? encrypt(v) : v));
        write("account-" + account.ownerId() + ".json",
                new Account(account.ownerId(), stored, account.events(), account.templates()));
    }

    public synchronized void delete(long ownerId) throws IOException {
        accounts.remove(ownerId);
        logs.remove(ownerId);
        contacts.remove(ownerId);
        for (String name : List.of("account-", "log-", "contacts-")) {
            Files.deleteIfExists(folder.resolve(name + ownerId + ".json"));
        }
    }

    public synchronized void saveTemplates(long ownerId, Map<String, TemplateState> templates) throws IOException {
        Account account = accounts.get(ownerId);
        if (account != null) {
            save(new Account(ownerId, account.settings(), account.events(), templates));
        }
    }

    // ---- send log

    public synchronized void log(long ownerId, LogEntry entry) {
        Deque<LogEntry> entries = logs.computeIfAbsent(ownerId, k -> new ArrayDeque<>());
        entries.removeIf(e -> e.ref().equals(entry.ref()));
        entries.addFirst(entry);
        while (entries.size() > LOG_SIZE) {
            entries.removeLast();
        }
        writeQuietly("log-" + ownerId + ".json", new ArrayList<>(entries));
    }

    public synchronized List<LogEntry> log(long ownerId) {
        Deque<LogEntry> entries = logs.get(ownerId);
        return entries != null ? new ArrayList<>(entries) : List.of();
    }

    public synchronized LogEntry byMessage(long ownerId, long messageId) {
        return log(ownerId).stream().filter(e -> e.messageId() != null && e.messageId() == messageId)
                .findFirst().orElse(null);
    }

    // ---- Chatwoot contact and conversation of each number

    public long[] contact(long ownerId, String number) {
        Map<String, long[]> known = contacts.get(ownerId);
        return known != null ? known.get(number) : null;
    }

    public synchronized void contact(long ownerId, String number, long[] ids) {
        Map<String, long[]> known = contacts.computeIfAbsent(ownerId, k -> new ConcurrentHashMap<>());
        if (ids == null) {
            known.remove(number);
        } else {
            known.put(number, ids);
        }
        writeQuietly("contacts-" + ownerId + ".json", known);
    }

    // ---- files

    private void write(String name, Object value) throws IOException {
        Files.createDirectories(folder);
        Path file = folder.resolve(name);
        Path part = folder.resolve(name + ".part");
        mapper.writeValue(part.toFile(), value);
        restrict(part);
        Files.move(part, file, StandardCopyOption.REPLACE_EXISTING);
    }

    private void writeQuietly(String name, Object value) {
        try {
            write(name, value);
        } catch (IOException e) {
            LOGGER.warn("WhatsApp file {} not saved: {}", name, e.getMessage());
        }
    }

    private static void restrict(Path file) {
        try {
            Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // not a POSIX file system
        }
    }

    // ---- secrets

    private synchronized byte[] key() throws IOException {
        if (key == null) {
            Path file = folder.resolve("secret.key");
            if (Files.exists(file)) {
                key = Files.readAllBytes(file);
            } else {
                Files.createDirectories(folder);
                key = new byte[32];
                new SecureRandom().nextBytes(key);
                Files.write(file, key);
                restrict(file);
            }
        }
        return key;
    }

    String encrypt(String value) {
        try {
            byte[] iv = new byte[12];
            new SecureRandom().nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key(), "AES"), new GCMParameterSpec(128, iv));
            byte[] data = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] all = new byte[iv.length + data.length];
            System.arraycopy(iv, 0, all, 0, iv.length);
            System.arraycopy(data, 0, all, iv.length, data.length);
            return "enc:" + Base64.getEncoder().encodeToString(all);
        } catch (IOException | GeneralSecurityException e) {
            throw new IllegalStateException("WhatsApp secret could not be encrypted", e);
        }
    }

    String decrypt(String value) {
        if (value == null || !value.startsWith("enc:")) {
            return value != null ? value : "";
        }
        try {
            byte[] all = Base64.getDecoder().decode(value.substring(4));
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key(), "AES"),
                    new GCMParameterSpec(128, all, 0, 12));
            return new String(cipher.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (IOException | GeneralSecurityException | IllegalArgumentException e) {
            LOGGER.warn("A saved WhatsApp secret could not be read; enter it again");
            return "";
        }
    }

}
