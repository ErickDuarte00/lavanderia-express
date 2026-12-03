import React, { useState, useEffect } from 'react';

interface SeguimientoData {
  pedido: {
    id: string;
    codigo_seguimiento: string;
    cliente_nombre: string;
    fecha_recoleccion: string;
    franja_recoleccion: string;
    fecha_entrega: string | null;
    franja_entrega: string | null;
    estado: string;
    total: string | number;
    creado_en: string;
  };
  items: Array<{
    nombre_servicio: string;
    cantidad: number;
    subtotal: number;
  }>;
  historial: Array<{
    estado: string;
    descripcion: string;
    creado_en: string;
  }>;
  pago: {
    estado: string;
    monto: number;
  } | null;
}

const ESTADOS_MAP: Record<string, { label: string; step: number; color: string }> = {
  recibido: { label: 'Pedido Recibido', step: 1, color: '#0284c7' },
  recolectado: { label: 'Prendas Recolectadas', step: 2, color: '#0284c7' },
  en_lavado: { label: 'En Lavado / Desmanchado', step: 3, color: '#0284c7' },
  planchado_listo: { label: 'Planchado y Empacado', step: 4, color: '#0284c7' },
  en_camino: { label: 'En Camino a tu Domicilio', step: 5, color: '#0284c7' },
  entregado: { label: 'Entregado con Éxito', step: 6, color: '#16a34a' },
  cancelado: { label: 'Cancelado', step: 0, color: '#dc2626' }
};

export default function RastrearPedido() {
  const [codigo, setCodigo] = useState('');
  const [data, setData] = useState<SeguimientoData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajePago, setMensajePago] = useState<string | null>(null);

  const apiUrl = (import.meta as any).env?.PUBLIC_API_URL || 'http://localhost:4000/api';

  useEffect(() => {
    // Leer query params de la URL si viene de redirección Stripe
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('codigo');
    const pagoParam = params.get('pago');

    if (pagoParam === 'exito') {
      setMensajePago('¡Tu pago con tarjeta en Stripe ha sido procesado exitosamente!');
    } else if (pagoParam === 'cancelado') {
      setMensajePago('El pago en Stripe no fue completado. Puedes reintentarlo o pagar al recibir.');
    }

    if (codeParam) {
      setCodigo(codeParam);
      consultar(codeParam);
    }
  }, []);

  const consultar = async (codeToSearch: string) => {
    if (!codeToSearch.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${apiUrl}/seguimiento/${encodeURIComponent(codeToSearch.trim())}`);
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Código no encontrado');
      }
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message || 'Error al consultar pedido');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleBuscar = (e: React.FormEvent) => {
    e.preventDefault();
    consultar(codigo);
  };

  const estadoInfo = data?.pedido ? ESTADOS_MAP[data.pedido.estado] || { label: data.pedido.estado, step: 1, color: '#0284c7' } : null;

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto' }}>
      {mensajePago && (
        <div style={{ background: '#dcfce7', color: '#166534', padding: '1rem', borderRadius: '0.5rem', marginBottom: '1.5rem', fontWeight: 600 }}>
          {mensajePago}
        </div>
      )}

      {/* Buscador de Código */}
      <form onSubmit={handleBuscar} style={{ display: 'flex', gap: '0.5rem', marginBottom: '2rem' }}>
        <input
          type="text"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          placeholder="Ingresa tu código (Ej: LAV-123456)"
          style={{ flex: 1, padding: '0.85rem 1rem', border: '2px solid #cbd5e1', borderRadius: '0.5rem', fontSize: '1rem', fontWeight: 600 }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{ background: '#0284c7', color: '#fff', border: 'none', padding: '0 1.5rem', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer' }}
        >
          {loading ? 'Consultando...' : 'Rastrear'}
        </button>
      </form>

      {error && (
        <div style={{ background: '#fee2e2', color: '#991b1b', padding: '1rem', borderRadius: '0.5rem', textAlign: 'center' }}>
          {error}
        </div>
      )}

      {/* Resultados de Seguimiento */}
      {data && data.pedido && (
        <div style={{ background: '#fff', padding: '2rem', borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '1.25rem' }}>
            <div>
              <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Código de rastreo:</span>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>{data.pedido.codigo_seguimiento}</h2>
              <p style={{ fontSize: '0.9rem', color: '#475569' }}>Cliente: {data.pedido.cliente_nombre}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  display: 'inline-block',
                  background: estadoInfo?.color ? `${estadoInfo.color}15` : '#e0f2fe',
                  color: estadoInfo?.color || '#0284c7',
                  padding: '0.35rem 0.85rem',
                  borderRadius: '9999px',
                  fontWeight: 700,
                  fontSize: '0.85rem'
                }}
              >
                {estadoInfo?.label}
              </span>
              <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.35rem' }}>
                Pago: {data.pago?.estado === 'completado' ? '✅ Pagado con Stripe' : '⏳ Pendiente / En Efectivo'}
              </div>
            </div>
          </div>

          {/* Timeline de Historial */}
          <div style={{ marginTop: '1.5rem' }}>
            <h4 style={{ fontWeight: 700, marginBottom: '1rem', fontSize: '1rem' }}>Trazabilidad del Servicio</h4>
            <div style={{ position: 'relative', borderLeft: '2px solid #e2e8f0', marginLeft: '0.75rem', paddingLeft: '1.25rem' }}>
              {data.historial.map((h, i) => (
                <div key={i} style={{ marginBottom: '1.25rem', position: 'relative' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '-1.65rem',
                      top: '0.2rem',
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      background: '#0284c7',
                      border: '2px solid #fff'
                    }}
                  />
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{h.descripcion}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {new Date(h.creado_en).toLocaleString('es-MX')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resumen de Prendas */}
          <div style={{ marginTop: '1rem', borderTop: '1px solid #f1f5f9', paddingTop: '1rem' }}>
            <h4 style={{ fontWeight: 700, marginBottom: '0.5rem', fontSize: '0.95rem' }}>Detalle de Prendas</h4>
            {data.items.map((it, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', padding: '0.25rem 0' }}>
                <span>{it.cantidad}x {it.nombre_servicio}</span>
                <span style={{ fontWeight: 600 }}>${Number(it.subtotal).toFixed(2)}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #e2e8f0', fontWeight: 800 }}>
              <span>Total:</span>
              <span style={{ color: '#0284c7' }}>${Number(data.pedido.total).toFixed(2)} MXN</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
