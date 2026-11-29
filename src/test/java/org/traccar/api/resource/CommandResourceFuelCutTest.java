package org.traccar.api.resource;

import org.junit.jupiter.api.Test;
import org.traccar.model.Command;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class CommandResourceFuelCutTest {

    private static Command custom(String data) {
        Command command = new Command();
        command.setType(Command.TYPE_CUSTOM);
        command.set(Command.KEY_DATA, data);
        return command;
    }

    @Test
    public void testFuelCut() {
        Command stop = new Command();
        stop.setType(Command.TYPE_ENGINE_STOP);
        assertTrue(CommandResource.isFuelCut(stop));
        assertTrue(CommandResource.isFuelCut(custom("RELAY,1#")));
        assertTrue(CommandResource.isFuelCut(custom(" relay,2# ")));
        assertFalse(CommandResource.isFuelCut(custom("RELAY,0#")));
        assertFalse(CommandResource.isFuelCut(custom("STATUS#")));
        Command resume = new Command();
        resume.setType(Command.TYPE_ENGINE_RESUME);
        assertFalse(CommandResource.isFuelCut(resume));
    }

}
