import React, { useState, useEffect } from 'react';

interface Servicio {
  id: string;
  nombre: string;
  descripcion: string;
  categoria: string;
  precio_unitario: string | number;
  unidad_medida: string;
}

interface ItemPedido {
  servicio_id: string;
  nombre_servicio: string;
  precio_unitario: number;
  cantidad: number;
  instrucciones_especiales?: string;
}

const SERVICIOS_DEFAULT: Servicio[] = [
  { id: '1', nombre: 'Lavado por Kilo (Ropa General)', descripcion: 'Lavado, secado y doblado ordenado.', categoria: 'lavado_kilo', precio_unitario: 35.0, unidad_medida: 'kg' },
  { id: '2', nombre: 'Tintorería - Traje Completo', descripcion: 'Tratamiento en seco y planchado.', categoria: 'tintoreria', precio_unitario: 180.0, unidad_medida: 'pieza' },
  { id: '3', nombre: 'Planchado Docena', descripcion: 'Planchado profesional al vapor.', categoria: 'planchado', precio_unitario: 150.0, unidad_medida: 'docena' },
  { id: '4', nombre: 'Edredón Matrimonial / King', descripcion: 'Sanitizado y lavado especial.', categoria: 'especial', precio_unitario: 250.0, unidad_medida: 'pieza' },
  { id: '5', nombre: 'Limpieza de Tenis / Sneakers', descripcion: 'Lavado a detalle exterior e interior.', categoria: 'calzado', precio_unitario: 160.0, unidad_medida: 'par' }
];

