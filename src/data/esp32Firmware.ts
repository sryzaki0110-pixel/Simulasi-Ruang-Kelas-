export const ESP32_FIRMWARE_CODE = `/*
 * Classroom Digital Twin - ESP32 IoT Controller Firmware
 * Hardware: ESP32 + DHT22 + BH1750 (Lux) + MQ-2 (Smoke) + 9-Ch Relay + IR Daikin
 * MQTT Topics: kelas/ruang_01/{ac|lamp|env|projector|smoke}/...
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Wire.h>
#include <BH1750.h>
#include <DHT.h>
#include <IRremoteESP8266.h>
#include <IRsend.h>
#include <ir_Daikin.h>

// --- Konfigurasi WiFi & Broker MQTT ---
const char* WIFI_SSID = "SSID_KELAS_01";
const char* WIFI_PASS = "PASSWORD_WIFI";
const char* MQTT_HOST = "broker.emqx.io";
const int   MQTT_PORT = 1883;

// --- Pin Hardware ---
#define DHT_PIN       4
#define DHT_TYPE      DHT22
#define MQ2_PIN       34
#define IR_AC1_PIN    12
#define IR_AC2_PIN    13
#define RELAY_PROJ    14
const int LAMP_PINS[9] = {15, 2, 16, 17, 5, 18, 19, 23, 25};

DHT dht(DHT_PIN, DHT_TYPE);
BH1750 lightMeter;
IRDaikinESP ac1(IR_AC1_PIN);
IRDaikinESP ac2(IR_AC2_PIN);

WiFiClient espClient;
PubSubClient mqtt(espClient);

bool lampStates[9] = {true,true,true,true,true,true,true,true,true};
bool autoClimate = false;
bool autoLighting = false;
unsigned long lastTelemetryMs = 0;

void applyLampRelay(int idx, bool on) {
  lampStates[idx] = on;
  digitalWrite(LAMP_PINS[idx], on ? LOW : HIGH); // Active-LOW relay
  StaticJsonDocument<64> doc;
  doc["power"] = on ? "ON" : "OFF";
  char buf[64];
  serializeJson(doc, buf);
  String topic = "kelas/ruang_01/lamp/" + String(idx + 1) + "/state";
  mqtt.publish(topic.c_str(), buf, true);
}

void sendDaikinIR(IRDaikinESP &ac, bool on, int temp, const char* mode, const char* fan) {
  if (on) ac.on(); else ac.off();
  ac.setTemp(constrain(temp, 16, 30));
  if (strcmp(mode, "DRY") == 0) ac.setMode(kDaikinDry);
  else if (strcmp(mode, "FAN") == 0) ac.setMode(kDaikinFan);
  else ac.setMode(kDaikinCool);

  if (strcmp(fan, "LOW") == 0) ac.setFan(1);
  else if (strcmp(fan, "MED") == 0) ac.setFan(3);
  else if (strcmp(fan, "HIGH") == 0) ac.setFan(5);
  else ac.setFan(kDaikinFanAuto);
  ac.send();
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  if (deserializeJson(doc, payload, length)) return;
  String t(topic);

  if (t == "kelas/ruang_01/ac/1/set" || t == "kelas/ruang_01/ac/2/set") {
    bool isAc1 = t.indexOf("/ac/1/") > 0;
    bool on = strcmp(doc["power"] | "ON", "ON") == 0;
    int temp = doc["temp"] | 22;
    const char* mode = doc["mode"] | "COOL";
    const char* fan = doc["fan"] | "AUTO";
    sendDaikinIR(isAc1 ? ac1 : ac2, on, temp, mode, fan);

    char out[128];
    serializeJson(doc, out);
    mqtt.publish(isAc1 ? "kelas/ruang_01/ac/1/state" : "kelas/ruang_01/ac/2/state", out, true);
  }
  else if (t == "kelas/ruang_01/lamp/all/set") {
    const char* scene = doc["scene"] | "ALL_ON";
    for (int i = 0; i < 9; i++) {
      bool on = strcmp(scene, "ALL_ON") == 0 || (strcmp(scene, "PRESENTATION") == 0 && i >= 3);
      applyLampRelay(i, on);
    }
  }
  else if (t.startsWith("kelas/ruang_01/lamp/") && t.endsWith("/set")) {
    int id = t.substring(20, t.indexOf("/set")).toInt();
    if (id >= 1 && id <= 9) {
      applyLampRelay(id - 1, strcmp(doc["power"] | "ON", "ON") == 0);
    }
  }
  else if (t == "kelas/ruang_01/env/automation/set") {
    autoClimate = doc["auto_ac_active"] | false;
    autoLighting = doc["auto_lamp_active"] | false;
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  dht.begin();
  lightMeter.begin();
  ac1.begin();
  ac2.begin();

  for (int i = 0; i < 9; i++) {
    pinMode(LAMP_PINS[i], OUTPUT);
    digitalWrite(LAMP_PINS[i], LOW);
  }
  pinMode(RELAY_PROJ, OUTPUT);

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
}

void loop() {
  if (!mqtt.connected()) {
    if (mqtt.connect("ESP32_Ruang01")) {
      mqtt.subscribe("kelas/ruang_01/+/+/set");
    }
    delay(500);
    return;
  }
  mqtt.loop();

  if (millis() - lastTelemetryMs > 2000) {
    lastTelemetryMs = millis();
    float temp = dht.readTemperature();
    float hum  = dht.readHumidity();
    float lux  = lightMeter.readLightLevel();
    int smokeRaw = analogRead(MQ2_PIN);

    // Otomatisasi Lokal ESP32
    if (autoClimate && !isnan(temp)) {
      if (temp > 27.0) sendDaikinIR(ac1, true, 22, "COOL", "AUTO");
      else if (temp < 21.0) sendDaikinIR(ac1, true, 25, "COOL", "LOW");
    }
    if (autoLighting && lux < 300.0) {
      for (int i = 0; i < 9; i++) applyLampRelay(i, true);
    }

    StaticJsonDocument<256> env;
    env["temp_celsius"] = isnan(temp) ? 24.5 : temp;
    env["humidity_percent"] = isnan(hum) ? 58 : hum;
    env["lux"] = lux;
    env["auto_ac_active"] = autoClimate;
    env["auto_lamp_active"] = autoLighting;
    env["timestamp"] = millis() / 1000;

    char buf[256];
    serializeJson(env, buf);
    mqtt.publish("kelas/ruang_01/env/temperature/telemetry", buf, true);
    mqtt.publish("kelas/ruang_01/env/light/telemetry", buf, true);

    StaticJsonDocument<96> smk;
    smk["status"] = smokeRaw > 1800 ? "ALERT" : "NORMAL";
    smk["ppm"] = map(smokeRaw, 0, 4095, 10, 500);
    char sbuf[96];
    serializeJson(smk, sbuf);
    mqtt.publish("kelas/ruang_01/smoke/1/telemetry", sbuf, true);
  }
}
`;
