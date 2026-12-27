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
package org.traccar.road;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.helper.UnitsConverter;
import org.traccar.helper.model.PositionUtil;
import org.traccar.model.Device;
import org.traccar.model.Maintenance;
import org.traccar.model.Position;
import org.traccar.notificators.XmartVoice;
import org.traccar.schedule.SingleScheduleTask;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Owner voice features, checked every minute (times in Asia/Karachi):
 * night (a vehicle moving 00:00-05:00, once per night), maintenance and documents (09:00), daily summary (21:00).
 * Sent with RoadVoice and the owner features; what was already said today is kept in media/road/owner-state.json.
 */
public class RoadOwnerAlerts extends SingleScheduleTask {

    private static final Logger LOGGER = LoggerFactory.getLogger(RoadOwnerAlerts.class);

    static final ZoneId ZONE = ZoneId.of("Asia/Karachi");
    static final double MAINTENANCE_DISTANCE = 500_000; // m
    static final long MAINTENANCE_TIME = 7 * 24 * 3600_000L;
    static final List<Integer> DOCUMENT_DAYS = List.of(10, 3, 0);

    /** device attribute, ur, hi, en */
    static final String[][] DOCUMENTS = {
        {"xm.tokenTax", "ٹوکن ٹیکس", "टोकन टैक्स", "token tax"},
        {"xm.fitness", "فٹنس سرٹیفکیٹ", "फ़िटनेस सर्टिफ़िकेट", "fitness certificate"},
        {"xm.insurance", "انشورنس", "इंश्योरेंस", "insurance"},
        {"xm.routePermit", "روٹ پرمٹ", "रूट परमिट", "route permit"},
    };

    private final Storage storage;
    private final CacheManager cacheManager;
    private final RoadVoice roadVoice;
    private final Path stateFile;

    private List<Device> devices = List.of();
    private long devicesTime;
    private String morningDone = "";
    private String eveningDone = "";
    private final Map<Long, String> nightDone = new HashMap<>();

    @Inject
    public RoadOwnerAlerts(Config config, Storage storage, CacheManager cacheManager, RoadVoice roadVoice) {
        this.storage = storage;
        this.cacheManager = cacheManager;
        this.roadVoice = roadVoice;
        this.stateFile = RoadStoreFiles.roadFolder(config).resolve("owner-state.json");
        loadState();
    }

    @Override
    public void schedule(ScheduledExecutorService executor) {
        executor.scheduleAtFixedRate(this, 1, 1, TimeUnit.MINUTES);
    }

    @Override
    public synchronized void run() {
        try {
            long now = System.currentTimeMillis();
            ZonedDateTime local = ZonedDateTime.now(ZONE);
            String today = local.toLocalDate().toString();
            List<Device> list = devices(now);
            boolean changed = false;
            if (local.getHour() < 5) {
                changed = checkNight(list, now, local, today);
            }
            if (local.getHour() >= 9 && local.getHour() < 12 && !today.equals(morningDone)) {
                morningDone = today;
                changed = true;
                for (Device device : list) {
                    if (!device.getDisabled()) {
                        checkMaintenance(device, now);
                        checkDocuments(device, local.toLocalDate());
                    }
                }
            }
            if (local.getHour() >= 21 && local.getHour() < 23 && !today.equals(eveningDone)) {
                eveningDone = today;
                changed = true;
                Date start = Date.from(local.toLocalDate().atStartOfDay(ZONE).toInstant());
                for (Device device : list) {
                    dailySummary(device, start, new Date(now));
                }
            }
            if (changed) {
                saveState();
            }
        } catch (Exception e) {
            LOGGER.warn("Owner road alerts failed", e);
        }
    }

    private List<Device> devices(long now) throws StorageException {
        if (now - devicesTime > 10 * 60_000L) {
            devices = storage.getObjects(Device.class, new Request(new Columns.All()));
            devicesTime = now;
        }
        return devices;
    }

    private static String vehicle(Device device, String language) {
        return XmartVoice.spoken(device.getName(), language);
    }

    private void send(Device device, RoadFeature feature, String ur, String hi, String en) {
        try {
            roadVoice.send(device.getId(), feature, Map.of("ur", ur, "hi", hi, "en", en), null);
        } catch (RuntimeException e) {
            LOGGER.warn("Owner road alert could not be sent: {}", e.getMessage());
        }
    }

    // ---- night ----

