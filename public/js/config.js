// public/js/config.js
// Settings the browser needs. None of these are secrets.

const CONFIG = {
  // Your deployed escrow program on Solana Devnet (the same address as on Explorer).
  PROGRAM_ID: '3qf8eDzfRMDUtmV3y6XMhUhefkJw3qVvkQrmuKpwiVcy',
  NETWORK: 'devnet',
  EXPLORER_BASE: 'https://explorer.solana.com',

  // PLACEHOLDER arbiter so the three roles are different addresses.
  // It is only an address here; it never signs in this step.
  // Replace it with a real arbiter wallet before building dispute resolution.
  ARBITER_WALLET: '3qf8eDzfRMDUtmV3y6XMhUhefkJw3qVvkQrmuKpwiVcy',
};