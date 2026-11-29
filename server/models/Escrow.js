// server/models/Escrow.js
// The off-chain details of an escrow agreement.
// The money itself and the real status live in the Solana contract.
const mongoose = require('mongoose');

const escrowSchema = new mongoose.Schema(
  {
    // Same number we later send to the contract as escrow_id.
    escrowId: { type: String, required: true, unique: true },
    buyerUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    buyerWallet: { type: String, required: true },
    sellerWallet: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    terms: { type: String, default: '', trim: true, maxlength: 2000 },
    amountLamports: { type: Number, required: true, min: 1 },
    deadline: { type: Date, required: true },
    // Copy for display only. Refreshed from the blockchain in a later step.
    cachedStatus: { type: String, default: 'draft' },
    // Filled in after the transaction is verified on-chain (later step).
    pda: { type: String, default: null },
    txSignatures: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Escrow', escrowSchema);