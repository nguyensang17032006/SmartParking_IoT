#ifndef PARKING_SLOT_H
#define PARKING_SLOT_H

#include <Arduino.h>

struct ParkingSlot
{
    String id;
    String code;
    String status;
    bool isActive = true;
};

#endif
