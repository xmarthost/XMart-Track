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

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.net.JarURLConnection;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Enumeration;
import java.util.List;
import java.util.TreeSet;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.stream.Stream;

/** Where the bundled road data comes from (classpath road/ in the server; a test folder in tests). */
public interface RoadStoreBundled {

    /** names like "cameras-lahore.csv" */
    List<String> cameraFiles();

    /** the file road/&lt;name&gt;, or null when it is not there */
    InputStream open(String name) throws IOException;

    /** the server's classpath folder road/ (works from the jar and from build/resources) */
    static RoadStoreBundled classpath() {
        return new RoadStoreBundled() {

            private static final Logger LOGGER = LoggerFactory.getLogger(RoadStoreBundled.class);

            private ClassLoader loader() {
                ClassLoader loader = Thread.currentThread().getContextClassLoader();
                return loader != null ? loader : RoadStoreBundled.class.getClassLoader();
            }

            @Override
            public List<String> cameraFiles() {
                TreeSet<String> names = new TreeSet<>();
                try {
                    Enumeration<URL> folders = loader().getResources("road");
                    while (folders.hasMoreElements()) {
                        URL url = folders.nextElement();
                        if ("file".equals(url.getProtocol())) {
                            try (Stream<Path> files = Files.list(Paths.get(url.toURI()))) {
                                files.map(p -> p.getFileName().toString()).forEach(names::add);
                            }
                        } else if ("jar".equals(url.getProtocol())) {
                            JarURLConnection connection = (JarURLConnection) url.openConnection();
                            connection.setUseCaches(false);
                            try (JarFile jar = connection.getJarFile()) {
                                Enumeration<JarEntry> entries = jar.entries();
                                while (entries.hasMoreElements()) {
                                    String name = entries.nextElement().getName();
                                    if (name.startsWith("road/") && name.indexOf('/', 5) < 0) {
                                        names.add(name.substring(5));
                                    }
                                }
                            }
                        }
                    }
                } catch (IOException | URISyntaxException | RuntimeException e) {
                    LOGGER.warn("Road data folder could not be listed: {}", e.getMessage());
                }
                // known names, in case the folder could not be listed
                for (String city : List.of("lahore", "islamabad", "rawalpindi", "karachi", "gujranwala", "gujrat",
                        "sheikhupura", "sialkot", "faisalabad", "rahim-yar-khan", "sahiwal", "sargodha")) {
                    if (loader().getResource("road/cameras-" + city + ".csv") != null) {
                        names.add("cameras-" + city + ".csv");
                    }
                }
                return names.stream().filter(n -> n.startsWith("cameras-") && n.endsWith(".csv")).toList();
            }

            @Override
            public InputStream open(String name) {
                return loader().getResourceAsStream("road/" + name);
            }
        };
    }

    /** files from a folder (tests, or a server that keeps the data outside the jar) */
    static RoadStoreBundled folder(Path folder) {
        return new RoadStoreBundled() {
            @Override
            public List<String> cameraFiles() {
                if (!Files.isDirectory(folder)) {
                    return List.of();
                }
                try (Stream<Path> files = Files.list(folder)) {
                    return files.map(p -> p.getFileName().toString())
                            .filter(n -> n.startsWith("cameras-") && n.endsWith(".csv")).sorted().toList();
                } catch (IOException e) {
                    return List.of();
                }
            }

            @Override
            public InputStream open(String name) throws IOException {
                Path file = folder.resolve(name);
                return Files.exists(file) ? Files.newInputStream(file) : null;
            }
        };
    }

}
