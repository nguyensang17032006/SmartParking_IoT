
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <vector>

#include "secret.h"
#include "config/AppConfig.h"
#include "models/IRSensor.h"
#include "models/ParkingSlot.h"
#include "services/SupabaseService.h"

namespace
{
    std::vector<ParkingSlot> parkingSlots;

    String restUrl(const String &path)
    {
        String base = String(SUPABASE_URL);

        if (base.endsWith("/"))
        {
            base.remove(base.length() - 1);
        }

        return base + path;
    }

    void addSupabaseHeaders(HTTPClient &http)
    {
        http.addHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
        http.addHeader(
            "Authorization",
            String("Bearer ") + SUPABASE_PUBLISHABLE_KEY);
    }

    bool httpGetJson(const String &url, JsonDocument &outputDoc)
    {
        if (WiFi.status() != WL_CONNECTED)
        {
            Serial.println("[SUPABASE] Wi-Fi chua ket noi.");
            return false;
        }

        WiFiClientSecure client;
        client.setInsecure();

        HTTPClient http;
        http.setTimeout(AppConfig::HTTP_TIMEOUT_MS);

        if (!http.begin(client, url))
        {
            Serial.println("[SUPABASE] http.begin() that bai.");
            return false;
        }

        addSupabaseHeaders(http);

        const int code = http.GET();
        const String response = http.getString();

        http.end();

        if (code < 200 || code >= 300)
        {
            Serial.printf(
                "[SUPABASE] GET HTTP %d: %s\n",
                code,
                response.c_str());
            return false;
        }

        const DeserializationError error =
            deserializeJson(outputDoc, response);

        if (error)
        {
            Serial.printf(
                "[SUPABASE] JSON parse loi: %s\n",
                error.c_str());
            return false;
        }

        return true;
    }

    int findSlotIndex(const String &slotId)
    {
        for (size_t i = 0; i < parkingSlots.size(); ++i)
        {
            if (parkingSlots[i].id == slotId)
            {
                return static_cast<int>(i);
            }
        }

        return -1;
    }

    void upsertSlotFromRecord(JsonObjectConst record)
    {
        const String id = record["id"] | "";

        if (id.isEmpty())
        {
            return;
        }

        ParkingSlot slot;

        slot.id = id;
        slot.code = record["code"] | "";
        slot.status = record["status"] | "";
        slot.isActive = record["is_active"] | true;

        const int index = findSlotIndex(id);

        if (index >= 0)
        {
            parkingSlots[index] = slot;
        }
        else
        {
            parkingSlots.push_back(slot);
        }
    }

    bool isAllowedSlotStatus(const String &status)
    {
        return status == "available" || status == "occupied";
    }

    bool parseRpcSuccess(JsonVariantConst response)
    {
        // RPC tra ve JSON object.
        if (response.is<JsonObjectConst>())
        {
            const String status =
                response["processing_status"] | "";

            const bool duplicate =
                response["duplicate"] | false;

            return status == "processed" || duplicate;
        }

        // Mot so function co the tra ve JSON array.
        if (response.is<JsonArrayConst>())
        {
            JsonArrayConst array = response.as<JsonArrayConst>();

            if (array.size() == 0)
            {
                return false;
            }

            return parseRpcSuccess(array[0]);
        }

        return false;
    }
}

namespace SupabaseService
{
    // ==========================================
    // FETCH INITIAL PARKING SLOTS
    // Chi phuc vu cache va Realtime.
    // Khong bat buoc truoc khi tai iot_devices.
    // ==========================================

    bool fetchInitialSlots()
    {
        JsonDocument doc;

        const String url = restUrl(
            "/rest/v1/parking_slots"
            "?select=id,code,status,is_active"
            "&is_active=eq.true"
            "&status=in.(available,occupied)");

        if (!httpGetJson(url, doc))
        {
            return false;
        }

        if (!doc.is<JsonArray>())
        {
            Serial.println(
                "[SUPABASE] parking_slots khong phai JSON array.");
            return false;
        }

        parkingSlots.clear();

        for (JsonObjectConst record : doc.as<JsonArrayConst>())
        {
            upsertSlotFromRecord(record);
        }

        Serial.printf(
            "[SUPABASE] Da tai %u parking slots.\n",
            static_cast<unsigned>(parkingSlots.size()));

        return true;
    }

