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

/**
 * Phone numbers of the customers. They are saved in the international format (+92 3xx xxxxxxx) because
 * WhatsApp needs it; the SMS gateway sends to Pakistani mobile numbers only.
 */
public final class XmartPhone {

    private XmartPhone() {
    }

    /** "03001234567", "3001234567", "923001234567", "0092 300 1234567" -> "+923001234567"; others keep their code. */
    public static String international(String value) {
        if (value == null) {
            return null;
        }
        String digits = value.replaceAll("[^0-9]", "");
        if (digits.isEmpty()) {
            return null;
        }
        if (digits.startsWith("00")) {
            digits = digits.substring(2);
        } else if (digits.startsWith("0")) {
            digits = "92" + digits.substring(1);
        } else if (digits.length() == 10 && digits.startsWith("3")) {
            digits = "92" + digits;
        }
        return "+" + digits;
    }

    /** the number as +923xxxxxxxxx when it is a Pakistani mobile number, otherwise null */
    public static String pakistaniMobile(String value) {
        String number = international(value);
        return number != null && number.matches("\\+923\\d{9}") ? number : null;
    }

}
