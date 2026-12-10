#include <Arduino.h>
#include <WiFi.h>
#include <ArduinoJson.h>
#include <WebSocketsClient.h>

#include "secret.h"
#include "config/AppConfig.h"
#include "services/RealtimeService.h"
#include "services/SupabaseService.h"

namespace
{
    WebSocketsClient webSocket;

    bool realtimeJoined = false;
    bool socketStarted = false;
    bool snapshotRefreshNeeded = false;

    uint32_t lastHeartbeatMs = 0;
    uint32_t lastReconnectStartMs = 0;
    uint32_t messageRef = 1;

    String nextRef()
    {
        return String(messageRef++);
    }

    void sendJoin()
    {
        JsonDocument doc;

        doc["topic"] = AppConfig::REALTIME_TOPIC;
        doc["event"] = "phx_join";
        doc["ref"] = "1";
        doc["join_ref"] = "1";

        JsonObject payload = doc["payload"].to<JsonObject>();
        JsonObject config = payload["config"].to<JsonObject>();

        config["broadcast"]["ack"] = false;
        config["broadcast"]["self"] = false;
        config["presence"]["key"] = "";

        JsonArray postgresChanges = config["postgres_changes"].to<JsonArray>();
        JsonObject change = postgresChanges.add<JsonObject>();
        change["event"] = "*";
        change["schema"] = AppConfig::REALTIME_SCHEMA;
        change["table"] = AppConfig::REALTIME_TABLE;

        config["private"] = false;

        String message;
        serializeJson(doc, message);
        webSocket.sendTXT(message);

        Serial.println(F("[REALTIME] Đã gửi phx_join."));
    }

    void sendHeartbeat()
    {
        JsonDocument doc;
        doc["topic"] = "phoenix";
        doc["event"] = "heartbeat";
        doc["payload"].to<JsonObject>();
        doc["ref"] = nextRef();

        String message;
        serializeJson(doc, message);
        webSocket.sendTXT(message);
    }

    void handleMessage(const String &message)
    {
        JsonDocument doc;
        const DeserializationError error = deserializeJson(doc, message);

        if (error)
        {
            Serial.printf("[REALTIME] JSON lỗi: %s\n", error.c_str());
            return;
        }

        const String event = doc["event"] | "";
        const String topic = doc["topic"] | "";

        if (event == "phx_reply")
        {
            const String status = doc["payload"]["status"] | "";

            if (status == "ok" && topic == AppConfig::REALTIME_TOPIC)
            {
                realtimeJoined = true;
                snapshotRefreshNeeded = true;
                Serial.println(F("[REALTIME] Join channel thành công."));
            }
            else if (status == "error")
            {
                Serial.printf("[REALTIME] Join lỗi: %s\n", message.c_str());
            }
            return;
        }

        if (event == "postgres_changes")
        {
            SupabaseService::handleRealtimeChange(doc.as<JsonObjectConst>());
            return;
        }

        if (event == "phx_error" || event == "phx_close")
        {
            realtimeJoined = false;
            Serial.printf("[REALTIME] Channel event: %s\n", event.c_str());
        }
    }

    void webSocketEvent(WStype_t type, uint8_t *payload, size_t length)
    {
        switch (type)
        {
        case WStype_CONNECTED:
            Serial.println(F("[REALTIME] WebSocket connected."));
            realtimeJoined = false;
            sendJoin();
            break;

        case WStype_DISCONNECTED:
            Serial.println(F("[REALTIME] WebSocket disconnected."));
            realtimeJoined = false;
            break;

        case WStype_TEXT:
        {
            String message;
            message.reserve(length + 1);
            for (size_t i = 0; i < length; ++i)
            {
                message += static_cast<char>(payload[i]);
            }
            handleMessage(message);
            break;
        }

        case WStype_ERROR:
            Serial.println(F("[REALTIME] WebSocket error."));
            realtimeJoined = false;
            break;

        default:
            break;
        }
    }

    void startSocket()
    {
        if (WiFi.status() != WL_CONNECTED)
        {
            return;
        }

        String path = "/realtime/v1/websocket?apikey=";
        path += SUPABASE_PUBLISHABLE_KEY;
        path += "&vsn=1.0.0";

        webSocket.beginSSL(SUPABASE_HOST, 443, path.c_str());
        webSocket.onEvent(webSocketEvent);
        webSocket.setReconnectInterval(5000);
        webSocket.enableHeartbeat(15000, 3000, 2);

        socketStarted = true;
        lastReconnectStartMs = millis();
        Serial.println(F("[REALTIME] Đang khởi tạo WebSocket..."));
    }
}

namespace RealtimeService
{
    void begin()
    {
        if (WiFi.status() != WL_CONNECTED)
        {
            Serial.println(F("[REALTIME] Chưa có Wi-Fi, chưa khởi tạo WebSocket."));
            return;
        }

        startSocket();
    }

    void loop()
    {
        if (WiFi.status() != WL_CONNECTED)
        {
            realtimeJoined = false;
            return;
        }

        if (!socketStarted)
        {
            if (millis() - lastReconnectStartMs >= 3000)
            {
                startSocket();
            }
            return;
        }

        webSocket.loop();

        const uint32_t now = millis();
        if (realtimeJoined &&
            now - lastHeartbeatMs >= AppConfig::REALTIME_HEARTBEAT_INTERVAL_MS)
        {
            lastHeartbeatMs = now;
            sendHeartbeat();
        }

        if (snapshotRefreshNeeded)
        {
            snapshotRefreshNeeded = false;
            Serial.println(F("[REALTIME] Đồng bộ lại snapshot parking_slots..."));
            SupabaseService::fetchInitialSlots();
        }
    }

    bool isJoined()
    {
        return realtimeJoined;
    }
}
