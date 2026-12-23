/*
 * C.L.A.S.S.: Centralized Lock and Access Scheduling System
 * ESP32 + MFRC522 RFID Classroom Node Firmware
 *
 * Wiring (MFRC522 -> ESP32 DevKit "D" Pins):
 *   3.3V -> 3V3   (DO NOT connect to 5V)
 *   GND  -> GND
 *   SDA  -> D5
 *   SCK  -> D18
 *   MOSI -> D23
 *   MISO -> D19
 *   RST  -> D22
 *
 * Outputs (optional):
 *   Relay / Solenoid Lock -> D26
 *   Green LED (Allow)     -> D25
 *   Red LED (Deny)        -> D27
 *   Buzzer                -> D14
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <MFRC522.h>

// ===== CONFIGURATION (EDIT THESE) =====
const char* WIFI_SSID  = "YOUR_WIFI_NAME";
const char* WIFI_PASS  = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL = "http://192.168.1.50:3001"; // Replace with your PC's IPv4 (run `ipconfig`)
const char* DEVICE_ID  = "ESP32-201";                // Must match Device ID in IoT Devices
const char* FIRMWARE   = "v2.4.1";
// ======================================

#define SS_PIN         5
#define RST_PIN        22
#define RELAY_PIN      26
#define LED_GREEN_PIN  25
#define LED_RED_PIN    27
#define BUZZER_PIN     14

const unsigned long HEARTBEAT_INTERVAL_MS = 15000;
const unsigned long UNLOCK_DURATION_MS    = 3000;

MFRC522 rfid(SS_PIN, RST_PIN);
unsigned long lastHeartbeat = 0;

void beep(int count, int durationMs) {
  for (int i = 0; i < count; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(durationMs);
    digitalWrite(BUZZER_PIN, LOW);
    if (i < count - 1) delay(80);
  }
}

void ensureWiFiConnected() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Reconnecting to Wi-Fi");
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi connected! IP: " + WiFi.localIP().toString());
    Serial.println("ESP32 MAC Address: " + WiFi.macAddress());
  } else {
    Serial.println("\nWi-Fi connection failed. Will retry...");
  }
}

void sendHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(5000);
  http.begin(String(SERVER_URL) + "/api/esp32/heartbeat");
  http.addHeader("Content-Type", "application/json");

  String payload = "{\"deviceId\":\"" + String(DEVICE_ID) +
                   "\",\"rssi\":" + String(WiFi.RSSI()) +
                   ",\"firmware\":\"" + String(FIRMWARE) + "\"}";

  int code = http.POST(payload);
  Serial.println("[Heartbeat] HTTP " + String(code) + " | RSSI: " + String(WiFi.RSSI()) + " dBm");
  http.end();
}

void sendRfidScan(const String& cardUid) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[Scan] No Wi-Fi connection.");
    digitalWrite(LED_RED_PIN, HIGH);
    beep(3, 100);
    delay(800);
    digitalWrite(LED_RED_PIN, LOW);
    return;
  }

  HTTPClient http;
  http.setTimeout(5000);
  http.begin(String(SERVER_URL) + "/api/esp32/scan");
  http.addHeader("Content-Type", "application/json");

  String payload = "{\"deviceId\":\"" + String(DEVICE_ID) +
                   "\",\"cardUid\":\"" + cardUid + "\"}";

  int code = http.POST(payload);
  String response = http.getString();
  http.end();

  Serial.println("[Scan] HTTP " + String(code) + " | Response: " + response);

  if (code == 200 && response.indexOf("\"ALLOW\"") != -1) {
    // Access granted — unlock relay & blink green LED
    digitalWrite(LED_GREEN_PIN, HIGH);
    digitalWrite(RELAY_PIN, HIGH);
    beep(1, 150);
    delay(UNLOCK_DURATION_MS);
    digitalWrite(RELAY_PIN, LOW);
    digitalWrite(LED_GREEN_PIN, LOW);
  } else {
    // Access denied — blink red LED
    digitalWrite(LED_RED_PIN, HIGH);
    beep(2, 200);
    delay(1200);
    digitalWrite(LED_RED_PIN, LOW);
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  pinMode(LED_GREEN_PIN, OUTPUT);
  pinMode(LED_RED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  digitalWrite(RELAY_PIN, LOW);
  digitalWrite(LED_GREEN_PIN, LOW);
  digitalWrite(LED_RED_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);

  SPI.begin();
  rfid.PCD_Init();
  Serial.println("\n=== C.L.A.S.S. ESP32 RFID Node Booting ===");
  Serial.println("Device ID: " + String(DEVICE_ID));

  ensureWiFiConnected();
  sendHeartbeat();
}

void loop() {
  ensureWiFiConnected();

  // Periodic heartbeat every 15 seconds
  if (millis() - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeat = millis();
    sendHeartbeat();
  }

  // Check for RFID card tap
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    return;
  }

  String uid = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (i > 0) uid += ":";
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();

  Serial.println("RFID Card Tapped: " + uid);
  sendRfidScan(uid);

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  delay(2000); // Debounce to prevent accidental double-tap
}
