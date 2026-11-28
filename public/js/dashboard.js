// public/js/dashboard.js
// Shows who is logged in, lists their escrows, and creates them on-chain.

const whoEl = document.getElementById('who');
const listEl = document.getElementById('escrow-list');
const messageEl = document.getElementById('message');

// No token means not logged in: send them to the login page.
if (!API.getToken()) {
  window.location.href = 'auth.html';
}

function showError(text) {
  messageEl.textContent = text;
  messageEl.className = 'notice notice-error';
}

function showNotice(element, text, kind) {
  element.replaceChildren();
  element.textContent = text;
  const classes = { ok: 'notice-ok', warn: 'notice-warn', error: 'notice-error' };
  element.className = 'notice ' + (classes[kind] || 'notice-error');
}

const LAMPORTS_PER_SOL = 1_000_000_000;

function solFromLamports(lamports) {
  return (lamports / LAMPORTS_PER_SOL).toString() + ' SOL';
}

// Handles the "Create on blockchain" button for one escrow.
async function onCreateOnChain(escrow, button, resultEl) {
  button.disabled = true;
  showNotice(resultEl, 'Waiting for you to approve in Phantom...', 'warn');

  try {
    const outcome = await Chain.createEscrow(escrow);

    resultEl.replaceChildren();
    resultEl.className = 'notice notice-ok';
    resultEl.append('Confirmed on Solana Devnet. On-chain status: ' + outcome.status + '. ');

    const link = document.createElement('a');
    link.href = CONFIG.EXPLORER_BASE + '/tx/' + encodeURIComponent(outcome.signature) +
      '?cluster=' + CONFIG.NETWORK;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View the transaction on Solana Explorer';
    resultEl.append(link);
    // The button stays disabled: this escrow now exists on-chain.
  } catch (err) {
    // Error 4001 means the user clicked "reject" in Phantom.
    const text = err && err.code === 4001
      ? 'You rejected the transaction in Phantom.'
      : (err.message || 'The transaction failed.');
    showNotice(resultEl, text, 'error');
    button.disabled = false;
  }
}

// Builds one escrow card. Only textContent is used, so stored text can never run as code.
function renderEscrow(escrow) {
  const card = document.createElement('div');
  card.className = 'card escrow-item';

  const top = document.createElement('div');
  top.className = 'row';

  const title = document.createElement('h3');
  title.textContent = escrow.title;

  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = escrow.cachedStatus;

  top.append(title, badge);

  const amount = document.createElement('div');
  amount.textContent = solFromLamports(escrow.amountLamports) + ' (Devnet test SOL)';

  const deadline = document.createElement('div');
  deadline.className = 'muted';
  deadline.textContent = 'Deadline: ' + new Date(escrow.deadline).toLocaleString();

  card.append(top, amount, deadline);

  if (escrow.cachedStatus === 'draft') {
    const button = document.createElement('button');
    button.className = 'btn';
    button.type = 'button';
    button.textContent = 'Create on blockchain';

    const result = document.createElement('div');
    result.className = 'notice hidden';

    button.addEventListener('click', () => onCreateOnChain(escrow, button, result));
    card.append(button, result);
  }

  return card;
}

async function load() {
  try {
    const me = await API.request('/api/auth/me');
    whoEl.textContent = me.user.name;

    const data = await API.request('/api/escrows');
    listEl.replaceChildren();

    if (data.escrows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'card muted';
      empty.textContent = 'No escrows yet. Click "New escrow" to create one.';
      listEl.append(empty);
      return;
    }
    data.escrows.forEach((escrow) => listEl.append(renderEscrow(escrow)));
  } catch (err) {
    // An expired or invalid login: clear it and go back to the login page.
    if (/token|login required|account not found/i.test(err.message)) {
      API.clearSession();
      window.location.href = 'auth.html';
      return;
    }
    showError(err.message);
  }
}

document.getElementById('logout-btn').addEventListener('click', () => {
  API.clearSession();
  window.location.href = 'auth.html';
});

load();