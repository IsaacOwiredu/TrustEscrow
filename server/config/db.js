// server/config/db.js
// Connects the app to MongoDB using the link stored in .env

const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  // Fail early with a clear message if the setting is missing.
  if (!uri) {
    throw new Error('MONGODB_URI is missing. Add it to your .env file.');
  }

  await mongoose.connect(uri);
  console.log('MongoDB connected');
}

module.exports = connectDB;