import React, { useState, useEffect } from 'react';

interface PedidoAdmin {
  id: string;
  codigo_seguimiento: string;
  cliente_nombre: string;
  cliente_telefono: string;
  cliente_email: string;
  direccion_recoleccion: string;
  fecha_recoleccion: string;
  franja_recoleccion: string;
  estado: string;
  total: number;
  estado_pago: string;
  creado_en: string;
}

const ESTADOS = [
  'recibido',
  'recolectado',
  'en_lavado',
  'planchado_listo',
  'en_camino',
  'entregado',
  'cancelado'
];

export default function PanelAdmin() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pedidos, setPedidos] = useState<PedidoAdmin[]>([]);
  const [estadisticas, setEstadisticas] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const apiUrl = (import.meta as any).env?.PUBLIC_API_URL || 'http://localhost:4000/api';

  useEffect(() => {
    const savedToken = localStorage.getItem('lavanderia_admin_token');
    if (savedToken) {
      setToken(savedToken);
      cargarDatos(savedToken);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${apiUrl}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      if (!res.ok) {
        throw new Error('Credenciales incorrectas');
      }

      const { token: receivedToken } = await res.json();
      localStorage.setItem('lavanderia_admin_token', receivedToken);
      setToken(receivedToken);
      cargarDatos(receivedToken);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('lavanderia_admin_token');
    setToken(null);
    setPedidos([]);
  };

  const cargarDatos = async (authJwt: string) => {
    try {
      const headers = { Authorization: `Bearer ${authJwt}` };

      const [resPedidos, resStats] = await Promise.all([
        fetch(`${apiUrl}/admin/pedidos`, { headers }),
        fetch(`${apiUrl}/admin/estadisticas`, { headers })
      ]);

      if (resPedidos.ok) {
        setPedidos(await resPedidos.json());
      }
      if (resStats.ok) {
        setEstadisticas(await resStats.json());
      }
    } catch (err) {
      console.error('Error al cargar datos administrativos', err);
    }
  };

  const actualizarEstado = async (id: string, nuevoEstado: string) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiUrl}/admin/pedidos/${id}/estado`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          estado: nuevoEstado,
          descripcion: `Operador actualizó el pedido a: ${nuevoEstado}`
        })
      });

      if (res.ok) {
        setPedidos((prev) =>
          prev.map((p) => (p.id === id ? { ...p, estado: nuevoEstado } : p))
        );
      }
    } catch (err) {
      alert('No se pudo actualizar el estado');
    }
  };

  if (!token) {
    return (
      <div style={{ maxWidth: '400px', margin: '4rem auto', background: '#fff', padding: '2rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1rem', textAlign: 'center' }}>
          Acceso Administrativo
        </h2>
        {error && (
          <div style={{ background: '#fee2e2', color: '#991b1b', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>Correo Electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@lavanderiaexpress.com"
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>Contraseña</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            style={{ background: '#0284c7', color: '#fff', padding: '0.75rem', border: 'none', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {loading ? 'Ingresando...' : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Panel de Control y Pedidos</h2>
        <button
          onClick={handleLogout}
          style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '0.5rem 1rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 600 }}
        >
          Cerrar Sesión
        </button>
      </div>

      {/* Tarjetas de Métricas */}
      {estadisticas && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Pedidos Totales</span>
            <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{estadisticas.totalPedidos}</div>
          </div>
          <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Pedidos en Proceso</span>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0284c7' }}>{estadisticas.pedidosActivos}</div>
          </div>
          <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Ingresos Pagados (Stripe)</span>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#16a34a' }}>
              ${Number(estadisticas.ingresosTotales).toFixed(2)} MXN
            </div>
          </div>
        </div>
      )}

      {/* Tabla de Pedidos */}
      <div style={{ background: '#fff', borderRadius: '0.75rem', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '0.85rem' }}>Código</th>
              <th style={{ padding: '0.85rem' }}>Cliente</th>
              <th style={{ padding: '0.85rem' }}>Fecha Recolección</th>
              <th style={{ padding: '0.85rem' }}>Total</th>
              <th style={{ padding: '0.85rem' }}>Pago</th>
              <th style={{ padding: '0.85rem' }}>Estado Actual</th>
              <th style={{ padding: '0.85rem' }}>Cambiar Estado</th>
            </tr>
          </thead>
          <tbody>
            {pedidos.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '0.85rem', fontWeight: 700 }}>{p.codigo_seguimiento}</td>
                <td style={{ padding: '0.85rem' }}>
                  <div>{p.cliente_nombre}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{p.cliente_telefono}</div>
                </td>
                <td style={{ padding: '0.85rem' }}>
                  {new Date(p.fecha_recoleccion).toLocaleDateString('es-MX')} ({p.franja_recoleccion})
                </td>
                <td style={{ padding: '0.85rem', fontWeight: 700 }}>${Number(p.total).toFixed(2)}</td>
                <td style={{ padding: '0.85rem' }}>
                  <span
                    style={{
                      padding: '0.2rem 0.5rem',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      background: p.estado_pago === 'completado' ? '#dcfce7' : '#fef3c7',
                      color: p.estado_pago === 'completado' ? '#166534' : '#b45309'
                    }}
                  >
                    {p.estado_pago}
                  </span>
                </td>
                <td style={{ padding: '0.85rem', fontWeight: 600 }}>{p.estado}</td>
                <td style={{ padding: '0.85rem' }}>
                  <select
                    value={p.estado}
                    onChange={(e) => actualizarEstado(p.id, e.target.value)}
                    style={{ padding: '0.4rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  >
                    {ESTADOS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
