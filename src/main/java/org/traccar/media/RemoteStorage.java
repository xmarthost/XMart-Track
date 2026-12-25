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
package org.traccar.media;

import com.jcraft.jsch.ChannelSftp;
import com.jcraft.jsch.JSch;
import com.jcraft.jsch.JSchException;
import com.jcraft.jsch.Session;
import com.jcraft.jsch.SftpATTRS;
import com.jcraft.jsch.SftpException;
import org.apache.commons.net.ftp.FTP;
import org.apache.commons.net.ftp.FTPClient;
import org.apache.commons.net.ftp.FTPReply;
import org.apache.commons.net.ftp.FTPSClient;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Properties;

/**
 * Where saved camera recordings go: an SFTP server (Hetzner Storage Box on port 23, cPanel SSH on its SSH port)
 * or an FTP server (cPanel FTP, port 21; explicit TLS when the server offers it). Paths are relative to the
 * account's home folder.
 */
public interface RemoteStorage {

    record Settings(
            String type, String host, int port, String username, String password, String folder,
            int retentionDays, boolean autoSave) {

        public boolean enabled() {
            return ("sftp".equals(type) || "ftp".equals(type)) && host != null && !host.isBlank();
        }

        public int portOrDefault() {
            if (port > 0) {
                return port;
            }
            return "ftp".equals(type) ? 21 : 22;
        }

        public String base() {
            String value = folder == null || folder.isBlank() ? "xmart-recordings" : folder.trim();
            return value.replaceAll("/+$", "");
        }
    }

    /** an open file: its bytes from the asked offset and the whole length */
    record Download(InputStream stream, long length) {
    }

    void test() throws IOException;

    void upload(Path local, String remotePath) throws IOException;

    Download open(String remotePath, long offset) throws IOException;

    void delete(String remotePath) throws IOException;

    static RemoteStorage create(Settings settings) {
        return "ftp".equals(settings.type()) ? new Ftp(settings) : new Sftp(settings);
    }

    final class Sftp implements RemoteStorage {

        private static final int TIMEOUT = 15_000;

        private final Settings settings;
        private Session session; // kept open: playback from storage starts without a new login each time

        Sftp(Settings settings) {
            this.settings = settings;
        }

        private synchronized Session session() throws IOException {
            if (session != null && session.isConnected()) {
                return session;
            }
            try {
                JSch jsch = new JSch();
                Session created = jsch.getSession(settings.username(), settings.host(), settings.portOrDefault());
                created.setPassword(settings.password());
                Properties properties = new Properties();
                properties.put("StrictHostKeyChecking", "no");
                properties.put("PreferredAuthentications", "password,keyboard-interactive");
                created.setConfig(properties);
                created.setServerAliveInterval(30_000);
                created.connect(TIMEOUT);
                session = created;
                return created;
            } catch (JSchException e) {
                throw new IOException("SFTP login failed: " + e.getMessage(), e);
            }
        }

        private ChannelSftp channel() throws IOException {
            try {
                ChannelSftp channel = (ChannelSftp) session().openChannel("sftp");
                channel.connect(TIMEOUT);
                return channel;
            } catch (JSchException e) {
                synchronized (this) {
                    if (session != null) {
                        session.disconnect();
                        session = null;
                    }
                }
                throw new IOException("SFTP failed: " + e.getMessage(), e);
            }
        }

        private static void makeDirectories(ChannelSftp channel, String directory) {
            StringBuilder current = new StringBuilder();
            for (String part : directory.split("/")) {
                if (part.isEmpty()) {
                    current.append('/');
                    continue;
                }
                current.append(part);
                try {
                    channel.stat(current.toString());
                } catch (SftpException e) {
                    try {
                        channel.mkdir(current.toString());
                    } catch (SftpException ignored) {
                        // made by someone else in the meantime
                    }
                }
                current.append('/');
            }
        }

        @Override
        public void test() throws IOException {
            ChannelSftp channel = channel();
            try {
                makeDirectories(channel, settings.base());
                String probe = settings.base() + "/.xmart-test";
                channel.put(new ByteArrayInputStream("ok".getBytes()), probe);
                channel.rm(probe);
            } catch (SftpException e) {
                throw new IOException("Cannot write to the folder: " + e.getMessage(), e);
            } finally {
                channel.disconnect();
            }
        }

        @Override
        public void upload(Path local, String remotePath) throws IOException {
            ChannelSftp channel = channel();
            try (InputStream input = Files.newInputStream(local)) {
                int slash = remotePath.lastIndexOf('/');
                if (slash > 0) {
                    makeDirectories(channel, remotePath.substring(0, slash));
                }
                channel.put(input, remotePath + ".part");
                try {
                    channel.rm(remotePath);
                } catch (SftpException ignored) {
                    // no older copy
                }
                channel.rename(remotePath + ".part", remotePath);
            } catch (SftpException e) {
                throw new IOException("Upload failed: " + e.getMessage(), e);
            } finally {
                channel.disconnect();
            }
        }

