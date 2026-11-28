// public/js/auth.js
// Switches between login and register, and calls the backend.

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const message = document.getElementById('message');

function showMode(mode) {
  const isLogin = mode === 'login';
  loginForm.classList.toggle('hidden', !isLogin);
  registerForm.classList.toggle('hidden', isLogin);
  tabLogin.classList.toggle('active', isLogin);
  tabRegister.classList.toggle('active', !isLogin);
  message.classList.add('hidden');
}

// Show a message. textContent (not innerHTML) so nothing typed can run as code.
function showMessage(text, kind) {
  message.textContent = text;
  message.className = 'notice ' + (kind === 'ok' ? 'notice-ok' : 'notice-error');
}

function onSuccess(data) {
  API.saveSession(data.token, data.user);
  showMessage('Signed in as ' + data.user.name + '.', 'ok');
  // The dashboard page comes in the next step. For now we stay here.
}

async function submit(button, path, body) {
  button.disabled = true;
  try {
    const data = await API.request(path, { method: 'POST', body: JSON.stringify(body) });
    onSuccess(data);
  } catch (err) {
    showMessage(err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

tabLogin.addEventListener('click', () => showMode('login'));
tabRegister.addEventListener('click', () => showMode('register'));

document.getElementById('login-btn').addEventListener('click', (event) => {
  submit(event.currentTarget, '/api/auth/login', {
    email: document.getElementById('login-email').value,
    password: document.getElementById('login-password').value,
  });
});

document.getElementById('register-btn').addEventListener('click', (event) => {
  submit(event.currentTarget, '/api/auth/register', {
    name: document.getElementById('reg-name').value,
    email: document.getElementById('reg-email').value,
    password: document.getElementById('reg-password').value,
  });
});

// A link like auth.html?mode=register opens the register tab directly.
if (new URLSearchParams(window.location.search).get('mode') === 'register') {
  showMode('register');
}