export default function FormularioPedido() {
  const [servicios, setServicios] = useState<Servicio[]>(SERVICIOS_DEFAULT);
  const [items, setItems] = useState<ItemPedido[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Datos del cliente y agendamiento
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [referencia, setReferencia] = useState('');
  const [fechaRecoleccion, setFechaRecoleccion] = useState('');
  const [franja, setFranja] = useState('09:00 - 12:00');
  const [notas, setNotas] = useState('');

  const apiUrl = (import.meta as any).env?.PUBLIC_API_URL || 'http://localhost:4000/api';

  useEffect(() => {
    fetch(`${apiUrl}/catalogo`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setServicios(data);
      })
      .catch(() => {
        console.log('Utilizando catálogo local de respaldo.');
      });
  }, [apiUrl]);

  const agregarItem = (srv: Servicio) => {
    setItems((prev) => {
      const existe = prev.find((it) => it.servicio_id === srv.id);
      if (existe) {
        return prev.map((it) =>
          it.servicio_id === srv.id ? { ...it, cantidad: it.cantidad + 1 } : it
        );
      }
      return [
        ...prev,
        {
          servicio_id: srv.id,
          nombre_servicio: srv.nombre,
          precio_unitario: Number(srv.precio_unitario),
          cantidad: 1
        }
      ];
    });
  };

  const modificarCantidad = (servicio_id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((it) => {
          if (it.servicio_id === servicio_id) {
            const nuevaCant = it.cantidad + delta;
            return nuevaCant > 0 ? { ...it, cantidad: nuevaCant } : null;
          }
          return it;
        })
        .filter(Boolean) as ItemPedido[]
    );
  };

  const totalCalculado = items.reduce(
    (acc, it) => acc + it.precio_unitario * it.cantidad,
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Por favor selecciona al menos un servicio para tu pedido.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Crear el pedido
      const resPedido = await fetch(`${apiUrl}/pedidos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_nombre: nombre,
          cliente_telefono: telefono,
          cliente_email: email,
          direccion_recoleccion: direccion,
          referencia_direccion: referencia,
          fecha_recoleccion: fechaRecoleccion,
          franja_recoleccion: franja,
          notas,
          items
        })
      });

      if (!resPedido.ok) {
        const errData = await resPedido.json();
        throw new Error(errData.error || 'Error al procesar el pedido.');
      }

      const { pedido } = await resPedido.json();

      // 2. Iniciar sesión de Stripe Checkout
      const resStripe = await fetch(`${apiUrl}/pagos/crear-checkout-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedido_id: pedido.id })
      });

      if (resStripe.ok) {
        const { url } = await resStripe.json();
        if (url) {
          window.location.href = url; // Redirigir directamente a Stripe
          return;
        }
      }

      // Si no hay Stripe configurado o falla, redirigir a seguimiento directamente
      window.location.href = `/seguimiento?codigo=${pedido.codigo_seguimiento}`;
    } catch (err: any) {
      setError(err.message || 'No se pudo completar el pedido');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem' }}>
      {/* Columna Izquierda: Catálogo y Carrito */}
      <div>
        <h3 style={{ fontSize: '1.25rem', marginBottom: '1rem', fontWeight: 700 }}>
          1. Selecciona tus prendas o servicios
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {servicios.map((srv) => (
            <div
              key={srv.id}
              style={{
                background: '#fff',
                padding: '1rem',
                borderRadius: '0.75rem',
                border: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <strong style={{ display: 'block', fontSize: '1rem' }}>{srv.nombre}</strong>
                <p style={{ fontSize: '0.85rem', color: '#64748b' }}>{srv.descripcion}</p>
                <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0284c7' }}>
                  ${Number(srv.precio_unitario).toFixed(2)} MXN / {srv.unidad_medida}
                </span>
              </div>
              <button
                type="button"
                onClick={() => agregarItem(srv)}
                style={{
                  background: '#f0f9ff',
                  border: '1px solid #0284c7',
                  color: '#0284c7',
                  padding: '0.5rem 0.9rem',
                  borderRadius: '0.5rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                + Agregar
              </button>
            </div>
          ))}
        </div>

        {/* Resumen de Selección */}
        <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid #e2e8f0' }}>
          <h4 style={{ fontWeight: 700, marginBottom: '0.75rem' }}>Resumen del pedido</h4>
          {items.length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Aún no has agregado ninguna prenda o servicio.</p>
          ) : (
            <div>
              {items.map((it) => (
                <div
                  key={it.servicio_id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.5rem 0',
                    borderBottom: '1px dashed #e2e8f0'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{it.nombre_servicio}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      ${it.precio_unitario.toFixed(2)} x {it.cantidad}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => modificarCantidad(it.servicio_id, -1)}
                      style={{ padding: '0.2rem 0.6rem', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}
                    >
                      -
                    </button>
                    <span style={{ fontWeight: 600 }}>{it.cantidad}</span>
                    <button
                      type="button"
                      onClick={() => modificarCantidad(it.servicio_id, 1)}
                      style={{ padding: '0.2rem 0.6rem', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer' }}
                    >
                      +
                    </button>
                    <span style={{ fontWeight: 700, minWidth: '70px', textAlign: 'right' }}>
                      ${(it.precio_unitario * it.cantidad).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1rem', paddingTop: '0.5rem', fontWeight: 800, fontSize: '1.2rem', color: '#0284c7' }}>
                <span>Total Estimado:</span>
                <span>${totalCalculado.toFixed(2)} MXN</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Columna Derecha: Formulario de Recolección */}
      <div>
        <h3 style={{ fontSize: '1.25rem', marginBottom: '1rem', fontWeight: 700 }}>
          2. Datos de recolección y contacto
        </h3>
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#fff',
            padding: '1.5rem',
            borderRadius: '0.75rem',
            border: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}
        >
          {error && (
            <div style={{ background: '#fee2e2', color: '#991b1b', padding: '0.75rem', borderRadius: '0.5rem', fontSize: '0.9rem' }}>
              {error}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Nombre Completo *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Ana García"
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                Teléfono / WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="55 1234 5678"
                style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                Correo Electrónico *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ana@ejemplo.com"
                style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Dirección de Recolección *
            </label>
            <input
              type="text"
              required
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Calle, número, colonia"
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Referencia de Entrega / Interfón
            </label>
            <input
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="Piso 3, portón blanco"
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                Fecha de Recolección *
              </label>
              <input
                type="date"
                required
                value={fechaRecoleccion}
                onChange={(e) => setFechaRecoleccion(e.target.value)}
                style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                Horario Preferente *
              </label>
              <select
                value={franja}
                onChange={(e) => setFranja(e.target.value)}
                style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
              >
                <option value="09:00 - 12:00">09:00 - 12:00</option>
                <option value="12:00 - 15:00">12:00 - 15:00</option>
                <option value="15:00 - 18:00">15:00 - 18:00</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              Instrucciones Especiales o Notas
            </label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Manchas difíciles, prendas delicadas..."
              style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '0.5rem' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: '0.5rem',
              background: '#0284c7',
              color: '#fff',
              padding: '0.85rem',
              borderRadius: '0.5rem',
              border: 'none',
              fontWeight: 700,
              fontSize: '1rem',
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            {loading ? 'Procesando pedido y redirigiendo a Stripe...' : `Confirmar y Pagar ($${totalCalculado.toFixed(2)} MXN)`}
          </button>
        </form>
      </div>
    </div>
  );
}
