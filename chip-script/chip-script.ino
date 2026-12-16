#define RELAY_PIN 25

void setup() {
  Serial.begin(115200);
  // Set HIGH lebih dulu sebelum pinMode agar pompa tidak menyala sesaat saat booting
  digitalWrite(RELAY_PIN, HIGH); 
  pinMode(RELAY_PIN, OUTPUT);
}

void loop() {
  Serial.println("mati");
  digitalWrite(RELAY_PIN, LOW);  // Pompa NYALA
  delay(3000);
  Serial.println("nyala");
  digitalWrite(RELAY_PIN, HIGH); // Pompa MATI
  delay(3000);
}