    // ==========================================
    // FETCH IOT DEVICES
    // Khong phu thuoc parkingSlots cache.
    // ==========================================

    bool fetchIoTDevices(std::vector<IRSensor> &outputSensors)
    {
        outputSensors.clear();

        const String url = restUrl(
            "/rest/v1/iot_devices"
            "?select=device_code,slot_id,gpio_pin,is_active"
            "&order=device_code.asc");

        JsonDocument doc;

        if (!httpGetJson(url, doc))
        {
            Serial.println(
                "[SUPABASE] Khong the tai iot_devices.");
            return false;
        }

        if (!doc.is<JsonArray>())
        {
            Serial.println(
                "[SUPABASE] iot_devices response khong phai JSON array.");
            return false;
        }

        JsonArray records = doc.as<JsonArray>();

        Serial.printf(
            "[SUPABASE] Nhan duoc %u iot_devices.\n",
            static_cast<unsigned>(records.size()));

        if (records.size() == 0)
        {
            Serial.println(
                "[SUPABASE] Danh sach iot_devices rong. "
                "Kiem tra RLS va quyen SELECT.");
            return false;
        }

        for (JsonObject record : records)
        {
            IRSensor sensor;

            sensor.deviceCode = record["device_code"] | "";
            sensor.slotId = record["slot_id"] | "";
            sensor.gpioPin = record["gpio_pin"] | -1;
            sensor.active = record["is_active"] | false;

            if (!sensor.active)
            {
                Serial.printf(
                    "[SUPABASE] Bo qua %s: inactive.\n",
                    sensor.deviceCode.c_str());
                continue;
            }

            if (sensor.deviceCode.isEmpty() ||
                sensor.slotId.isEmpty() ||
                sensor.gpioPin < 0)
            {
                Serial.println(
                    "[SUPABASE] Thiet bi co du lieu khong hop le.");
                continue;
            }

            bool duplicatePin = false;

            for (const IRSensor &existing : outputSensors)
            {
                if (existing.gpioPin == sensor.gpioPin)
                {
                    duplicatePin = true;
                    break;
                }
            }

            if (duplicatePin)
            {
                Serial.printf(
                    "[SUPABASE] GPIO %d bi trung. Bo qua %s.\n",
                    sensor.gpioPin,
                    sensor.deviceCode.c_str());
                continue;
            }

            outputSensors.push_back(sensor);

            Serial.printf(
                "[SUPABASE] Loaded: %s | GPIO: %d | Slot: %s\n",
                sensor.deviceCode.c_str(),
                sensor.gpioPin,
                sensor.slotId.c_str());
        }

        Serial.printf(
            "[SUPABASE] Da nap %u/%u cam bien.\n",
            static_cast<unsigned>(outputSensors.size()),
            static_cast<unsigned>(records.size()));

        return !outputSensors.empty();
    }

    // ==========================================
    // SEND GATE EVENT
    // ==========================================

