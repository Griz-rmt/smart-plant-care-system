const express = require('express');
const path = require('path');
const askGeminiHandler = require('./api/ask-gemini');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// Mount Gemini serverless function handler
app.all('/api/ask-gemini', askGeminiHandler);

// Serve static frontend assets explicitly without exposing server/config source files
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/index.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/script.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'script.js'));
});

app.get('/style.css', (req, res) => {
  res.sendFile(path.join(__dirname, 'style.css'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`TerraSense IoT server listening on http://0.0.0.0:${PORT}`);
});
