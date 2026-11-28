// public/js/dashboard.js
// Shows who is logged in and lists their escrows.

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

const LAMPORTS_PER_SOL = 1_000_000_000;

function solFromLamports(lamports) {
  return (lamports / LAMPORTS_PER_SOL).toString() + ' SOL';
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
      empty.textContent = 'No escrows yet. Creating one comes in the next step.';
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