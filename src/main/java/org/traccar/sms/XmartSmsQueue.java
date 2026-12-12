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
package org.traccar.sms;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * Messages waiting for the XMart SMS app (an Android phone that sends the SMS from its own SIM).
 * The app asks for work (long poll), sends each SMS and reports the result; the server keeps the last
 * messages and their status as a history for the admin page. Kept in memory: a message is queued only
 * for a short time, and the phone keeps its own full history.
 */
public final class XmartSmsQueue {

    public static final String STATUS_QUEUED = "queued";
    public static final String STATUS_SENDING = "sending";
    public static final String STATUS_SENT = "sent";
    public static final String STATUS_DELIVERED = "delivered";
    public static final String STATUS_FAILED = "failed";

    static final int MAX_HISTORY = 500;
    static final long LEASE_MS = 120_000; // a message handed to the phone and not reported is offered again
    static final int MAX_ATTEMPTS = 3;
    // an alert SMS older than this is never sent (the phone was off or offline): its time and place are old news
    public static final long MAX_AGE_MS = 5 * 60_000;

    public record Message(long id, String phone, String message, long created, String status, String error,
                          long updated, int attempts) {
    }

    private static final class Item {
        private final long id;
        private final String phone;
        private final String message;
        private final long created;
        private String status = STATUS_QUEUED;
        private String error;
        private long updated;
        private long leaseUntil;
        private int attempts;

        Item(long id, String phone, String message, long created) {
            this.id = id;
            this.phone = phone;
            this.message = message;
            this.created = created;
            this.updated = created;
        }

        Message view() {
            return new Message(id, phone, message, created, status, error, updated, attempts);
        }
    }

    private static final Object LOCK = new Object();
    private static final Deque<Item> ITEMS = new ArrayDeque<>();
    // starts from the clock so numbers never repeat after a server restart (the phone remembers them)
    private static long nextId = System.currentTimeMillis();
    private static volatile long lastContact;

    private XmartSmsQueue() {
    }

    public static long enqueue(String phone, String message) {
        synchronized (LOCK) {
            long now = System.currentTimeMillis();
            Item item = new Item(nextId++, phone, message, now);
            ITEMS.addLast(item);
            while (ITEMS.size() > MAX_HISTORY) {
                ITEMS.removeFirst();
            }
            LOCK.notifyAll();
            return item.id;
        }
    }

    /** a push went out for this message: the long poll leaves it to the push for a short time */
    public static void markPushed(long id, long leaseMs) {
        synchronized (LOCK) {
            for (Item item : ITEMS) {
                if (item.id == id && STATUS_QUEUED.equals(item.status)) {
                    long now = System.currentTimeMillis();
                    item.status = STATUS_SENDING;
                    item.leaseUntil = now + leaseMs;
                    item.attempts += 1;
                    item.updated = now;
                }
            }
        }
    }

    /** the push failed: offer the message to the long poll right away */
    public static void release(long id) {
        synchronized (LOCK) {
            for (Item item : ITEMS) {
                if (item.id == id && STATUS_SENDING.equals(item.status)) {
                    item.leaseUntil = 0;
                }
            }
            LOCK.notifyAll();
        }
    }

    private static boolean ready(Item item, long now) {
        if (STATUS_QUEUED.equals(item.status)) {
            return true;
        }
        return STATUS_SENDING.equals(item.status) && item.leaseUntil < now && item.attempts < MAX_ATTEMPTS;
    }

    private static void expire(long now) {
        for (Item item : ITEMS) {
            boolean waiting = STATUS_QUEUED.equals(item.status) || STATUS_SENDING.equals(item.status);
            boolean gaveUp = STATUS_SENDING.equals(item.status) && item.leaseUntil < now
                    && item.attempts >= MAX_ATTEMPTS;
            if (waiting && (now - item.created > MAX_AGE_MS || gaveUp)) {
                item.status = STATUS_FAILED;
                item.error = STATUS_SENDING.equals(item.status)
                        ? "The phone did not confirm the SMS"
                        : "Not sent: the phone did not take it within 5 minutes";
                item.updated = now;
            }
        }
    }

    /** Messages for the phone; waits up to waitMs when there is nothing to send. */
    public static List<Message> take(long waitMs, int max) throws InterruptedException {
        long end = System.currentTimeMillis() + waitMs;
        synchronized (LOCK) {
            lastContact = System.currentTimeMillis();
            while (true) {
                long now = System.currentTimeMillis();
                expire(now);
                List<Message> result = new ArrayList<>();
                for (Item item : ITEMS) {
                    if (result.size() >= max) {
                        break;
                    }
                    if (ready(item, now)) {
                        item.status = STATUS_SENDING;
                        item.leaseUntil = now + LEASE_MS;
                        item.attempts += 1;
                        item.updated = now;
                        result.add(item.view());
                    }
                }
                if (!result.isEmpty() || now >= end) {
                    lastContact = System.currentTimeMillis();
                    return result;
                }
                LOCK.wait(Math.max(1, Math.min(5_000, end - now))); // also picks up expired push leases
            }
        }
    }

    /** The phone's result for one message: sent, delivered or failed (with the error). */
    public static boolean report(long id, String status, String error) {
        if (!STATUS_SENT.equals(status) && !STATUS_DELIVERED.equals(status) && !STATUS_FAILED.equals(status)) {
            return false;
        }
        synchronized (LOCK) {
            lastContact = System.currentTimeMillis();
            for (Item item : ITEMS) {
                if (item.id == id) {
                    // a late "sent" never overwrites "delivered"
                    if (!(STATUS_DELIVERED.equals(item.status) && STATUS_SENT.equals(status))) {
                        item.status = status;
                        item.error = STATUS_FAILED.equals(status) ? error : null;
                        item.updated = System.currentTimeMillis();
                    }
                    return true;
                }
            }
            return false;
        }
    }

    /** Newest first. */
    public static List<Message> history(int limit) {
        synchronized (LOCK) {
            expire(System.currentTimeMillis());
            List<Message> result = new ArrayList<>();
            var iterator = ITEMS.descendingIterator();
            while (iterator.hasNext() && result.size() < limit) {
                result.add(iterator.next().view());
            }
            return result;
        }
    }

    public static long lastContact() {
        return lastContact;
    }

    static void clearForTest() {
        synchronized (LOCK) {
            ITEMS.clear();
            nextId = 1;
            lastContact = 0;
        }
    }

}
