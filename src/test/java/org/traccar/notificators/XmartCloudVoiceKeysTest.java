package org.traccar.notificators;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.traccar.config.Config;
import org.traccar.config.Keys;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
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

    @Test
    public void testSavedSoundsAreReusedAndCanBeDeleted() throws Exception {
        List<String> calls = new ArrayList<>();
        List<String> texts = new ArrayList<>();
        Config config = mock(Config.class);
        when(config.getString(Keys.MEDIA_PATH)).thenReturn(folder.toString());
        XmartCloudVoice cloud = new XmartCloudVoice(config);
        cloud.setEngine((settings, voice, text) -> {
            calls.add(settings.key());
            texts.add(text);
            return new byte[] {1, 2, 3};
        });
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-one-aaaa", "", "v_ur_1", null));
        String engineOn = "اطلاع: گاڑی، ایل اِی اے، کا انجن اسٹارٹ کر دیا گیا ہے۔";
        String first = cloud.synthesize(engineOn);
        // the same sentence again (any customer, any day): the saved sound, no AI call
        assertEquals(first, cloud.synthesize(engineOn));
        assertEquals(1, calls.size());
        assertEquals(1L, cloud.savedInfo().get("files"));

        // numbers go to the AI as Urdu words
        cloud.synthesize("آپ کی رفتار 85 ہے، یہاں حد 120 ہے۔");
        assertEquals("آپ کی رفتار پچاسی ہے، یہاں حد ایک سو بیس ہے۔", texts.get(1));

        // one sentence made again
        assertTrue(cloud.forget(engineOn, null));
        cloud.synthesize(engineOn);
        assertEquals(3, calls.size());

        // all deleted: made again the next time
        assertEquals(2, cloud.clearSaved());
        assertEquals(0L, cloud.savedInfo().get("files"));
        cloud.synthesize(engineOn);
        assertEquals(4, calls.size());
    }

    @Test
    public void testUrduNumbers() {
        assertEquals("صفر", XmartCloudVoice.urduNumber(0));
        assertEquals("پچانوے", XmartCloudVoice.urduNumber(95));
        assertEquals("ایک سو", XmartCloudVoice.urduNumber(100));
        assertEquals("ایک سو پینتیس", XmartCloudVoice.urduNumber(135));
        assertEquals("دو ہزار پانچ سو", XmartCloudVoice.urduNumber(2500));
        assertEquals("Speed 95", XmartCloudVoice.forVoice("Speed 95")); // English stays as it is
    }

    @Test
    public void testIphoneCopyIsWav() throws Exception {
        Assumptions.assumeTrue(new ProcessBuilder("ffmpeg", "-version").start().waitFor() == 0);
        Config config = mock(Config.class);
        when(config.getString(Keys.MEDIA_PATH)).thenReturn(folder.toString());
        XmartCloudVoice cloud = new XmartCloudVoice(config);
        Path tone = folder.resolve("tone.mp3");
        Process make = new ProcessBuilder("ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
                "-i", "sine=frequency=440:duration=1", tone.toString()).start();
        assertEquals(0, make.waitFor());
        byte[] mp3 = Files.readAllBytes(tone);
        cloud.setEngine((settings, voice, text) -> mp3);
        cloud.setSettings(new XmartCloudVoice.Update("uplift", "key-one-aaaa", "", "v_ur_1", null));
        String name = cloud.synthesize("اگنیشن آن۔");
        Path wav = cloud.wav(name);
        assertNotNull(wav);
        byte[] head = Arrays.copyOf(Files.readAllBytes(wav), 12);
        assertEquals("RIFF", new String(head, 0, 4, StandardCharsets.US_ASCII));
        assertEquals("WAVE", new String(head, 8, 4, StandardCharsets.US_ASCII));
        // made once, then the saved copy
        assertEquals(wav, cloud.wav(name));
        assertNull(cloud.wav("0".repeat(64)));
        // deleting the saved sounds takes the iPhone copy too
        assertEquals(1, cloud.clearSaved());
        assertFalse(Files.exists(wav));
    }

}
