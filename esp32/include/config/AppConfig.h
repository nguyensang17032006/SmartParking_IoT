#ifndef APP_CONFIG_H
#define APP_CONFIG_H

#include <Arduino.h>

namespace AppConfig
{
    constexpr uint32_t SERIAL_BAUD = 115200;

    // IR module active LOW: LOW = phát hiện xe.
    // Nếu module của bạn xuất HIGH khi phát hiện xe, đổi thành HIGH.
    constexpr uint8_t SENSOR_ACTIVE_LEVEL = LOW;

    constexpr uint32_t SENSOR_DEBOUNCE_MS = 100;
    constexpr uint32_t RPC_RETRY_INTERVAL_MS = 2000;
    constexpr uint32_t WIFI_RECONNECT_INTERVAL_MS = 5000;
    constexpr uint32_t REALTIME_HEARTBEAT_INTERVAL_MS = 20000;

    constexpr uint8_t RPC_MAX_ATTEMPTS = 2;
    constexpr uint16_t HTTP_TIMEOUT_MS = 8000;

    // Supabase Realtime Phoenix protocol.
    constexpr char REALTIME_TOPIC[] = "realtime:parking_slots";
    constexpr char REALTIME_SCHEMA[] = "public";
    constexpr char REALTIME_TABLE[] = "parking_slots";
}

#endif
