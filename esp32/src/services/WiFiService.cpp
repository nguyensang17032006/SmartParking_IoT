#include <Arduino.h>
#include <WiFi.h>

#include "config/AppConfig.h"
#include "secret.h"
#include "services/WiFiService.h"

namespace
{
    uint32_t lastReconnectAttemptMs = 0;
}

namespace WiFiService
{
    void begin()
    {
        WiFi.mode(WIFI_STA);
        WiFi.setAutoReconnect(true);
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

        Serial.print(F("[WIFI] Đang kết nối"));
        const uint32_t startedAt = millis();

        while (WiFi.status() != WL_CONNECTED &&
               millis() - startedAt < 15000)
        {
            delay(300);
            Serial.print('.');
        }
        Serial.println();

        if (WiFi.status() == WL_CONNECTED)
        {
            Serial.print(F("[WIFI] Đã kết nối. IP: "));
            Serial.println(WiFi.localIP());
        }
        else
        {
            Serial.println(F("[WIFI] Kết nối thất bại, sẽ thử lại trong loop()."));
        }
    }

    void loop()
    {
        if (WiFi.status() == WL_CONNECTED)
        {
            return;
        }

        if (millis() - lastReconnectAttemptMs < AppConfig::WIFI_RECONNECT_INTERVAL_MS)
        {
            return;
        }

        lastReconnectAttemptMs = millis();
        Serial.println(F("[WIFI] Mất kết nối, đang thử kết nối lại..."));
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }

    bool connected()
    {
        return WiFi.status() == WL_CONNECTED;
    }
}
