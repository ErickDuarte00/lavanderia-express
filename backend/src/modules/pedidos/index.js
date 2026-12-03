const express = require('express');
const router = express.Router();
const db = require('../../config/db');

// Generador de código amigable tipo LAV-382910
function generarCodigoSeguimiento() {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `LAV-${num}`;
}

// Crear un nuevo pedido
router.post('/', async (req, res) => {
  const client = await db.pool.connect();
  try {
    const {
      cliente_nombre,
      cliente_telefono,
      cliente_email,
      direccion_recoleccion,
      referencia_direccion,
      fecha_recoleccion,
      franja_recoleccion,
      notas,
      items // Array de { servicio_id, nombre_servicio, cantidad, precio_unitario, instrucciones_especiales }
    } = req.body;

    if (!cliente_nombre || !cliente_telefono || !cliente_email || !direccion_recoleccion || !items || items.length === 0) {
      return res.status(400).json({ error: 'Faltan campos obligatorios para generar el pedido' });
    }

    await client.query('BEGIN');

    // Calcular total
    const total = items.reduce((acc, item) => acc + (Number(item.precio_unitario) * Number(item.cantidad)), 0);
    const codigoSeguimiento = generarCodigoSeguimiento();

    // Insertar pedido
    const pedidoResult = await client.query(
      `INSERT INTO pedidos (
        codigo_seguimiento, cliente_nombre, cliente_telefono, cliente_email,
        direccion_recoleccion, referencia_direccion, fecha_recoleccion, franja_recoleccion,
        total, notas, estado
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'recibido')
      RETURNING *`,
      [
        codigoSeguimiento, cliente_nombre, cliente_telefono, cliente_email,
        direccion_recoleccion, referencia_direccion, fecha_recoleccion, franja_recoleccion,
        total, notas
      ]
    );

    const nuevoPedido = pedidoResult.rows[0];

    // Insertar items
    for (const item of items) {
      const subtotal = Number(item.precio_unitario) * Number(item.cantidad);
      await client.query(
        `INSERT INTO pedido_items (pedido_id, servicio_id, nombre_servicio, cantidad, precio_unitario, subtotal, instrucciones_especiales)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          nuevoPedido.id,
          item.servicio_id || null,
          item.nombre_servicio,
          item.cantidad,
          item.precio_unitario,
          subtotal,
          item.instrucciones_especiales || ''
        ]
      );
    }

    // Registrar primer hito en historial de seguimiento
    await client.query(
      `INSERT INTO seguimiento_historial (pedido_id, estado, descripcion)
       VALUES ($1, 'recibido', 'Pedido agendado y registrado con éxito. Pendiente de recolección.')`,
      [nuevoPedido.id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      mensaje: 'Pedido creado exitosamente',
      pedido: nuevoPedido
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error al registrar pedido:', error);
    res.status(500).json({ error: 'No se pudo registrar el pedido' });
  } finally {
    client.release();
  }
});

module.exports = router;
