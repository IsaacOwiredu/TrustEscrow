// server/routes/auth.js
// Registration, login, and "who am I" routes.
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// Makes the login token (a "wristband") that expires after 2 hours.
function signToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '2h' });
}

// Only send the safe fields back to the browser, never the password hash.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    walletAddress: user.walletAddress,
  };
}

const registerRules = [
  body('name').isString().trim().isLength({ min: 2, max: 80 })
    .withMessage('Name must be 2 to 80 characters'),
  body('email').isEmail().normalizeEmail()
    .withMessage('Enter a valid email'),
  body('password').isString().isLength({ min: 8, max: 100 })
    .withMessage('Password must be 8 to 100 characters'),
];

const loginRules = [
  body('email').isEmail().normalizeEmail(),
  body('password').isString().notEmpty(),
];

// POST /api/auth/register
router.post('/register', registerRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Please check your details',
      details: errors.array().map((e) => e.msg),
    });
  }

  const { name, email, password } = req.body;

  if (await User.findOne({ email })) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash });

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login
router.post('/login', loginRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Enter your email and password' });
  }

  const { email, password } = req.body;
  const user = await User.findOne({ email });
  const ok = user && (await bcrypt.compare(password, user.passwordHash));

  // Same message for "no such email" and "wrong password",
  // so attackers cannot find out which emails are registered.
  if (!ok) {
    return res.status(401).json({ error: 'Incorrect email or password' });
  }

  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me  (needs a valid token)
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) {
    return res.status(401).json({ error: 'Account not found' });
  }
  res.json({ user: publicUser(user) });
});
// PUT /api/auth/wallet  (save the wallet address shown in Phantom)
router.put(
  '/wallet',
  requireAuth,
  body('walletAddress').isString().trim().matches(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
    .withMessage('Not a valid Solana address'),
  async (req, res) => {
    if (!validationResult(req).isEmpty()) {
      return res.status(400).json({ error: 'Not a valid Solana address' });
    }
    const user = await User.findByIdAndUpdate(
      req.userId,
      { walletAddress: req.body.walletAddress },
      { new: true }
    );
    if (!user) return res.status(401).json({ error: 'Account not found' });
    res.json({ user: publicUser(user) });
  }
);
module.exports = router;