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
package org.traccar.notificators;

import org.traccar.model.User;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * iPhones. iOS does not let an app wake up and speak, so an iPhone gets each voice alert as a visible notification
 * whose sound is the AI voice (the app's Notification Service Extension downloads the WAV and plays it).
 * User attributes: {@value #TOKENS} = the push tokens of this account's iPhones (subset of notificationTokens);
 * {@value #CARS} + key of a token = the vehicles that iPhone hears ("1,2,3"; missing = every vehicle), because the
 * phone cannot choose by itself while the app is closed.
 */
public final class XmartIosPush {

    public static final String TOKENS = "xm.ios.tokens";
    public static final String CARS = "xm.ios.cars.";

    private XmartIosPush() {
    }

    /** the vehicles whose push notifications (ACC on/off, alarms...) one phone gets; no entry = all */
    public static final String ALERT_CARS = "xm.push.cars.";

    public static String carsKey(String token) {
        return CARS + Integer.toHexString(token.hashCode());
    }

    public static String alertCarsKey(String token) {
        return ALERT_CARS + Integer.toHexString(token.hashCode());
    }

    /** whether this phone gets the push notifications of this vehicle (chosen in the app's Notification Settings) */
    public static boolean getsAlerts(User user, String token, long deviceId) {
        String cars = user.getString(alertCarsKey(token));
        return cars == null || deviceId <= 0 || list(cars).contains(String.valueOf(deviceId));
    }

    public static List<String> list(String value) {
        return new ArrayList<>(Arrays.stream(value != null ? value.split("[, ]") : new String[0])
                .filter(item -> !item.isEmpty()).toList());
    }

    public static boolean isIos(User user, String token) {
        return list(user.getString(TOKENS)).contains(token);
    }

    /** whether this iPhone speaks the alerts of this vehicle (Voice alerts -> My vehicles on that phone) */
    public static boolean hears(User user, String token, long deviceId) {
        String cars = user.getString(carsKey(token));
        return cars == null || deviceId <= 0 || list(cars).contains(String.valueOf(deviceId));
    }

    /** the iPhone tokens that get a voice notification for this vehicle */
    public static List<String> voiceTokens(User user, List<String> tokens, long deviceId) {
        return tokens.stream().filter(t -> isIos(user, t) && hears(user, t, deviceId)).toList();
    }

}
