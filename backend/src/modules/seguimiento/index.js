const express = require('express');
const router = express.Router();
const db = require('../../config/db');
const { seguimientoLimiter } = require('../../middlewares/rateLimit');

// Consultar estado público con rate limit para protección
router.get('/:codigo', seguimientoLimiter, async (req, res) => {
  const { codigo } = req.params;

  try {
    const pedidoResult = await db.query(
      `SELECT id, codigo_seguimiento, cliente_nombre, fecha_recoleccion, franja_recoleccion,
              fecha_entrega, franja_entrega, estado, total, creado_en
       FROM pedidos
       WHERE UPPER(codigo_seguimiento) = UPPER($1)`,
      [codigo.trim()]
    );

    if (pedidoResult.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró ningún pedido con ese código de seguimiento.' });
    }

    const pedido = pedidoResult.rows[0];

    // Ocultar parcialmente el nombre del cliente para privacidad en seguimiento anónimo
    const partesNombre = pedido.cliente_nombre.split(' ');
    const nombreAnonimizado = partesNombre.map((p, idx) => idx === 0 ? p : p[0] + '***').join(' ');

    // Consultar items
    const itemsResult = await db.query(
      `SELECT nombre_servicio, cantidad, subtotal FROM pedido_items WHERE pedido_id = $1`,
      [pedido.id]
    );

    // Consultar historial
    const historialResult = await db.query(
      `SELECT estado, descripcion, creado_en FROM seguimiento_historial WHERE pedido_id = $1 ORDER BY creado_en ASC`,
      [pedido.id]
    );

    // Consultar estado de pago
    const pagoResult = await db.query(
      `SELECT estado, monto, stripe_session_id FROM pagos WHERE pedido_id = $1 ORDER BY creado_en DESC LIMIT 1`,
      [pedido.id]
    );

    res.json({
      pedido: {
        ...pedido,
        cliente_nombre: nombreAnonimizado
      },
      items: itemsResult.rows,
      historial: historialResult.rows,
      pago: pagoResult.rows[0] || null
    });
  } catch (error) {
    console.error('Error al consultar seguimiento:', error);
    res.status(500).json({ error: 'Error al recuperar información de seguimiento' });
  }
});

module.exports = router;
