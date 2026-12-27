package org.traccar.road;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

public class RoadCsvTest {

    @Test
    public void testParse() throws Exception {
        String csv = "no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link\n"
                + "1,safe_city,31.638494,74.285820,1,2024-08-06,mapillary,63,https://example.com/a\n"
                + "2,no,31.6,74.2,1,2024-08-06,mapillary,64,\n"
                + "3,rejected,31.6,74.2,1,,kartaview,65,\n"
                + "4,maybe,31.5,74.3,2,,kartaview,66,\"https://example.com/b,c\"\n"
                + "5,safe_city,bad,74.3,2,,kartaview,66,\n";
        List<RoadPoint> points = RoadCsv.parseCameras(csv, "Lahore");
        assertEquals(2, points.size());
        assertEquals("lhr-1", points.get(0).getId());
        assertEquals(RoadPoint.CAMERA, points.get(0).getType());
        assertEquals("Lahore", points.get(0).getCity());
        assertEquals(31.638494, points.get(0).getLatitude(), 1e-9);
        assertEquals("mapillary", points.get(0).getSource());
        assertEquals("https://example.com/a", points.get(0).getPhoto());
        assertEquals("lhr-4", points.get(1).getId());
        assertEquals("https://example.com/b,c", points.get(1).getPhoto());
    }

    @Test
    public void testNames() {
        assertEquals("Lahore", RoadCsv.cityFromFileName("cameras-lahore.csv"));
        assertEquals("Dera Ghazi Khan", RoadCsv.cityFromFileName("road/cameras-dera-ghazi-khan.csv"));
        assertEquals("isb", RoadCsv.cityCode("Islamabad"));
        assertEquals("rwp", RoadCsv.cityCode("rawalpindi"));
        assertEquals("sia", RoadCsv.cityCode("Sialkot"));
    }

    @Test
    public void testNoHeader() throws Exception {
        List<RoadPoint> points = RoadCsv.parseCameras("7,safe_city,33.7,73.0,1,,osm,,\n", "Islamabad");
        assertEquals(1, points.size());
        assertEquals("isb-7", points.get(0).getId());
        assertNull(points.get(0).getPhoto());
    }

}