    private boolean checkNight(List<Device> list, long now, ZonedDateTime local, String today) {
        boolean changed = false;
        for (Device device : list) {
            if (device.getDisabled() || today.equals(nightDone.get(device.getId()))) {
                continue;
            }
            Position position = cacheManager.getPosition(device.getId());
            if (position == null || position.getFixTime() == null
                    || now - position.getFixTime().getTime() > 3 * 60_000L) {
                continue;
            }
            if (UnitsConverter.kphFromKnots(position.getSpeed()) < 10) {
                continue;
            }
            nightDone.put(device.getId(), today);
            changed = true;
            String time = String.format(Locale.US, "%d:%02d", local.getHour() == 0 ? 12 : local.getHour(),
                    local.getMinute());
            send(device, RoadFeature.NIGHT,
                    "توجہ فرمائیں! گاڑی، " + vehicle(device, "ur") + "، رات " + time + " بجے چل رہی ہے۔",
                    "तवज्जो फ़रमाइए! गाड़ी, " + vehicle(device, "hi") + ", रात " + time + " बजे चल रही है।",
                    "Attention please. Vehicle, " + vehicle(device, "en") + ", is moving at night, at " + time + ".");
        }
        nightDone.values().removeIf(day -> !day.equals(today));
        return changed;
    }

    // ---- maintenance ----

    /** distance (m) or time (ms) left to the next service; Double.NaN when not known */
    static double remaining(double start, double period, double value) {
        if (period <= 0) {
            return value <= start ? start - value : Double.NaN;
        }
        double next = value < start ? start : start + period * (Math.floor((value - start) / period) + 1);
        return next - value;
    }

    private void checkMaintenance(Device device, long now) {
        try {
            List<Maintenance> list = storage.getObjects(Maintenance.class, new Request(new Columns.All(),
                    new Condition.Permission(Device.class, device.getId(), Maintenance.class)));
            if (list.isEmpty()) {
                return;
            }
            Position position = cacheManager.getPosition(device.getId());
            if (position == null && device.getPositionId() > 0) {
                position = storage.getObject(Position.class, new Request(
                        new Columns.All(), new Condition.Equals("id", device.getPositionId())));
            }
            for (Maintenance maintenance : list) {
                String type = maintenance.getType();
                String name = maintenance.getName() != null ? maintenance.getName() : "";
                if (type == null) {
                    continue;
                }
                if (type.endsWith("Time")) {
                    double left = remaining(maintenance.getStart(), maintenance.getPeriod(), now);
                    if (!Double.isNaN(left) && left <= MAINTENANCE_TIME) {
                        int days = (int) Math.max(0, Math.ceil(left / (24 * 3600_000.0)));
                        sayMaintenance(device, name, days, "دن", "दिन", "days");
                    }
                } else if (position != null && position.hasAttribute(type)
                        && (type.equals(Position.KEY_TOTAL_DISTANCE) || type.equals(Position.KEY_ODOMETER))) {
                    double left = remaining(maintenance.getStart(), maintenance.getPeriod(),
                            position.getDouble(type));
                    if (!Double.isNaN(left) && left <= MAINTENANCE_DISTANCE) {
                        int km = (int) Math.max(0, Math.round(left / 1000));
                        sayMaintenance(device, name, km, "کلومیٹر", "किलोमीटर", "kilometres");
                    }
                }
            }
        } catch (StorageException e) {
            LOGGER.warn("Maintenance could not be read: {}", e.getMessage());
        }
    }

    private void sayMaintenance(Device device, String name, int amount, String ur, String hi, String en) {
        if (amount <= 0) {
            send(device, RoadFeature.MAINTENANCE,
                    "یاد دہانی: گاڑی، " + vehicle(device, "ur") + "، کی مینٹیننس، " + name + "، اب ہونی ہے۔",
                    "याद दहानी: गाड़ी, " + vehicle(device, "hi") + ", की मेंटेनेंस, " + name + ", अब होनी है।",
                    "Reminder: vehicle " + vehicle(device, "en") + ", maintenance " + name + " is due now.");
        } else {
            send(device, RoadFeature.MAINTENANCE,
                    "یاد دہانی: گاڑی، " + vehicle(device, "ur") + "، کی مینٹیننس، " + name + "، "
                    + amount + " " + ur + " بعد ہے۔",
                    "याद दहानी: गाड़ी, " + vehicle(device, "hi") + ", की मेंटेनेंस, " + name + ", "
                    + amount + " " + hi + " बाद है।",
                    "Reminder: vehicle " + vehicle(device, "en") + ", maintenance " + name + " is due in "
                    + amount + " " + en + ".");
        }
    }

