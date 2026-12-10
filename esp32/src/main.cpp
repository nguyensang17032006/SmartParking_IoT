#include <HardwareSerial.h>
#include <services/WiFiService.h>
#include <controllers/SensorController.h>
#include <services/RealtimeService.h>
void setup()
{
    Serial.begin(115200);

    WiFiService::begin();

    // Tải iot_devices và khởi tạo các chân GPIO.
    SensorController::begin();

    // Kết nối Realtime để nhận thay đổi parking_slots.
    RealtimeService::begin();
}

void loop()
{
    WiFiService::loop();
    RealtimeService::loop();
    SensorController::loop();

    delay(5);
}