#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_BME280.h>
#include <ArduinoJson.h>
#include <Preferences.h>

// ==========================================
// 1. KONFIGURASI WI-FI & PROJECT ID FIREBASE
// ==========================================
#define WIFI_SSID "Kost Saripudin 2"
#define WIFI_PASSWORD "koi12344"

// Ambil Project ID dari Project Settings di Firebase Console
#define FIREBASE_PROJECT_ID "iot-lab-penyiramotomatis"

// Konfigurasi NTP untuk waktu aktual (WIB = UTC+7)
#define NTP_SERVER "pool.ntp.org"
#define NTP_OFFSET_SECONDS 25200     // UTC+7 (WIB)
#define NTP_UPDATE_INTERVAL_MS 60000 // Sinkron ulang setiap 60 detik
unsigned long lastNtpSyncMillis = 0;

// Mendapatkan timestamp unix (detik sejak 1 Jan 1970) dalam WIB
unsigned long getWibTimestamp()
{
  time_t now = time(nullptr);
  if (now < 1000000)
    return 0; // Belum sinkron
  return (unsigned long)now;
}

// ==========================================
// 2. KONFIGURASI PIN & KALIBRASI SENSOR
// ==========================================
#define SOIL_PIN 33  // Pin ADC1 untuk LM393 Capacitive Soil Moisture (A0)
#define RELAY_PIN 25 // Pin Digital untuk Relay Pompa

// Ubah ke false jika modul relay kamu bertipe Active HIGH
#define RELAY_ACTIVE_LOW false

// Kalibrasi Sensor Tanah (sesuaikan dengan pembacaan Serial Monitor)
const int DRY_VALUE = 3200; // Nilai analog saat sensor kering di udara
const int WET_VALUE = 1400; // Nilai analog saat sensor dicelup ke air

// ==========================================
// 3. OBJEK & VARIABEL GLOBAL
// ==========================================
Adafruit_BME280 bme;
Preferences preferences;

int moistureThreshold = 35; // Default awal
bool pumpIsOn = false;
bool prevPumpState = false; // Untuk deteksi perubahan status pompa (log ke Firestore)

unsigned long lastCycleMillis = 0;
const unsigned long CYCLE_INTERVAL = 10000; // Siklus sinkronisasi tiap 10 detik

// URL Base Firestore REST API untuk koleksi aquarium_plant
String baseFirestoreUrl = "https://firestore.googleapis.com/v1/projects/" + String(FIREBASE_PROJECT_ID) + "/databases/(default)/documents/aquarium_plant";

// ==========================================
// FUNGSI: KIRIM LOG KE FIRESTORE (sub-koleksi logs)
// ==========================================
void kirimLogFirestore(String level, String pesan)
{
  if (WiFi.status() != WL_CONNECTED)
    return;

  // Sinkronkan NTP secara berkala agar waktu tetap akurat
  if (millis() - lastNtpSyncMillis >= NTP_UPDATE_INTERVAL_MS)
  {
    configTime(NTP_OFFSET_SECONDS, 0, NTP_SERVER);
    lastNtpSyncMillis = millis();
  }

  unsigned long wibTs = getWibTimestamp();

  HTTPClient http;
  // POST ke sub-koleksi 'logs' di bawah dokumen status (ID dokumen otomatis)
  String url = baseFirestoreUrl + "/status/logs";

  http.begin(url);
  http.addHeader("Content-Type", "application/json");

  JsonDocument doc;
  JsonObject fields = doc["fields"].to<JsonObject>();
  fields["level"]["stringValue"] = level; // "INFO", "ACTION", atau "WARN"
  fields["message"]["stringValue"] = pesan;
  fields["uptime_sec"]["integerValue"] = String(millis() / 1000);
  if (wibTs > 0)
  {
    fields["timestamp"]["integerValue"] = String(wibTs);
  }

  String requestBody;
  serializeJson(doc, requestBody);

  int httpCode = http.POST(requestBody);
  if (httpCode == 200 || httpCode == 201)
  {
    Serial.println("[OK] Log terkirim ke Firestore: " + pesan);
  }
  else
  {
    Serial.printf("[ERR] Gagal kirim log. HTTP Code: %d | Respon: %s\n", httpCode, http.getString().c_str());
  }

  http.end();
}

