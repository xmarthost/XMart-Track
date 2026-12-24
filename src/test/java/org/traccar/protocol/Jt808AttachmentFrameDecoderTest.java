package org.traccar.protocol;

import org.junit.jupiter.api.Test;
import org.traccar.ProtocolTest;

public class Jt808AttachmentFrameDecoderTest extends ProtocolTest {

    @Test
    public void testDecode() throws Exception {

        var channel = channel(inject(new Jt808AttachmentFrameDecoder()));

        // JT/T 808 message, escaped
        verifyDecode(channel, binary("7e307d02087d01557e"),
                binary("7e307e087d557e"));

        // raw photo data packet: "01cd", 50 byte name, offset, length, data (0x7e inside is not a mark)
        verifyDecode(channel, binary("3031636430305f36355f363530315f305f61622e6a7067000000000000000000000000000000000000000000000000000000000000000000000000000004ffd8ffe0"),
                binary("3031636430305f36355f363530315f305f61622e6a7067000000000000000000000000000000000000000000000000000000000000000000000000000004ffd8ffe0"));

    }

}
