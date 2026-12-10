
#include <Arduino.h>
#include <vector>

#include "config/AppConfig.h"
#include "models/IRSensor.h"
#include "services/SupabaseService.h"
#include "controllers/SensorController.h"

namespace
{
    std::vector<IRSensor> sensors;

    bool readOccupied(int gpioPin)
    {
        return digitalRead(gpioPin) == AppConfig::SENSOR_ACTIVE_LEVEL;
    }

    void initializeSensor(IRSensor &sensor)
    {
        // Nếu module IR đã có điện trở kéo lên bên ngoài,
        // có thể đổi INPUT_PULLUP thành INPUT.
        pinMode(sensor.gpioPin, INPUT_PULLUP);

        const bool currentOccupied = readOccupied(sensor.gpioPin);

        // Lấy trạng thái ban đầu làm mốc, không gửi RPC ngay khi khởi động.
        sensor.lastRawOccupied = currentOccupied;
        sensor.stableOccupied = currentOccupied;
        sensor.lastChangeMs = millis();
        sensor.lastSendAttemptMs = 0;

        Serial.printf(
            "[SENSOR] %s | GPIO %d | Slot %s | Initial=%s\n",
            sensor.deviceCode.c_str(),
            sensor.gpioPin,
            sensor.slotId.c_str(),
            currentOccupied ? "occupied" : "available");
    }

    void scanOneSensor(IRSensor &sensor)
    {
        if (!sensor.active || sensor.gpioPin < 0)
        {
            return;
        }

        const uint32_t now = millis();
        const bool rawOccupied = readOccupied(sensor.gpioPin);

        // Phát hiện tín hiệu thay đổi.
        if (rawOccupied != sensor.lastRawOccupied)
        {
            sensor.lastRawOccupied = rawOccupied;
            sensor.lastChangeMs = now;
            return;
        }

        // Chưa có thay đổi trạng thái ổn định.
        if (rawOccupied == sensor.stableOccupied)
        {
            return;
        }

        // Debounce.
        if (now - sensor.lastChangeMs < AppConfig::SENSOR_DEBOUNCE_MS)
        {
            return;
        }

        // Giãn thời gian giữa các lần thử RPC.
        if (sensor.lastSendAttemptMs != 0 &&
            now - sensor.lastSendAttemptMs < AppConfig::RPC_RETRY_INTERVAL_MS)
        {
            return;
        }

        const String eventType = rawOccupied ? "entry" : "exit";

        Serial.printf(
            "[SENSOR] Phat hien %s | Device=%s | GPIO=%d | Slot=%s\n",
            eventType.c_str(),
            sensor.deviceCode.c_str(),
            sensor.gpioPin,
            sensor.slotId.c_str());

        sensor.lastSendAttemptMs = now;

        if (SupabaseService::sendGateEvent(
                eventType,
                sensor.slotId,
                sensor.deviceCode))
        {
            // Chỉ cập nhật trạng thái khi RPC xác nhận thành công.
            sensor.stableOccupied = rawOccupied;
            sensor.lastSendAttemptMs = 0;

            Serial.printf(
                "[SENSOR] Cap nhat thanh cong: %s -> %s\n",
                sensor.deviceCode.c_str(),
                rawOccupied ? "occupied" : "available");
        }
        else
        {
            Serial.printf(
                "[SENSOR] RPC that bai: %s. Thu lai sau %lu ms.\n",
                sensor.deviceCode.c_str(),
                static_cast<unsigned long>(AppConfig::RPC_RETRY_INTERVAL_MS));
        }
    }
}

namespace SensorController
{
    bool begin()
    {
        sensors.clear();

        if (!SupabaseService::fetchIoTDevices(sensors))
        {
            Serial.println("[SENSOR] Khong tai duoc danh sach iot_devices.");
            return false;
        }

        for (IRSensor &sensor : sensors)
        {
            initializeSensor(sensor);
        }

        Serial.printf(
            "[SENSOR] Dang quan ly %u cam bien.\n",
            static_cast<unsigned>(sensors.size()));

        return true;
    }

    void loop()
    {
        for (IRSensor &sensor : sensors)
        {
            scanOneSensor(sensor);
        }
    }
}
