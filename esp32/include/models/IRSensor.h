#ifndef IR_SENSOR_H
#define IR_SENSOR_H

#include <Arduino.h>

struct IRSensor
{
    String deviceCode;
    String slotId;
    int gpioPin = -1;
    bool active = true;

    // Trạng thái ổn định gần nhất của cảm biến.
    bool stableOccupied = false;

    // Trạng thái raw đã được ghi nhận gần nhất.
    bool lastRawOccupied = false;

    uint32_t lastChangeMs = 0;
    uint32_t lastSendAttemptMs = 0;
};

#endif