        @Override
        public Download open(String remotePath, long offset) throws IOException {
            ChannelSftp channel = channel();
            try {
                SftpATTRS attributes = channel.stat(remotePath);
                InputStream input = channel.get(remotePath, null, offset);
                return new Download(new FilterInputStream(input) {
                    @Override
                    public void close() throws IOException {
                        try {
                            super.close();
                        } finally {
                            channel.disconnect();
                        }
                    }
                }, attributes.getSize());
            } catch (SftpException e) {
                channel.disconnect();
                throw new IOException("Not found: " + e.getMessage(), e);
            }
        }

        @Override
        public void delete(String remotePath) throws IOException {
            ChannelSftp channel = channel();
            try {
                channel.rm(remotePath);
            } catch (SftpException e) {
                if (e.id != ChannelSftp.SSH_FX_NO_SUCH_FILE) {
                    throw new IOException("Delete failed: " + e.getMessage(), e);
                }
            } finally {
                channel.disconnect();
            }
        }
    }

    final class Ftp implements RemoteStorage {

        private final Settings settings;

        Ftp(Settings settings) {
            this.settings = settings;
        }

        private FTPClient connect() throws IOException {
            // explicit TLS first (cPanel offers it), plain FTP when the server has no TLS
            try {
                return login(new FTPSClient(false), true);
            } catch (IOException e) {
                return login(new FTPClient(), false);
            }
        }

        private FTPClient login(FTPClient client, boolean secure) throws IOException {
            client.setConnectTimeout(15_000);
            client.setDefaultTimeout(30_000);
            client.setDataTimeout(Duration.ofSeconds(60));
            try {
                client.connect(settings.host(), settings.portOrDefault());
                if (!FTPReply.isPositiveCompletion(client.getReplyCode())) {
                    throw new IOException("FTP server refused the connection");
                }
                if (secure) {
                    FTPSClient ftps = (FTPSClient) client;
                    ftps.execPBSZ(0);
                    ftps.execPROT("P");
                }
                if (!client.login(settings.username(), settings.password())) {
                    throw new IOException("FTP login failed (user name or password)");
                }
                client.enterLocalPassiveMode();
                client.setFileType(FTP.BINARY_FILE_TYPE);
                return client;
            } catch (IOException e) {
                close(client);
                throw e;
            }
        }

        private static void close(FTPClient client) {
            try {
                if (client.isConnected()) {
                    client.logout();
                    client.disconnect();
                }
            } catch (IOException ignored) {
                // closing anyway
            }
        }

        private static void makeDirectories(FTPClient client, String directory) throws IOException {
            StringBuilder current = new StringBuilder();
            for (String part : directory.split("/")) {
                if (part.isEmpty()) {
                    current.append('/');
                    continue;
                }
                current.append(part);
                client.makeDirectory(current.toString());
                current.append('/');
            }
        }

        @Override
        public void test() throws IOException {
            FTPClient client = connect();
            try {
                makeDirectories(client, settings.base());
                String probe = settings.base() + "/.xmart-test";
                if (!client.storeFile(probe, new ByteArrayInputStream("ok".getBytes()))) {
                    throw new IOException("Cannot write to the folder: " + client.getReplyString().trim());
                }
                client.deleteFile(probe);
            } finally {
                close(client);
            }
        }

        @Override
        public void upload(Path local, String remotePath) throws IOException {
            FTPClient client = connect();
            try (InputStream input = Files.newInputStream(local)) {
                int slash = remotePath.lastIndexOf('/');
                if (slash > 0) {
                    makeDirectories(client, remotePath.substring(0, slash));
                }
                if (!client.storeFile(remotePath + ".part", input)) {
                    throw new IOException("Upload failed: " + client.getReplyString().trim());
                }
                client.deleteFile(remotePath);
                if (!client.rename(remotePath + ".part", remotePath)) {
                    throw new IOException("Rename failed: " + client.getReplyString().trim());
                }
            } finally {
                close(client);
            }
        }

        @Override
        public Download open(String remotePath, long offset) throws IOException {
            FTPClient client = connect();
            try {
                String sizeReply = client.getSize(remotePath);
                if (sizeReply == null) {
                    throw new IOException("Not found: " + remotePath);
                }
                long length = Long.parseLong(sizeReply.trim());
                client.setRestartOffset(offset);
                InputStream input = client.retrieveFileStream(remotePath);
                if (input == null) {
                    throw new IOException("Not found: " + client.getReplyString().trim());
                }
                return new Download(new FilterInputStream(input) {
                    @Override
                    public void close() throws IOException {
                        try {
                            super.close();
                            client.completePendingCommand();
                        } catch (IOException ignored) {
                            // the player stopped reading
                        } finally {
                            Ftp.close(client);
                        }
                    }
                }, length);
            } catch (IOException | NumberFormatException e) {
                close(client);
                throw e instanceof IOException io ? io : new IOException(e);
            }
        }

        @Override
        public void delete(String remotePath) throws IOException {
            FTPClient client = connect();
            try {
                client.deleteFile(remotePath);
            } finally {
                close(client);
            }
        }
    }

}
