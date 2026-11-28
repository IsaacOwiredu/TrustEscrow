// public/js/wallet.js
// Connects the Phantom wallet and saves its PUBLIC address to our account.
// We never ask for, see, or store a seed phrase or private key.

const walletStatus = document.getElementById('wallet-status');
const walletBtn = document.getElementById('wallet-btn');
const walletMessage = document.getElementById('wallet-message');

// Phantom puts its helper object on the page. Returns null if it is not installed.
function getPhantom() {
  const provider = window.phantom && window.phantom.solana;
  if (provider && provider.isPhantom) return provider;
  return null;
}

function showWalletMessage(text, kind) {
  walletMessage.textContent = text;
  walletMessage.className = 'notice ' + (kind === 'ok' ? 'notice-ok' : 'notice-error');
}

function showConnected(address) {
  walletStatus.textContent = 'Connected: ' + address;
  walletBtn.textContent = 'Reconnect wallet';
  showBalance(address);
}

// Reads the balance from Solana Devnet (read-only, no money moves).
async function showBalance(address) {
  const balanceEl = document.getElementById('wallet-balance');
  try {
    const connection = new solanaWeb3.Connection(
      solanaWeb3.clusterApiUrl(CONFIG.NETWORK),
      'confirmed'
    );
    const lamports = await connection.getBalance(new solanaWeb3.PublicKey(address));
    balanceEl.textContent =
      'Devnet balance: ' + (lamports / solanaWeb3.LAMPORTS_PER_SOL) + ' SOL (test SOL)';
  } catch (err) {
    balanceEl.textContent = 'Could not read the balance right now.';
  }
}

async function connectWallet() {
  const phantom = getPhantom();
  if (!phantom) {
    showWalletMessage('Phantom was not found. Install the Phantom extension, then refresh this page.', 'error');
    return;
  }

  walletBtn.disabled = true;
  try {
    // Phantom opens its own popup. The user approves or rejects there.
    const result = await phantom.connect();
    const address = result.publicKey.toString();

    // Save the public address to our account (a label for the app, not proof of ownership).
    await API.request('/api/auth/wallet', {
      method: 'PUT',
      body: JSON.stringify({ walletAddress: address }),
    });

    showConnected(address);
    showWalletMessage('Wallet connected and saved.', 'ok');
  } catch (err) {
    // Error 4001 means the user clicked "reject" in Phantom.
    if (err && err.code === 4001) {
      showWalletMessage('You rejected the connection in Phantom.', 'error');
    } else {
      showWalletMessage(err.message || 'Could not connect the wallet.', 'error');
    }
  } finally {
    walletBtn.disabled = false;
  }
}

// Show the wallet saved on the account, if any.
async function showSavedWallet() {
  try {
    const me = await API.request('/api/auth/me');
    if (me.user.walletAddress) showConnected(me.user.walletAddress);
  } catch {
    // dashboard.js handles login problems, so stay quiet here
  }
}

walletBtn.addEventListener('click', connectWallet);
showSavedWallet();
