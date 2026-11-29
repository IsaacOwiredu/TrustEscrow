// server/routes/escrows.js
// Create and read escrow agreements, and sync their status from the blockchain.
// The server only READS the blockchain. It holds no keys and cannot move funds.
const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { Connection, PublicKey, clusterApiUrl } = require('@solana/web3.js');
const Escrow = require('../models/Escrow');
const User = require('../models/User');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth); // every escrow route needs a login

const LAMPORTS_PER_SOL = 1_000_000_000;
const MAX_SOL = 100; // sanity cap for the Devnet prototype

// A Solana address is 32 to 44 characters from the base58 alphabet.
const WALLET_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,100}$/;

// The deployed program and the network the server reads from (read-only).
const PROGRAM_ID = new PublicKey(
  process.env.PROGRAM_ID || '3qf8eDzfRMDUtmV3y6XMhUhefkJw3qVvkQrmuKpwiVcy'
);
const connection = new Connection(process.env.SOLANA_RPC || clusterApiUrl('devnet'), 'confirmed');
const STATUS_NAMES = [
  'created', 'accepted', 'funded', 'delivered',
  'released', 'disputed', 'resolved', 'refunded',
];

// A unique number that fits the contract's u64 and JavaScript's safe integers.
function newEscrowId() {
  return String(Date.now()) + String(Math.floor(100 + Math.random() * 900));
}

const createRules = [
  body('title').isString().trim().isLength({ min: 3, max: 120 })
    .withMessage('Title must be 3 to 120 characters'),
  body('description').isString().trim().isLength({ min: 10, max: 2000 })
    .withMessage('Description must be 10 to 2000 characters'),
  body('terms').optional().isString().trim().isLength({ max: 2000 })
    .withMessage('Terms must be at most 2000 characters'),
  body('sellerWallet').isString().trim().matches(WALLET_PATTERN)
    .withMessage('Seller wallet is not a valid Solana address'),
  body('amountSol').isFloat({ gt: 0, max: MAX_SOL })
    .withMessage('Amount must be more than 0 and at most ' + MAX_SOL + ' SOL'),
  body('deadline').isISO8601()
    .withMessage('Deadline must be a valid date'),
];

// POST /api/escrows  (buyer creates an agreement)
router.post('/', createRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Please check your details',
      details: errors.array().map((e) => e.msg),
    });
  }

  const buyer = await User.findById(req.userId);
  if (!buyer || !buyer.walletAddress) {
    return res.status(400).json({ error: 'Save your wallet address before creating an escrow' });
  }

  const { title, description, terms, sellerWallet, amountSol, deadline } = req.body;

  if (sellerWallet === buyer.walletAddress) {
    return res.status(400).json({ error: 'Buyer and seller must be different wallets' });
  }
  if (new Date(deadline).getTime() <= Date.now()) {
    return res.status(400).json({ error: 'Deadline must be in the future' });
  }

  const escrow = await Escrow.create({
    escrowId: newEscrowId(),
    buyerUser: buyer.id,
    buyerWallet: buyer.walletAddress,
    sellerWallet,
    title,
    description,
    terms: terms || '',
    amountLamports: Math.round(Number(amountSol) * LAMPORTS_PER_SOL),
    deadline,
  });

  res.status(201).json({ escrow });
});

// GET /api/escrows  (agreements where I am the buyer or the seller)
router.get('/', async (req, res) => {
  const me = await User.findById(req.userId);
  if (!me) return res.status(401).json({ error: 'Account not found' });

  const filters = [{ buyerUser: me.id }];
  if (me.walletAddress) filters.push({ sellerWallet: me.walletAddress });

  const escrows = await Escrow.find({ $or: filters }).sort({ createdAt: -1 });
  res.json({ escrows });
});

// POST /api/escrows/:id/sync
// The server reads the escrow from the blockchain itself and updates our saved copy.
// It never trusts the browser about status.
router.post(
  '/:id/sync',
  param('id').isMongoId(),
  body('signature').optional().isString().matches(SIGNATURE_PATTERN),
  async (req, res) => {
    if (!validationResult(req).isEmpty()) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    const me = await User.findById(req.userId);
    const escrow = await Escrow.findById(req.params.id);

    const isBuyer = escrow && me && String(escrow.buyerUser) === me.id;
    const isSeller = escrow && me && me.walletAddress && escrow.sellerWallet === me.walletAddress;
    if (!isBuyer && !isSeller) {
      return res.status(404).json({ error: 'Escrow not found' });
    }

    // Work out where this escrow lives on the blockchain (same recipe as the contract).
    const idBytes = Buffer.alloc(8);
    idBytes.writeBigUInt64LE(BigInt(escrow.escrowId));
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from('escrow'), new PublicKey(escrow.buyerWallet).toBuffer(), idBytes],
      PROGRAM_ID
    );

    let info;
    try {
      info = await connection.getAccountInfo(address, 'confirmed');
    } catch {
      return res.status(502).json({ error: 'Could not reach Solana right now. Try again.' });
    }

    if (!info) {
      return res.status(409).json({ error: 'This escrow is not on the blockchain yet' });
    }
    if (!info.owner.equals(PROGRAM_ID) || info.data.length < 130) {
      return res.status(502).json({ error: 'The blockchain account is not a TrustEscrow escrow' });
    }

    const status = STATUS_NAMES[info.data[128]];
    if (!status) {
      return res.status(502).json({ error: 'Unknown status on the blockchain' });
    }

    escrow.cachedStatus = status;
    escrow.pda = address.toBase58();

    // Keep the transaction signature only if Solana confirms it without an error.
    // (It is for the Explorer link. The status above is what we trust.)
    const { signature } = req.body;
    if (signature && !escrow.txSignatures.includes(signature)) {
      try {
        const result = await connection.getSignatureStatuses([signature], {
          searchTransactionHistory: true,
        });
        const found = result.value[0];
        if (found && !found.err) escrow.txSignatures.push(signature);
      } catch {
        // If this check fails, we simply do not store the signature.
      }
    }

    await escrow.save();
    res.json({ escrow });
  }
);

// GET /api/escrows/:id  (one agreement, only for its two parties)
router.get('/:id', param('id').isMongoId(), async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    return res.status(400).json({ error: 'Invalid escrow id' });
  }

  const me = await User.findById(req.userId);
  const escrow = await Escrow.findById(req.params.id);

  const isBuyer = escrow && me && String(escrow.buyerUser) === me.id;
  const isSeller = escrow && me && me.walletAddress && escrow.sellerWallet === me.walletAddress;

  // Same answer for "does not exist" and "not yours", so ids cannot be probed.
  if (!isBuyer && !isSeller) {
    return res.status(404).json({ error: 'Escrow not found' });
  }
  res.json({ escrow });
});

module.exports = router;