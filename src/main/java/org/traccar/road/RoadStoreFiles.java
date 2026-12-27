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

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;

/** Small file helpers shared by the road classes: media/road folder, atomic writes, private files. */
public final class RoadStoreFiles {

    public static final ObjectMapper MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
            .configure(SerializationFeature.FAIL_ON_EMPTY_BEANS, false);

    private RoadStoreFiles() {
    }

    /** media/road (absolute); "media/road" relative to the working folder when no media path is set */
    public static Path roadFolder(Config config) {
        String media = config != null ? config.getString(Keys.MEDIA_PATH) : null;
        Path base = media != null ? Paths.get(media).toAbsolutePath().normalize() : Paths.get("media");
        return base.resolve("road");
    }

    /** write to a temp file next to the target, then move it in place (readers never see half a file) */
    public static void write(Path target, byte[] data, boolean secret) throws IOException {
        Files.createDirectories(target.getParent());
        Path part = target.resolveSibling(target.getFileName() + ".part");
        Files.write(part, data);
        if (secret) {
            makePrivate(part);
        }
        try {
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(part, target, StandardCopyOption.REPLACE_EXISTING);
        }
        if (secret) {
            makePrivate(target);
        }
    }

    public static void writeJson(Path target, Object value, boolean secret) throws IOException {
        write(target, MAPPER.writerWithDefaultPrettyPrinter().writeValueAsBytes(value), secret);
    }

    public static void appendLine(Path target, String line) throws IOException {
        Files.createDirectories(target.getParent());
        Files.writeString(target, line + "\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND);
    }

    public static void makePrivate(Path file) {
        try {
            Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // not a POSIX file system
        }
    }

    /** metres between two points (haversine) */
    public static double distance(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(Math.toRadians(lat1))
                * Math.cos(Math.toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

}
