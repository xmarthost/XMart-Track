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
package org.traccar.whatsapp;

import org.traccar.api.security.XmartHierarchy;
import org.traccar.model.User;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import java.util.ArrayList;
import java.util.List;
import java.util.function.LongFunction;

/**
 * Which WhatsApp sends an account's alerts:
 * <ol>
 * <li>the nearest account in its chain (itself, its dealer, that dealer's dealer...) with its own setup;
 * a setup that is "off" means no WhatsApp for that chain;</li>
 * <li>otherwise, an account under no dealer (our own customers): the main account's setup (XMart Sender
 * as before, or our official WhatsApp);</li>
 * <li>otherwise (a dealer without their own setup, or their customers): XMart Sender of the main account,
 * as before, unless the administrator switched that off. Our official WhatsApp is never used for them, so
 * switching it on does not start messages for the dealers' customers.</li>
 * </ol>
 */
@Singleton
public class WaRouter {

    /** provider "sender" (XMart Sender) or "official"; account = the setup it belongs to */
    public record Route(String provider, WaStore.Account account) {
    }

    private final WaStore store;
    private final Storage storage;
    private final CacheManager cacheManager;

    @Inject
    public WaRouter(WaStore store, Storage storage, CacheManager cacheManager) {
        this.store = store;
        this.storage = storage;
        this.cacheManager = cacheManager;
    }

    public Route route(User user) throws StorageException {
        if (user == null) {
            return null;
        }
        List<Long> chain = new ArrayList<>();
        chain.add(user.getId());
        if (!user.getAdministrator()) {
            chain.addAll(XmartHierarchy.ancestors(storage, user.getId()));
        }
        return route(store, user, chain, this::user);
    }

    private User user(long id) {
        User user = cacheManager.getObject(User.class, id);
        if (user == null) {
            try {
                user = storage.getObject(User.class, new Request(new Columns.All(), new Condition.Equals("id", id)));
            } catch (StorageException e) {
                return null;
            }
        }
        return user;
    }

    /** chain: the account, then the accounts above it, nearest first */
    static Route route(WaStore store, User user, List<Long> chain, LongFunction<User> users) {
        boolean underDealer = false;
        for (long id : chain) {
            WaStore.Account own = store.get(id);
            if (own != null && id != 0) {
                String provider = own.provider();
                return "off".equals(provider) ? null : new Route(provider, own);
            }
            User account = id == user.getId() ? user : users.apply(id);
            if (account != null && !account.getAdministrator() && XmartHierarchy.isDealer(account)) {
                underDealer = true;
            }
        }
        WaStore.Account main = store.main();
        if (!underDealer || user.getAdministrator()) {
            String provider = main.provider();
            return "off".equals(provider) ? null : new Route(provider, main);
        }
        return "false".equals(main.get("dealersUseSender")) ? null : new Route("sender", main);
    }

}