    bool sendGateEvent(
        const String &eventType,
        const String &slotId,
        const String &deviceCode)
    {
        if (WiFi.status() != WL_CONNECTED)
        {
            Serial.println(
                "[RPC] Khong the gui event: Wi-Fi chua ket noi.");
            return false;
        }

        if (eventType != "entry" && eventType != "exit")
        {
            Serial.println("[RPC] eventType khong hop le.");
            return false;
        }

        if (slotId.isEmpty() || deviceCode.isEmpty())
        {
            Serial.println("[RPC] slotId/deviceCode rong.");
            return false;
        }

        JsonDocument requestDoc;

        // Tao mot event_key cho su kien nay.
        // Khi retry phai giu nguyen event_key.
        const String eventKey =
            deviceCode + "-" + String(millis());

        requestDoc["p_event_key"] = eventKey;
        requestDoc["p_event_type"] = eventType;
        requestDoc["p_slot_id"] = slotId;

        String requestBody;
        serializeJson(requestDoc, requestBody);

        const String url =
            restUrl("/rest/v1/rpc/process_gate_event");

        for (
            uint8_t attempt = 1;
            attempt <= AppConfig::RPC_MAX_ATTEMPTS;
            ++attempt)
        {
            WiFiClientSecure client;
            client.setInsecure();

            HTTPClient http;
            http.setTimeout(AppConfig::HTTP_TIMEOUT_MS);

            if (!http.begin(client, url))
            {
                Serial.println("[RPC] http.begin() that bai.");
                return false;
            }

            addSupabaseHeaders(http);
            http.addHeader("Content-Type", "application/json");

            const int code = http.POST(requestBody);
            const String response = http.getString();

            http.end();

            Serial.printf(
                "[RPC] HTTP %d | Attempt %u/%u\n",
                code,
                attempt,
                AppConfig::RPC_MAX_ATTEMPTS);

            if (code >= 200 && code < 300)
            {
                JsonDocument responseDoc;

                const DeserializationError error =
                    deserializeJson(responseDoc, response);

                if (error)
                {
                    Serial.printf(
                        "[RPC] JSON response parse loi: %s\n",
                        error.c_str());

                    return false;
                }

                Serial.printf(
                    "[RPC] Response: %s\n",
                    response.c_str());

                if (parseRpcSuccess(responseDoc.as<JsonVariantConst>()))
                {
                    const String newStatus =
                        eventType == "entry"
                            ? "occupied"
                            : "available";

                    updateLocalSlot(slotId, newStatus);

                    Serial.printf(
                        "[RPC] %s thanh cong | Device=%s | Slot=%s\n",
                        eventType.c_str(),
                        deviceCode.c_str(),
                        slotId.c_str());

                    return true;
                }

                Serial.println(
                    "[RPC] RPC response chua xac nhan thanh cong.");

                return false;
            }

            Serial.printf(
                "[RPC] HTTP error %d: %s\n",
                code,
                response.c_str());

            if (attempt < AppConfig::RPC_MAX_ATTEMPTS)
            {
                delay(250);
            }
        }

        return false;
    }

    // ==========================================
    // LOCAL PARKING SLOT CACHE
    // ==========================================

    bool getSlotById(
        const String &slotId,
        ParkingSlot &output)
    {
        const int index = findSlotIndex(slotId);

        if (index < 0)
        {
            return false;
        }

        output = parkingSlots[index];

        return true;
    }

    void updateLocalSlot(
        const String &slotId,
        const String &newStatus)
    {
        const int index = findSlotIndex(slotId);

        if (index >= 0)
        {
            parkingSlots[index].status = newStatus;
        }
    }

    // ==========================================
    // HANDLE REALTIME CHANGE
    // ==========================================

    void handleRealtimeChange(JsonObjectConst payload)
    {
        JsonObjectConst data =
            payload["data"].as<JsonObjectConst>();

        if (data.isNull())
        {
            return;
        }

        JsonObjectConst record =
            data["record"].as<JsonObjectConst>();

        JsonObjectConst oldRecord =
            data["old_record"].as<JsonObjectConst>();

        if (!record.isNull() && !record["id"].isNull())
        {
            const String id = record["id"] | "";
            const String status = record["status"] | "";
            const bool active = record["is_active"] | true;

            if (!active || !isAllowedSlotStatus(status))
            {
                const int index = findSlotIndex(id);

                if (index >= 0)
                {
                    parkingSlots.erase(
                        parkingSlots.begin() + index);
                }
            }
            else
            {
                upsertSlotFromRecord(record);
            }

            return;
        }

        // DELETE event.
        if (!oldRecord.isNull())
        {
            const String id = oldRecord["id"] | "";

            const int index = findSlotIndex(id);

            if (index >= 0)
            {
                parkingSlots.erase(
                    parkingSlots.begin() + index);
            }
        }
    }
}
