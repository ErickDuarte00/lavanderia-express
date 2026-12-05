const DEFAULT_PROD_API = 'https://lavanderia-express-fmrs.onrender.com/api';

function resolverApiUrl() {
    const envUrl = (import.meta.env.PUBLIC_API_URL || '').trim();
    const isBrowser = typeof window !== 'undefined';
    const isLocalHost =
        isBrowser &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    // En producción (Vercel), jamás permitir que una variable con localhost rompa la app
    if (isBrowser && !isLocalHost) {
        if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
            return envUrl;
        }
        return DEFAULT_PROD_API;
    }

    return envUrl || 'http://localhost:4000/api';
}

async function request(endpoint, options = {}) {
    const API_URL = resolverApiUrl();
    const token = typeof window !== 'undefined' ? localStorage.getItem('le_admin_token') : null;

    const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
    };

    let response;
    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers,
        });
    } catch (networkError) {
        throw new Error('No se pudo conectar con el servidor. Verifica que el backend esté activo.');
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 && token && endpoint.startsWith('/admin') && endpoint !== '/admin/login') {
            localStorage.removeItem('le_admin_token');
        }
        throw new Error(data.message || `Error en la operación (${response.status})`);
    }

    return data;
}

export const api = {
    // Público
    getServicios: () => request('/catalogo/servicios'),
    getZonas: () => request('/catalogo/zonas'),
    getDisponibilidad: (fecha, tipo) => request(`/agenda/disponibilidad?fecha=${fecha}&tipo=${tipo}`),
    getFranjasActivas: () => request('/agenda/franjas-activas'),
    crearPedido: (payload) => request('/pedidos', { method: 'POST', body: JSON.stringify(payload) }),
    confirmarStripeSandbox: (numero_pedido, codigo_privado, aprobado) =>
        request(`/pedidos/${encodeURIComponent(numero_pedido)}/confirmar-sandbox`, {
            method: 'POST',
            body: JSON.stringify({ codigo_privado, aprobado }),
        }),
    consultarSeguimiento: (numero_pedido, codigo_privado) =>
        request('/seguimiento/consultar', {
            method: 'POST',
            body: JSON.stringify({ numero_pedido, codigo_privado }),
        }),

    // Administrativo
    loginAdmin: (correo, password) =>
        request('/admin/login', { method: 'POST', body: JSON.stringify({ correo, password }) }),
    getAdminPedidos: (estado = '') =>
        request(`/admin/pedidos${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`),
    getAdminPedidoHistorial: (id) => request(`/admin/pedidos/${id}/historial`),
    cambiarEstadoPedido: (id, nuevo_estado) =>
        request(`/admin/pedidos/${id}/estado`, {
            method: 'PATCH',
            body: JSON.stringify({ nuevo_estado }),
        }),
    getAdminServicios: () => request('/admin/servicios'),
    crearServicio: (payload) =>
        request('/admin/servicios', { method: 'POST', body: JSON.stringify(payload) }),
    actualizarServicio: (id, payload) =>
        request(`/admin/servicios/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    getHistorialTarifas: () => request('/admin/historial-tarifas'),
    getAdminFranjas: () => request('/admin/franjas'),
    crearFranja: (payload) =>
        request('/admin/franjas', { method: 'POST', body: JSON.stringify(payload) }),
    actualizarCapacidadFranja: (id, capacidad_maxima) =>
        request(`/admin/franjas/${id}/capacidad`, {
            method: 'PATCH',
            body: JSON.stringify({ capacidad_maxima }),
        }),
    eliminarFranja: (id) =>
        request(`/admin/franjas/${id}`, { method: 'DELETE' }),
    getAdminZonas: () => request('/admin/zonas'),
    toggleZona: (id, activa) =>
        request(`/admin/zonas/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activa }) }),
};
