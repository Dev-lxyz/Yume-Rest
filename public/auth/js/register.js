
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
  ) {
    return;
  }

  if (Auth.redirectIfAuthenticated()) return;

  // Mostrar u ocultar contraseñas.
  document.querySelectorAll('.register-password-toggle').forEach(button => {
    button.addEventListener('click', () => {
      const target = document.getElementById(button.dataset.target);

      if (target) {
        Auth.togglePassword(target, button);
      }
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();

    Auth.hideAlert(alertBox);

    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
      Auth.showAlert(
        alertBox,
        'El nombre de usuario no tiene un formato válido.'
      );
      return;
    }

    if (password.length < 8 || password.length > 128) {
      Auth.showAlert(
        alertBox,
        'La contraseña debe tener entre 8 y 128 caracteres.'
      );
      return;
    }

    if (password !== confirmPassword) {
      Auth.showAlert(
        alertBox,
        'Las contraseñas no coinciden.'
      );
      return;
    }

    Auth.setLoading(registerButton, true, 'Creando cuenta...');

    try {
      await Auth.register(username, password);

      Auth.showAlert(
        alertBox,
        'Cuenta creada correctamente. Redirigiendo al inicio de sesión...',
        'success'
      );

      form.reset();

      setTimeout(() => {
        window.location.replace('./login.html');
      }, 1200);

    } catch (error) {
      Auth.showAlert(
        alertBox,
        error.message || 'No se pudo crear la cuenta.'
      );

    } finally {
      Auth.setLoading(registerButton, false);
    }
  });
});
