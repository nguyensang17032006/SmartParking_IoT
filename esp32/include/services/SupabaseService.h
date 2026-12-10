
#ifndef SUPABASE_SERVICE_H
#define SUPABASE_SERVICE_H

#include <Arduino.h>
#include <vector>
#include <ArduinoJson.h>

#include "models/IRSensor.h"
#include "models/ParkingSlot.h"

namespace SupabaseService
{
    bool fetchInitialSlots();

    bool fetchIoTDevices(
        std::vector<IRSensor> &outputSensors);

    bool sendGateEvent(
        const String &eventType,
        const String &slotId,
        const String &deviceCode);

    bool getSlotById(
        const String &slotId,
        ParkingSlot &output);

    void updateLocalSlot(
        const String &slotId,
        const String &newStatus);

    void handleRealtimeChange(
        JsonObjectConst payload);
}

#endif
