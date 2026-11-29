// server/server.js
// Entry point for the TrustEscrow backend.

// Load settings from the .env file into process.env
require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware: code that runs on every request before your routes.
app.use(cors());          // lets browsers call our API
app.use(express.json());  // lets us read JSON sent by the frontend

// Serve the website files (HTML, CSS, JS) from the public folder.
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check: a simple route to prove the server is alive.
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'TrustEscrow',
    network: 'Solana Devnet (test SOL only)',
    time: new Date().toISOString(),
  });
});

// Registration and login routes.
app.use('/api/auth', require('./routes/auth'));
app.use('/api/escrows', require('./routes/escrows'));

// If no route matched, answer with a clear 404 instead of hanging.
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Last-resort error handler: stops crashes from leaking internal details.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Connect to the database first, then start accepting visitors.
async function start() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is missing in .env');
    }
    await connectDB();
    app.listen(PORT, () => {
      console.log(`TrustEscrow server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

start();