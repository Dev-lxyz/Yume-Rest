document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('apiKeysContainer')
  const createButton = document.getElementById('createApiKeyButton')
  const alertBox = document.getElementById('apiKeyAlert')

  if (!container || !createButton) return

  const API = '/api/auth/keys'

  function showAlert(message, type = 'error') {
    if (!alertBox) return

    alertBox.textContent = message
    alertBox.className = `auth-alert ${type}`
    alertBox.hidden = false
  }

  function hideAlert() {
    if (!alertBox) return

    alertBox.hidden = true
    alertBox.textContent = ''
  }

  async function request(endpoint, options = {}) {
    return Auth.request(
      endpoint.replace(API, '/keys'),
      options
    )
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char])
  }

  function renderKeys(keys) {
    if (!keys.length) {
      container.innerHTML = `
        <div class="api-key-empty">
          <p>No tienes API Keys personales.</p>
        </div>
      `
      return
    }

    container.innerHTML = keys.map(key => {
      const permissions = Array.isArray(key.permissions)
        ? key.permissions
        : []

      return `
        <article class="api-key-card" data-id="${escapeHTML(key.id)}">
          <div class="api-key-header">
            <div>
              <h3>${escapeHTML(key.name)}</h3>
              <span class="api-key-status ${key.active ? 'active' : 'inactive'}">
                ${key.active ? 'Activa' : 'Revocada'}
              </span>
            </div>
          </div>

          <div class="api-key-info">
            <p>
              <strong>Personalidad:</strong>
              ${escapeHTML(key.personality || 'default')}
            </p>

            <p>
              <strong>Permisos:</strong>
              ${permissions.length
                ? permissions.map(escapeHTML).join(', ')
                : 'Ninguno'}
            </p>

            <p>
              <strong>Creada:</strong>
              ${escapeHTML(key.created_at || 'Desconocido')}
            </p>

            <p>
              <strong>Último uso:</strong>
              ${escapeHTML(key.last_used_at || 'Nunca')}
            </p>
          </div>

          <div class="api-key-actions">
            <button type="button" data-action="edit" data-id="${escapeHTML(key.id)}">
              Editar
            </button>

            ${
              key.active
                ? `<button type="button" data-action="revoke" data-id="${escapeHTML(key.id)}">Revocar</button>`
                : `<button type="button" data-action="activate" data-id="${escapeHTML(key.id)}">Activar</button>`
            }

            <button type="button" data-action="delete" data-id="${escapeHTML(key.id)}">
              Eliminar
            </button>
          </div>
        </article>
      `
    }).join('')
  }

  async function loadKeys() {
    try {
      container.innerHTML = '<p>Cargando API Keys...</p>'

      const response = await request(API)

      if (!response.status) {
        throw new Error(response.message || 'No se pudieron cargar las API Keys')
      }

      renderKeys(response.personal || response.data?.personal || [])
    } catch (error) {
      container.innerHTML = ''
      showAlert(error.message)
    }
  }

  async function createKey() {
    const name = prompt('Nombre de la API Key:')

    if (name === null) return

    const personality = prompt(
      'Personalidad de la API Key:',
      'default'
    )

    if (personality === null) return

    const rawPermissions = prompt(
      'Permisos separados por coma:',
      'api:read'
    )

    if (rawPermissions === null) return

    const permissions = rawPermissions
      .split(',')
      .map(permission => permission.trim())
      .filter(Boolean)

    try {
      createButton.disabled = true
      hideAlert()

      const response = await request(API, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          personality: personality.trim() || 'default',
          permissions
        })
      })

      if (!response.status) {
        throw new Error(response.message || 'No se pudo crear la API Key')
      }

      const apiKey = response.apiKey || response.data

      if (apiKey?.key) {
        prompt(
          'Copia tu API Key. No podrás volver a verla:',
          apiKey.key
        )
      }

      showAlert('API Key creada correctamente', 'success')
      await loadKeys()
    } catch (error) {
      showAlert(error.message)
    } finally {
      createButton.disabled = false
    }
  }

  async function editKey(id) {
    try {
      const response = await request(`${API}/${id}`)

      if (!response.status) {
        throw new Error(response.message || 'No se pudo obtener la API Key')
      }

      const key = response.apiKey || response.data

      if (!key) return

      const name = prompt('Nuevo nombre:', key.name)

      if (name === null) return

      const personality = prompt(
        'Nueva personalidad:',
        key.personality || 'default'
      )

      if (personality === null) return

      const permissions = prompt(
        'Permisos separados por coma:',
        (key.permissions || []).join(',')
      )

      if (permissions === null) return

      const parsedPermissions = permissions
        .split(',')
        .map(permission => permission.trim())
        .filter(Boolean)

      const updated = await request(`${API}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          personality: personality.trim() || 'default',
          permissions: parsedPermissions
        })
      })

      if (!updated.status) {
        throw new Error(updated.message || 'No se pudo actualizar la API Key')
      }

      showAlert('API Key actualizada correctamente', 'success')
      await loadKeys()
    } catch (error) {
      showAlert(error.message)
    }
  }

  async function keyAction(id, action) {
    const messages = {
      revoke: '¿Seguro que quieres revocar esta API Key?',
      activate: '¿Quieres activar esta API Key?',
      delete: '¿Seguro que quieres eliminar esta API Key permanentemente?'
    }

    if (!confirm(messages[action])) return

    try {
      hideAlert()

      const options = action === 'delete'
        ? { method: 'DELETE' }
        : { method: 'POST' }

      const response = await request(
        `${API}/${id}${action === 'delete' ? '' : `/${action}`}`,
        options
      )

      if (!response.status) {
        throw new Error(response.message || 'No se pudo completar la operación')
      }

      showAlert(response.message || 'Operación completada', 'success')
      await loadKeys()
    } catch (error) {
      showAlert(error.message)
    }
  }

  createButton.addEventListener('click', createKey)

  container.addEventListener('click', event => {
    const button = event.target.closest('[data-action][data-id]')

    if (!button) return

    const { action, id } = button.dataset

    if (action === 'edit') {
      editKey(id)
    } else {
      keyAction(id, action)
    }
  })

  loadKeys()
})