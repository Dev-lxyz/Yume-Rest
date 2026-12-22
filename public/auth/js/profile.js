
/* =====================================
   NEXU'S LIGHT — PROFILE
===================================== */

document.addEventListener('DOMContentLoaded', () => {
  if (!Auth.requireAuth()) return;

  const alertBox = document.getElementById('profileAlert');
  const logoutButton = document.getElementById('logoutButton');

  const passwordForm = document.getElementById('passwordForm');
  const passwordButton = document.getElementById('passwordButton');

  const currentPassword = document.getElementById('currentPassword');
  const newPassword = document.getElementById('newPassword');
  const confirmNewPassword = document.getElementById('confirmNewPassword');

  // Cargar información del usuario.
  async function loadProfile() {
    try {
      const response = await Auth.getMe();
      const user = response.user;

      if (!user) {
        throw new Error('No se encontraron los datos de usuario.');
      }

      document.getElementById('profileUsername').textContent = user.username || 'Usuario';
      document.getElementById('profileAvatar').textContent =
        (user.username || 'N').charAt(0).toUpperCase();

      document.getElementById('profileRole').textContent = user.role || 'user';
      document.getElementById('profileId').textContent = user.id || '—';

      document.getElementById('profileCreatedAt').textContent =
        user.created_at
          ? new Date(user.created_at).toLocaleDateString('es-PE')
          : '—';

      document.getElementById('profileStatus').textContent =
        user.active === 1 || user.active === true
          ? 'Activo'
          : 'Inactivo';

    } catch (error) {
      Auth.showAlert(
        alertBox,
        error.message || 'No se pudo cargar el perfil.'
      );

      if (
        error.message?.toLowerCase().includes('sesión') ||
        error.message?.toLowerCase().includes('token')
      ) {
        Auth.clearToken();
        setTimeout(() => {
          window.location.replace('./login.html');
        }, 1000);
      }
    }
  }

  // Cerrar sesión.
  logoutButton?.addEventListener('click', async () => {
    logoutButton.disabled = true;

    try {
      await Auth.logout();
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }

    window.location.replace('./login.html');
  });

  // Cambiar contraseña.
  passwordForm?.addEventListener('submit', async event => {
    event.preventDefault();

    Auth.hideAlert(alertBox);

    const current = currentPassword.value;
    const next = newPassword.value;
    const confirmation = confirmNewPassword.value;

    if (next.length < 8 || next.length > 128) {
      Auth.showAlert(
        alertBox,
        'La nueva contraseña debe tener entre 8 y 128 caracteres.'
      );
      return;
    }

    if (next !== confirmation) {
      Auth.showAlert(
        alertBox,
        'Las nuevas contraseñas no coinciden.'
      );
      return;
    }

    if (current === next) {
      Auth.showAlert(
        alertBox,
        'La nueva contraseña debe ser diferente a la actual.'
      );
      return;
    }

    Auth.setLoading(passwordButton, true, 'Actualizando...');

    try {
      await Auth.request('/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: current,
          newPassword: next
        })
      });

      Auth.clearToken();
      passwordForm.reset();

      Auth.showAlert(
        alertBox,
        'Contraseña actualizada. Inicia sesión nuevamente.',
        'success'
      );

      setTimeout(() => {
        window.location.replace('./login.html');
      }, 1500);

    } catch (error) {
      Auth.showAlert(
        alertBox,
        error.message || 'No se pudo actualizar la contraseña.'
      );

    } finally {
      Auth.setLoading(passwordButton, false);
    }
  });

  loadProfile();
});
