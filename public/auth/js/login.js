
/* =====================================
   NEXU'S LIGHT — LOGIN
===================================== */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('loginForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const loginButton = document.getElementById('loginButton');
  const toggleButton = document.getElementById('togglePassword');
  const alertBox = document.getElementById('loginAlert');

  if (!form || !usernameInput || !passwordInput || !loginButton || !alertBox) {
    return;
  }

  // Si ya existe una sesión, ir al perfil.
  if (Auth.redirectIfAuthenticated()) return;

  // Mostrar u ocultar contraseña.
  toggleButton?.addEventListener('click', () => {
    Auth.togglePassword(passwordInput, toggleButton);
  });

  // Iniciar sesión.
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    Auth.hideAlert(alertBox);

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (username.length < 3 || username.length > 30) {
      Auth.showAlert(
        alertBox,
        'El nombre de usuario debe tener entre 3 y 30 caracteres.'
      );
      return;
    }

    if (!password) {
      Auth.showAlert(alertBox, 'Ingresa tu contraseña.');
      return;
    }

    Auth.setLoading(loginButton, true, 'Iniciando sesión...');

    try {
      await Auth.login(username, password);

      Auth.showAlert(
        alertBox,
        'Inicio de sesión exitoso. Redirigiendo...',
        'success'
      );

      setTimeout(() => {
        window.location.replace('/auth/profile.html');
      }, 700);

    } catch (error) {
      Auth.showAlert(
        alertBox,
        error.message || 'No se pudo iniciar sesión.'
      );

    } finally {
      Auth.setLoading(loginButton, false);
    }
  });
});
