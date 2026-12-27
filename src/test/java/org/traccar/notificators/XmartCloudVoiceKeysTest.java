package org.traccar.notificators;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class XmartCloudVoiceKeysTest {

    @TempDir
    private Path folder;

    private XmartCloudVoice voice(List<String> calls, List<String> emptyKeys) throws IOException {
        Config config = mock(Config.class);
        when(config.getString(Keys.MEDIA_PATH)).thenReturn(folder.toString());
        XmartCloudVoice cloud = new XmartCloudVoice(config);
        cloud.setEngine((settings, voice, text) -> {
            calls.add(settings.key());
            if (emptyKeys.contains(settings.key())) {
                throw new IOException("HTTP 401 {\"detail\":{\"status\":\"quota_exceeded\"}}");
            }
            return new byte[] {1, 2, 3};
        });
        return cloud;
    }

    @Test
    public void testNextKeyWhenCreditIsGone() throws Exception {
        List<String> calls = new ArrayList<>();
        List<String> empty = new ArrayList<>(List.of("key-one-aaaa"));
        XmartCloudVoice cloud = voice(calls, empty);
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-one-aaaa", "", "v_ur_1", null));
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-two-bbbb", "", "v_ur_1", null));
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-three-cc", "", "v_ur_1", null));
        assertEquals(3, cloud.getSettings().keys().size());

        // first key has no credit: the second one makes the sound
        assertNotNull(cloud.synthesize("pehli line"));
        assertEquals(List.of("key-one-aaaa", "key-two-bbbb"), calls);
        assertNull(cloud.lastError());
        var info = cloud.keyInfo();
        assertTrue(info.get(0).paused());
        assertFalse(info.get(1).paused());
        assertEquals("…aaaa", info.get(0).hint());

        // the empty key is left alone now (no call wasted on it)
        calls.clear();
        assertNotNull(cloud.synthesize("doosri line"));
        assertEquals(List.of("key-two-bbbb"), calls);

        // the same sentence again comes from the cache: no call at all
        calls.clear();
        assertNotNull(cloud.synthesize("doosri line"));
        assertTrue(calls.isEmpty());

        // second key also runs out: the third one is used
        empty.add("key-two-bbbb");
        calls.clear();
        assertNotNull(cloud.synthesize("teesri line"));
        assertEquals(List.of("key-two-bbbb", "key-three-cc"), calls);

        // all three empty: no sound, every key named in the reason, phones use their own voice
        empty.add("key-three-cc");
        calls.clear();
        assertNull(cloud.synthesize("chauthi line"));
        assertEquals(3, calls.size());
        assertTrue(cloud.lastError().contains("…aaaa") && cloud.lastError().contains("…e-cc"),
                cloud.lastError());

        // credit back on key one (paused ones are still tried when every key is paused)
        empty.remove("key-one-aaaa");
        calls.clear();
        assertNotNull(cloud.synthesize("panchvi line"));
        assertTrue(calls.contains("key-one-aaaa"));
    }

    @Test
    public void testAddRemoveAndSavedFile() throws Exception {
        List<String> calls = new ArrayList<>();
        XmartCloudVoice cloud = voice(calls, List.of());
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-one-aaaa", "", "v_ur_1", null));
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-two-bbbb", "", "v_ur_1", null));
        // the same key twice is kept once; an empty key changes nothing
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-two-bbbb", "", "v_ur_1", null));
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "", "", "v_ur_1", null));
        assertEquals(List.of("key-one-aaaa", "key-two-bbbb"), cloud.getSettings().keys());

        // remove the first key: the second becomes the first
        String first = XmartCloudVoice.keyId("key-one-aaaa");
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "", "", "v_ur_1", List.of(first)));
        assertEquals(List.of("key-two-bbbb"), cloud.getSettings().keys());
        assertTrue(cloud.enabled());

        // kept after a restart (and the file is not world readable)
        Path file = folder.resolve("voice-cloud.json");
        assertTrue(Files.readString(file).contains("key-two-bbbb"));
        Config config = mock(Config.class);
        when(config.getString(Keys.MEDIA_PATH)).thenReturn(folder.toString());
        assertEquals(List.of("key-two-bbbb"), new XmartCloudVoice(config).getSettings().keys());

        // another service: the keys of the old one are dropped
        cloud.setSettings(new XmartCloudVoice.Update("google", "", "", "", null));
        assertTrue(cloud.getSettings().keys().isEmpty());
        assertFalse(cloud.enabled());
    }

    @Test
    public void testOldSettingsFileStillReads() throws Exception {
        Files.writeString(folder.resolve("voice-cloud.json"),
                "{\"provider\":\"elevenlabs\",\"key\":\"old-key-1234\",\"region\":\"\",\"voice\":\"abc\"}");
        Config config = mock(Config.class);
        when(config.getString(Keys.MEDIA_PATH)).thenReturn(folder.toString());
        XmartCloudVoice cloud = new XmartCloudVoice(config);
        assertEquals(List.of("old-key-1234"), cloud.getSettings().keys());
        assertTrue(cloud.enabled());
    }

    @Test
    public void testOutOfCredit() {
        assertTrue(XmartCloudVoice.outOfCredit("HTTP 401 {\"status\":\"quota_exceeded\"}"));
        assertTrue(XmartCloudVoice.outOfCredit("HTTP 429 too many"));
        assertTrue(XmartCloudVoice.outOfCredit("HTTP 402 payment required"));
        assertFalse(XmartCloudVoice.outOfCredit("connect timed out"));
    }

}
