// server/models/User.js
// Describes what a user looks like in MongoDB.
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // We store only a scrambled version of the password, never the password itself.
    passwordHash: { type: String, required: true },
    walletAddress: { type: String, default: null, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);