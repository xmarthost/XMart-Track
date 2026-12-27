package org.traccar.road;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

public class RoadTripsTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Karachi");
    private static final double[] HOME = {31.3700, 74.1800};
    private static final double[] OFFICE = {31.5600, 74.3300};

    private static long at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute).atZone(ZONE).toInstant().toEpochMilli();
    }

    @Test
    public void testUsualDestination(@TempDir Path temp) {
        RoadTrips trips = new RoadTrips(temp);
        LocalDate monday = LocalDate.of(2026, 12, 7);
        for (int week = 0; week < 2; week++) {
            for (int d = 0; d < 5; d++) {
                LocalDate day = monday.plusDays(week * 7L + d);
                trips.tripEnded(1, OFFICE[0] + 0.0003 * (d % 2), OFFICE[1], at(day, 8, 30 + d), at(day, 9, 10));
                trips.tripEnded(1, HOME[0], HOME[1] + 0.0004 * (d % 2), at(day, 17, 30), at(day, 18, 15));
            }
        }
        long mondayMorning = at(LocalDate.of(2026, 12, 21), 8, 45);
        RoadTrips.Destination destination = trips.usualDestination(1, HOME[0], HOME[1], mondayMorning);
        assertNotNull(destination);
        assertEquals("Office", destination.name());
        assertEquals(1.0, destination.share(), 0.01);
        assertEquals(OFFICE[0], destination.latitude(), 0.001);

        RoadTrips.Destination evening = trips.usualDestination(
                1, OFFICE[0], OFFICE[1], at(LocalDate.of(2026, 12, 21), 17, 20));
        assertNotNull(evening);
        assertEquals("Ghar", evening.name());

        // Sunday: no usual trip; at the office already: nothing else
        assertNull(trips.usualDestination(1, HOME[0], HOME[1], at(LocalDate.of(2026, 12, 20), 8, 45)));
        assertNull(trips.usualDestination(1, OFFICE[0], OFFICE[1], mondayMorning));
        assertNull(trips.usualDestination(2, HOME[0], HOME[1], mondayMorning));

        // read back from disk
        assertEquals("Office", new RoadTrips(temp).usualDestination(1, HOME[0], HOME[1], mondayMorning).name());
    }

    @Test
    public void testShare(@TempDir Path temp) {
        RoadTrips trips = new RoadTrips(temp);
        LocalDate monday = LocalDate.of(2026, 12, 7);
        for (int d = 0; d < 10; d++) {
            LocalDate day = monday.plusDays(d);
            double[] place = d % 3 == 0 ? OFFICE : new double[] {31.40 + d * 0.01, 74.40};
            trips.tripEnded(3, place[0], place[1], at(day, 10, 0), at(day, 10, 40));
        }
        // office reached 4 times out of 10 trips on all days; weekday share 3/8 < 0.4
        assertNull(trips.usualDestination(3, HOME[0], HOME[1], at(LocalDate.of(2026, 12, 21), 10, 0)));
    }

}
