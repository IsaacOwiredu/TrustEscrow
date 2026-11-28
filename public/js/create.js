// public/js/create.js
// Sends the new agreement to our backend. Nothing here touches the blockchain yet.

const messageEl = document.getElementById('message');
const createBtn = document.getElementById('create-btn');

// No token means not logged in: send them to the login page.
if (!API.getToken()) {
  window.location.href = 'auth.html';
}

function showMessage(text, kind) {
  messageEl.textContent = text;
  messageEl.className = 'notice ' + (kind === 'ok' ? 'notice-ok' : 'notice-error');
}

async function createEscrow() {
  const deadlineValue = document.getElementById('deadline').value;
  if (!deadlineValue) {
    showMessage('Please choose a delivery deadline.', 'error');
    return;
  }

  const body = {
    title: document.getElementById('title').value,
    description: document.getElementById('description').value,
    terms: document.getElementById('terms').value,
    sellerWallet: document.getElementById('seller').value.trim(),
    amountSol: Number(document.getElementById('amount').value),
    // The date picker gives local time. Convert it to a standard time string.
    deadline: new Date(deadlineValue).toISOString(),
  };

  createBtn.disabled = true;
  try {
    await API.request('/api/escrows', { method: 'POST', body: JSON.stringify(body) });
    showMessage('Agreement saved. Taking you back to the dashboard...', 'ok');
    setTimeout(() => { window.location.href = 'dashboard.html'; }, 1200);
  } catch (err) {
    showMessage(err.message, 'error');
    createBtn.disabled = false;
  }
}

createBtn.addEventListener('click', createEscrow);