    // ---- documents ----

    /** days until the date when it is one of 10 / 3 / 0, else -1 */
    static int documentDays(LocalDate today, String date) {
        if (date == null || date.isBlank()) {
            return -1;
        }
        try {
            long days = ChronoUnit.DAYS.between(today, LocalDate.parse(date.trim()));
            return DOCUMENT_DAYS.contains((int) days) ? (int) days : -1;
        } catch (DateTimeParseException e) {
            return -1;
        }
    }

    private void checkDocuments(Device device, LocalDate today) {
        for (String[] document : DOCUMENTS) {
            int days = documentDays(today, device.getString(document[0]));
            if (days < 0) {
                continue;
            }
            if (days == 0) {
                send(device, RoadFeature.DOCUMENTS,
                        "یاد دہانی: گاڑی، " + vehicle(device, "ur") + "، کے " + document[1]
                        + " کی مدت آج ختم ہو رہی ہے۔",
                        "याद दहानी: गाड़ी, " + vehicle(device, "hi") + ", के " + document[2]
                        + " की मुद्दत आज ख़त्म हो रही है।",
                        "Reminder: the " + document[3] + " of vehicle " + vehicle(device, "en") + " ends today.");
            } else {
                send(device, RoadFeature.DOCUMENTS,
                        "یاد دہانی: گاڑی، " + vehicle(device, "ur") + "، کے " + document[1] + " کی مدت "
                        + days + " دن میں ختم ہو رہی ہے۔",
                        "याद दहानी: गाड़ी, " + vehicle(device, "hi") + ", के " + document[2] + " की मुद्दत "
                        + days + " दिन में ख़त्म हो रही है।",
                        "Reminder: the " + document[3] + " of vehicle " + vehicle(device, "en") + " ends in "
                        + days + " days.");
            }
        }
    }

    // ---- daily summary ----

    private void dailySummary(Device device, Date from, Date to) {
        if (device.getDisabled() || device.getLastUpdate() == null || device.getLastUpdate().before(from)) {
            return;
        }
        try {
            List<Position> positions = storage.getObjects(Position.class, new Request(
                    new Columns.Include("fixTime", "speed", "attributes"),
                    new Condition.And(
                            new Condition.Equals("deviceId", device.getId()),
                            new Condition.Between("fixTime", from, to)),
                    new Order("fixTime")));
            if (positions.size() < 2) {
                return;
            }
            double distance = PositionUtil.calculateDistance(positions.get(0), positions.get(positions.size() - 1),
                    false);
            int km = (int) Math.round(distance / 1000);
            if (km < 1) {
                return;
            }
            double top = 0;
            for (Position position : positions) {
                top = Math.max(top, position.getSpeed());
            }
            int speed = (int) Math.round(UnitsConverter.kphFromKnots(top));
            send(device, RoadFeature.DAILY_SUMMARY,
                    "آج گاڑی، " + vehicle(device, "ur") + "، " + km + " کلومیٹر چلی، سب سے زیادہ رفتار "
                    + speed + " کلومیٹر فی گھنٹہ رہی۔",
                    "आज गाड़ी, " + vehicle(device, "hi") + ", " + km + " किलोमीटर चली, सब से ज़्यादा रफ़्तार "
                    + speed + " किलोमीटर फ़ी घंटा रही।",
                    "Today vehicle " + vehicle(device, "en") + " drove " + km + " kilometres, top speed "
                    + speed + " kilometres per hour.");
        } catch (StorageException e) {
            LOGGER.warn("Daily summary could not be read: {}", e.getMessage());
        }
    }

    // ---- state ----

    private void loadState() {
        if (!Files.exists(stateFile)) {
            return;
        }
        try {
            JsonNode node = RoadStoreFiles.MAPPER.readTree(stateFile.toFile());
            morningDone = node.path("morning").asText("");
            eveningDone = node.path("evening").asText("");
            var fields = node.path("night").fields();
            while (fields.hasNext()) {
                var field = fields.next();
                nightDone.put(Long.parseLong(field.getKey()), field.getValue().asText());
            }
        } catch (IOException | RuntimeException e) {
            LOGGER.warn("Owner alert state could not be read: {}", e.getMessage());
        }
    }

    private void saveState() {
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("morning", morningDone);
        state.put("evening", eveningDone);
        state.put("night", nightDone);
        try {
            RoadStoreFiles.writeJson(stateFile, state, false);
        } catch (IOException e) {
            LOGGER.warn("Owner alert state could not be saved: {}", e.getMessage());
        }
    }

}
