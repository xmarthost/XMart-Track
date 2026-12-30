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
package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.helper.LogAction;
import org.traccar.helper.SessionHelper;
import org.traccar.model.ManagedUser;
import org.traccar.model.ObjectOperation;
import org.traccar.model.User;
import org.traccar.notificators.XmartIosPush;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Account switching like WanWay: a dealer / admin enters a customer's account and the session remembers who
 * signed in ({@code xmHomeUserId}), so they can go back, or enter another of their customers, at any time.
 */
@Path("xmart/account")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class XmartAccountResource extends BaseResource {

    public static final String HOME_KEY = "xmHomeUserId";
    private static final String TOKENS = "notificationTokens";
    /** the tokens of this account's phones whose app speaks road alerts (subset of notificationTokens) */
    public static final String ROAD_TOKENS = "xm.road.tokens";

    /** road = the app speaks road alerts (v2.42.3+); older apps (e.g. the Play Store one) do not send it */
    /** ios = an iPhone (voice alerts as visible notifications); cars = the vehicles that phone hears (null = all) */
    public record PushToken(String token, Boolean road, Boolean ios, List<Long> cars, List<Long> alertCars) {
    }

    @Inject
    private CacheManager cacheManager;

    @Inject
    private LogAction actionLogger;

    @Context
    private HttpServletRequest request;

    private Long homeId() {
        HttpSession session = request.getSession(false);
        Object value = session != null ? session.getAttribute(HOME_KEY) : null;
        return value instanceof Long id && id != getUserId() ? id : null;
    }

    private User load(long userId) throws StorageException {
        User user = storage.getObject(User.class, new Request(
                new Columns.All(), new Condition.Equals("id", userId)));
        if (user == null) {
            throw new SecurityException("Account not found");
        }
        return user;
    }

    // the account that signed in must be an administrator, or a dealer whose customer this is
    // (PermissionsService.checkUser cannot be used: it checks the account of this request)
    private void checkManages(long home, long userId) throws StorageException {
        User manager = load(home);
        if (manager.getAdministrator()) {
            return;
        }
        if (manager.getUserLimit() == 0 || manager.getDisabled()
                || storage.getPermissions(User.class, home, ManagedUser.class, userId).isEmpty()) {
            throw new SecurityException("This is not one of your customers");
        }
    }

    /** who signed in on this phone while inside a customer's account (home), else home is null */
    @GET
    public Map<String, Object> get() throws StorageException {
        Long home = homeId();
        Map<String, Object> result = new HashMap<>();
        result.put("home", home != null ? load(home) : null);
        return result;
    }

    /** enter a customer's account, or go back when the id is the signed-in account itself */
    @POST
    @Path("switch/{id}")
    public User switchTo(@PathParam("id") long userId) throws StorageException {
        Long saved = homeId();
        long home = saved != null ? saved : getUserId();
        Date expiration = getUserPrincipal().getExpiration();
        if (userId != home) {
            checkManages(home, userId);
        }
        User user = load(userId);
        SessionHelper.userLogin(actionLogger, request, user, expiration);
        if (userId != home) {
            request.getSession().setAttribute(HOME_KEY, home);
        }
        return user;
    }

    /**
     * This phone's push token belongs to the person who signed in on it (also while inside a customer's
     * account) and to no other account: it is added to them and taken off every other account, so a phone
     * never rings with another account's alerts.
     */
    @POST
    @Path("push")
    public User push(PushToken body) throws Exception {
        String token = body != null && body.token() != null ? body.token().trim() : "";
        if (token.isEmpty() || token.length() > 1000 || token.contains(",")) {
            throw new IllegalArgumentException("Invalid push token");
        }
        Long saved = homeId();
        long target = saved != null ? saved : getUserId();
        User result = null;
        boolean road = body.road() != null && body.road();
        for (User user : storage.getObjects(User.class, new Request(new Columns.All()))) {
            if (user.getId() == target) {
                result = user;
            }
            if (applyToken(user, user.getId() == target, token, road,
                    body.ios() != null && body.ios(), body.cars(), body.alertCars())) {
                storage.updateObject(user, new Request(
                        new Columns.Include("attributes"), new Condition.Equals("id", user.getId())));
                cacheManager.invalidateObject(true, User.class, user.getId(), ObjectOperation.UPDATE);
            }
        }
        return result;
    }

    /**
     * The phone's token goes to the signed-in account (with road = its app speaks road alerts) and off every other
     * account. Returns whether the user changed.
     */
    static boolean applyToken(User user, boolean mine, String token, boolean road) {
        return applyToken(user, mine, token, road, false, null, null);
    }

    /**
     * cars: the vehicles an iPhone hears voice alerts for; alertCars: the vehicles whose push notifications this
     * phone gets (null or empty = all; apps before v2.49.0 never send it, so their phones keep getting all).
     */
    static boolean applyToken(User user, boolean mine, String token, boolean road, boolean ios, List<Long> cars,
            List<Long> alertCars) {
        String alertKey = XmartIosPush.alertCarsKey(token);
        List<String> tokens = list(user.getString(TOKENS));
        List<String> roadTokens = list(user.getString(ROAD_TOKENS));
        List<String> iosTokens = list(user.getString(XmartIosPush.TOKENS));
        String carsKey = XmartIosPush.carsKey(token);
        boolean changed = false;
        if (mine) {
            if (!tokens.contains(token)) {
                tokens.add(token);
                changed = true;
            }
            changed |= toggle(roadTokens, token, road);
            changed |= toggle(iosTokens, token, ios);
            String chosen = ios && cars != null
                    ? String.join(",", cars.stream().map(String::valueOf).toList()) : null;
            if (!Objects.equals(chosen, user.getString(carsKey))) {
                if (chosen != null) {
                    user.set(carsKey, chosen);
                } else {
                    user.removeAttribute(carsKey);
                }
                changed = true;
            }
            String alertChosen = alertCars != null && !alertCars.isEmpty()
                    ? String.join(",", alertCars.stream().map(String::valueOf).toList()) : null;
            if (!Objects.equals(alertChosen, user.getString(alertKey))) {
                if (alertChosen != null) {
                    user.set(alertKey, alertChosen);
                } else {
                    user.removeAttribute(alertKey);
                }
                changed = true;
            }
        } else if (tokens.contains(token) || roadTokens.contains(token) || iosTokens.contains(token)
                || user.hasAttribute(alertKey)) {
            tokens.removeIf(token::equals);
            roadTokens.removeIf(token::equals);
            iosTokens.removeIf(token::equals);
            user.removeAttribute(carsKey);
            user.removeAttribute(alertKey);
            changed = true;
        }
        if (changed) {
            // only phones still registered for push
            roadTokens.retainAll(tokens);
            iosTokens.retainAll(tokens);
            setList(user, TOKENS, tokens);
            setList(user, ROAD_TOKENS, roadTokens);
            setList(user, XmartIosPush.TOKENS, iosTokens);
        }
        return changed;
    }

    /** adds or removes the token; returns whether the list changed */
    private static boolean toggle(List<String> list, String token, boolean on) {
        if (on == list.contains(token)) {
            return false;
        }
        if (on) {
            list.add(token);
        } else {
            list.removeIf(token::equals);
        }
        return true;
    }

    private static List<String> list(String value) {
        return new ArrayList<>(Arrays.stream(value != null ? value.split("[, ]") : new String[0])
                .filter(item -> !item.isEmpty()).toList());
    }

    private static void setList(User user, String key, List<String> values) {
        if (values.isEmpty()) {
            user.removeAttribute(key);
        } else {
            user.set(key, String.join(",", values));
        }
    }

}