// Fungsi kontrol fisik Relay
void setRelay(bool state)
{
  pumpIsOn = state;
  if (RELAY_ACTIVE_LOW)
  {
    digitalWrite(RELAY_PIN, state ? LOW : HIGH);
  }
  else
  {
    digitalWrite(RELAY_PIN, state ? HIGH : LOW);
  }
}

void setup()
{
  Serial.begin(115200);

  // Inisialisasi Pin Relay (pastikan pompa mati saat booting)
  pinMode(RELAY_PIN, OUTPUT);
  setRelay(false);

  // Muat threshold terakhir dari memori internal (NVS/Preferences)
  preferences.begin("terrasense", false);
  moistureThreshold = preferences.getInt("threshold", 35);
  Serial.printf("Threshold dimuat dari memori lokal: %d%%\n", moistureThreshold);

  // Inisialisasi I2C BME280 (SDA=27, SCL=26)
  Wire.begin(27, 26);
  // Inisialisasi Sensor BME280 (alamat I2C umum: 0x76 atau 0x77)
  if (!bme.begin(0x76))
  {
    Serial.println("PERINGATAN: Sensor BME280 tidak terdeteksi di 0x76! Coba cek kabel atau ubah ke 0x77.");
  }

  // Koneksi ke Wi-Fi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Menghubungkan ke Wi-Fi");
  while (WiFi.status() != WL_CONNECTED)
  {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Terhubung! IP Address: " + WiFi.localIP().toString());

  // Sinkronisasi waktu via NTP (WIB = UTC+7)
  configTime(NTP_OFFSET_SECONDS, 0, NTP_SERVER);
  Serial.println("[NTP] Menunggu sinkronisasi waktu...");
}

// ==========================================
// FUNGSI 1: BACA CONFIG THRESHOLD DARI FIRESTORE
// ==========================================
void fetchConfigFromFirestore()
{
  if (WiFi.status() != WL_CONNECTED)
    return;

  HTTPClient http;
  String url = baseFirestoreUrl + "/config";
  http.begin(url);

  int httpCode = http.GET();
  if (httpCode == 200)
  {
    String payload = http.getString();

    JsonDocument doc;
    DeserializationError error = deserializeJson(doc, payload);

    if (!error)
    {
      // Firestore REST API menyimpan angka integer sebagai string di dalam integerValue
      const char *threshStr = doc["fields"]["moisture_threshold"]["integerValue"];
      if (threshStr != nullptr)
      {
        int newThreshold = atoi(threshStr);

        if (newThreshold != moistureThreshold && newThreshold >= 5 && newThreshold <= 95)
        {
          moistureThreshold = newThreshold;
          preferences.putInt("threshold", moistureThreshold); // Simpan permanen ke flash ESP32
          Serial.printf("[SYNC] Threshold baru diterima dari Web: %d%%\n", moistureThreshold);
        }
      }
    }
    else
    {
      Serial.println("[ERR] Gagal parsing JSON config: " + String(error.c_str()));
    }
  }
  else if (httpCode == 404)
  {
    Serial.println("[INFO] Dokumen 'aquarium_plant/config' belum dibuat di Firestore (akan otomatis dibuat saat simpan dari Web).");
  }
  else
  {
    Serial.printf("[ERR] Gagal GET config. HTTP Code: %d\n", httpCode);
  }

  http.end();
}

// ==========================================
// FUNGSI 2: KIRIM STATUS SENSOR KE FIRESTORE (PATCH)
// ==========================================
void sendStatusToFirestore(int soilPercent, float temp, float hum, float press)
{
  if (WiFi.status() != WL_CONNECTED)
    return;

  HTTPClient http;
  // updateMask memastikan dokumen dibuat jika belum ada dan hanya memperbarui field ini
  String url = baseFirestoreUrl + "/status"
                                  "?updateMask.fieldPaths=soil_moisture"
                                  "&updateMask.fieldPaths=air_temp"
                                  "&updateMask.fieldPaths=air_humidity"
                                  "&updateMask.fieldPaths=pressure"
                                  "&updateMask.fieldPaths=pump_status"
                                  "&updateMask.fieldPaths=applied_threshold";

  http.begin(url);
  http.addHeader("Content-Type", "application/json");

  // Format JSON khusus Firestore REST API
  JsonDocument doc;
  JsonObject fields = doc["fields"].to<JsonObject>();

  fields["soil_moisture"]["integerValue"] = String(soilPercent);
  fields["air_temp"]["doubleValue"] = round(temp * 10.0) / 10.0;
  fields["air_humidity"]["doubleValue"] = round(hum * 10.0) / 10.0;
  fields["pressure"]["doubleValue"] = round(press * 10.0) / 10.0;
  fields["pump_status"]["stringValue"] = pumpIsOn ? "ON" : "OFF";
  fields["applied_threshold"]["integerValue"] = String(moistureThreshold);

  String requestBody;
  serializeJson(doc, requestBody);

  int httpCode = http.PATCH(requestBody);
  if (httpCode == 200)
  {
    Serial.println("[OK] Status sensor & applied_threshold berhasil dikirim ke Firestore.");
  }
  else
  {
    Serial.printf("[ERR] Gagal PATCH status. HTTP Code: %d | Respon: %s\n", httpCode, http.getString().c_str());
  }

  http.end();
}

void loop()
{
  // Jalankan setiap 10 detik
  if (millis() - lastCycleMillis >= CYCLE_INTERVAL || lastCycleMillis == 0)
  {
    lastCycleMillis = millis();

    // 1. Tarik pengaturan terbaru dari Firestore (jika user mengubah dari Web)
    fetchConfigFromFirestore();

    // 2. Baca Sensor Kelembapan Tanah
    int rawSoil = analogRead(SOIL_PIN);
    int soilPercent = map(rawSoil, DRY_VALUE, WET_VALUE, 0, 100);
    soilPercent = constrain(soilPercent, 0, 100);

    // 3. Baca Sensor BME280 (jika gagal baca, beri nilai fallback 0 agar JSON tetap valid)
    float temp = bme.readTemperature();
    float hum = bme.readHumidity();
    float press = bme.readPressure() / 100.0F;

    if (isnan(temp))
      temp = 0.0;
    if (isnan(hum))
      hum = 0.0;
    if (isnan(press))
      press = 0.0;

    // 4. Logika Penyiraman Otomatis (tetap berjalan lokal walau Wi-Fi terputus)
    if (soilPercent < moistureThreshold)
    {
      setRelay(true);
    }
    else
    {
      setRelay(false);
    }

    // Deteksi perubahan status pompa dan kirim log ACTION ke Firestore
    if (pumpIsOn != prevPumpState)
    {
      prevPumpState = pumpIsOn;
      String msg = pumpIsOn
                       ? "Tanah kering (" + String(soilPercent) + "%), Pompa dinyalakan."
                       : "Kelembapan tercukupi (" + String(soilPercent) + "%), Pompa dimatikan.";
      kirimLogFirestore("ACTION", msg);
    }

    Serial.printf("Raw Soil: %d | Tanah: %d%% (Batas: %d%%) | Suhu: %.1f°C | Lembap: %.1f%% | Tekanan: %.1f hPa | Pompa: %s\n",
                  rawSoil, soilPercent, moistureThreshold, temp, hum, press, pumpIsOn ? "ON" : "OFF");

    // 5. Kirim laporan ke Firestore (menyertakan applied_threshold untuk dicocokkan oleh Web)
    sendStatusToFirestore(soilPercent, temp, hum, press);
  }
}