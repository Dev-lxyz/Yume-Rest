
/* =====================================
   NEXU'S LIGHT — REGISTER
===================================== */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('registerForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const confirmPasswordInput = document.getElementById('confirmPassword');
  const registerButton = document.getElementById('registerButton');
  const alertBox = document.getElementById('registerAlert');

  if (
    !form ||
    !usernameInput ||
    !passwordInput ||
    !confirmPasswordInput ||
    !registerButton ||
    !alertBox
  ) return;

  if (Auth.redirectIfAuthenticated()) return;

  document.querySelectorAll('.register-password-toggle').forEach(button => {
    button.addEventListener('click', () => {
      const target = document.getElementById(button.dataset.target);

      if (target) Auth.togglePassword(target, button);
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    Auth.hideAlert(alertBox);

    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
      Auth.showAlert(alertBox, 'El nombre de usuario no tiene un formato válido.');
      return;
    }

    if (password.length < 8 || password.length > 128) {
      Auth.showAlert(alertBox, 'La contraseña debe tener entre 8 y 128 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      Auth.showAlert(alertBox, 'Las contraseñas no coinciden.');
      return;
    }

    Auth.setLoading(registerButton, true, 'Creando cuenta...');

    try {
      const result = await Auth.register(username, password);
      const apiKey = result.data?.apiKey?.key;

      if (!apiKey) {
        throw new Error('La cuenta se creó, pero no se recibió la API Key.');
      }

      form.innerHTML = `
        <div class="register-success">
          <h2>¡Bienvenido a Nexu's Light!</h2>
          <p>Tu cuenta fue creada correctamente.</p>

          <div class="register-key-box">
            <label>Tu primera API Key</label>
            <input
              type="text"
              id="generatedApiKey"
              readonly
              value="${apiKey.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"
            >
            <button type="button" id="copyApiKey">Copiar API Key</button>
          </div>

          <p>Guarda esta clave en un lugar seguro. No podrás volver a verla completa.</p>

          <button type="button" id="goToProfile">
            Ir a mi perfil
          </button>
        </div>
      `;

      document.getElementById('copyApiKey').addEventListener('click', async () => {
        const button = document.getElementById('copyApiKey');

        try {
          await navigator.clipboard.writeText(apiKey);
          button.textContent = '¡Copiada!';
        } catch {
          const input = document.getElementById('generatedApiKey');
          input.select();

          if (document.execCommand('copy')) {
            button.textContent = '¡Copiada!';
          } else {
            button.textContent = 'Copia manualmente';
          }
        }
      });

      document.getElementById('goToProfile').addEventListener('click', () => {
        window.location.replace('/auth/profile.html');
      });

    } catch (error) {
      Auth.showAlert(
        alertBox,
        error.message || 'No se pudo crear la cuenta.'
      );

      Auth.setLoading(registerButton, false);
    }
  });
});
