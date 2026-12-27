package org.traccar.road;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class RoadStoreTest {

    private static final String HEADER = "no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link\n";

    private static RoadStore store(Path temp, AtomicLong clock) throws Exception {
        Path data = temp.resolve("data");
        Files.createDirectories(data);
        if (!Files.exists(data.resolve("cameras-lahore.csv"))) {
            Files.writeString(data.resolve("cameras-lahore.csv"), HEADER
                    + "1,safe_city,31.50,74.30,1,,mapillary,,\n2,safe_city,31.51,74.31,1,,mapillary,,\n");
            Files.writeString(data.resolve("cameras-islamabad.csv"), HEADER + "1,safe_city,33.70,73.05,1,,osm,,\n");
            Files.writeString(data.resolve("points.json"),
                    "[{\"id\":\"osm-n1\",\"type\":\"breaker\",\"latitude\":31.4,\"longitude\":74.2}]");
            Files.writeString(data.resolve("speed-limits.json"),
                    "[{\"id\":\"canal\",\"road\":\"Lahore Canal Road\",\"car\":60,\"heavy\":40}]");
        }
        return new RoadStore(temp.resolve("media/road"), RoadStoreBundled.folder(data), clock::get);
    }

    private static long count(List<RoadPoint> points, String type) {
        return points.stream().filter(p -> type.equals(p.getType())).count();
    }

    @Test
    public void testVersions(@TempDir Path temp) throws Exception {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadStore store = store(temp, clock);
        assertEquals(3, count(store.points(), RoadPoint.CAMERA));
        assertEquals(1, count(store.points(), RoadPoint.BREAKER));
        assertEquals(60, store.limits().get(0).getCar());

        long revision = store.revision();
        RoadStore.ImportResult result = store.importCameras(
                HEADER + "10,safe_city,31.52,74.32,1,,admin,,\n11,no,31.53,74.33,1,,admin,,\n", "lahore", 1);
        assertEquals(2, result.version());
        assertEquals(1, result.count());
        assertTrue(store.revision() > revision);
        assertEquals(2, count(store.points(), RoadPoint.CAMERA)); // 1 Lahore + 1 Islamabad
        assertNotNull(store.point("lhr-10"));
        assertNull(store.point("lhr-1"));
        assertTrue(Files.exists(temp.resolve("media/road/cameras-v2.json")));
        assertEquals(2, store.versions().size());
        assertTrue(store.versions().get(1).active());

        // survives a restart
        assertEquals(2, store(temp, clock).settings().getDataVersion());
        assertEquals(2, count(store(temp, clock).points(), RoadPoint.CAMERA));

        assertTrue(store.activate(1));
        assertEquals(3, count(store.points(), RoadPoint.CAMERA));
        assertTrue(store.versions().get(0).active());
        assertFalse(store.activate(7));
        assertTrue(store.activate(2));
        assertEquals(2, store.settings().getDataVersion());
    }

    @Test
    public void testAdminPoints(@TempDir Path temp) throws Exception {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadStore store = store(temp, clock);
        RoadPoint point = new RoadPoint();
        point.setType(RoadPoint.CAMERA);
        point.setLatitude(31.6);
        point.setLongitude(74.4);
        RoadPoint saved = store.addPoint(point, 5);
        assertEquals("adm-" + clock.get(), saved.getId());
        assertEquals("admin", saved.getSource());
        assertEquals(4, count(store.points(), RoadPoint.CAMERA));

        // edit of a bundled camera is kept as an override
        RoadPoint edit = new RoadPoint();
        edit.setType(RoadPoint.CAMERA);
        edit.setLatitude(31.505);
        edit.setLongitude(74.305);
        edit.setImportant(true);
        assertNotNull(store.updatePoint("lhr-1", edit));
        assertTrue(store.point("lhr-1").getImportant());
        assertEquals("Lahore", store.point("lhr-1").getCity());

        assertTrue(store.removePoint("lhr-2"));
        assertEquals(3, count(store.points(), RoadPoint.CAMERA));
        assertEquals(4, count(store.allPoints(true), RoadPoint.CAMERA));
        assertFalse(store.removePoint("lhr-99"));
        assertNull(store.photoFile("../x"));
        assertTrue(store.savePhoto("lhr-1", new byte[] {(byte) 0xFF, (byte) 0xD8, 0}));
        assertTrue(Files.exists(store.photoFile("lhr-1")));

        RoadStore again = store(temp, clock);
        assertTrue(again.point("lhr-1").getImportant());
        assertFalse(again.point("lhr-2").getActive());
    }

    @Test
    public void testReports(@TempDir Path temp) throws Exception {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadStore store = store(temp, clock);
        int before = store.points().size();
        RoadPoint police = store.report(RoadPoint.POLICE, 32.0, 73.5, 10, "speed gun", 3);
        assertTrue(police.getActive());
        assertEquals(clock.get() + RoadStore.POLICE_LIVE, police.getExpires());
        assertEquals(before + 1, store.points().size());
        long revision = store.revision();

        clock.addAndGet(RoadStore.POLICE_LIVE - 1000);
        assertEquals(before + 1, store.points().size());
        clock.addAndGet(2000);
        assertEquals(before, store.points().size());
        assertTrue(store.revision() > revision);

        RoadPoint camera = store.report(RoadPoint.CAMERA, 31.7, 74.1, -1, null, 3);
        store.report(RoadPoint.CAMERA, 31.7002, 74.1, -1, null, 4);
        assertFalse(camera.getActive());
        assertEquals(before, store.points().size());
        assertEquals(2, store.pendingReports().size());
        assertEquals(2, store.reportCount(camera));
        RoadPoint approved = store.approveReport(camera.getId(), 1);
        assertNotNull(approved);
        assertTrue(approved.getId().startsWith("adm-"));
        assertEquals(0, store.pendingReports().size());
        assertEquals(before + 1, store.points().size());
    }

    @Test
    public void testBroadcastLimitsSettings(@TempDir Path temp) throws Exception {
        AtomicLong clock = new AtomicLong(1_767_000_000_000L);
        RoadStore store = store(temp, clock);
        RoadPoint fog = new RoadPoint();
        fog.setType(RoadPoint.FOG);
        fog.setLatitude(32.5);
        fog.setLongitude(73.4);
        fog.setMessage("Motorway par dhund hai");
        fog.setExpires(clock.get() + 60_000);
        RoadPoint saved = store.addBroadcast(fog, 1);
        assertEquals(1, store.broadcasts().size());
        assertEquals(1000, saved.getRadius());
        clock.addAndGet(61_000);
        assertEquals(0, store.broadcasts().size());

        RoadLimitRule rule = RoadStoreFiles.MAPPER.convertValue(store.limits().get(0), RoadLimitRule.class);
        rule.setCar(50);
        store.saveLimits(List.of(rule), 9);
        assertEquals(50, store(temp, clock).limits().get(0).getCar());
        String log = Files.readString(temp.resolve("media/road/limits-log.jsonl"));
        assertTrue(log.contains("\"old\":[60,40]") && log.contains("\"new\":[50,40]") && log.contains("\"user\":9"));

        RoadSettings settings = new RoadSettings();
        settings.setTrafficProvider("tomtom");
        settings.setTrafficKey("secret");
        store.saveSettings(settings);
        RoadSettings next = new RoadSettings();
        next.setTrafficProvider("tomtom");
        next.setMonthlyCap(100);
        store.saveSettings(next);
        assertEquals("secret", store(temp, clock).settings().getTrafficKey());
        assertEquals(100, store(temp, clock).settings().getMonthlyCap());
        Path file = temp.resolve("media/road/settings.json");
        assertEquals("rw-------", PosixFilePermissions.toString(Files.getPosixFilePermissions(file)));
    }

}
