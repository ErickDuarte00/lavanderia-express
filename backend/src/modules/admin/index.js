const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../../config/db');
const { requireAuth } = require('../../middlewares/auth');

// Login de Administrador
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const userQuery = await db.query('SELECT * FROM usuarios WHERE email = $1', [email]);
    if (userQuery.rows.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const usuario = userQuery.rows[0];
    const passwordValido = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordValido) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const token = jwt.sign(
      { id: usuario.id, email: usuario.email, rol: usuario.rol, nombre: usuario.nombre },
      process.env.JWT_SECRET || 'secret_key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.json({
      token,
      usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ error: 'Error interno en autenticación' });
  }
});

// Semilla para crear primer administrador si no existe
router.post('/setup-admin-inicial', async (req, res) => {
  const { email, password, nombre, setupKey } = req.body;
  if (setupKey !== (process.env.SETUP_KEY || 'lavanderia-setup-key-2026')) {
    return res.status(403).json({ error: 'Clave de configuración no válida' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.query(
      `INSERT INTO usuarios (nombre, email, password_hash, rol)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, nombre, email, rol`,
      [nombre, email, passwordHash]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'El usuario ya existe' });
    }

    res.status(201).json({ mensaje: 'Administrador configurado', usuario: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear administrador inicial' });
  }
});

// Métodos protegidos con requireAuth
router.use(requireAuth);

// Listar todos los pedidos
router.get('/pedidos', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT p.*,
              COALESCE(pg.estado, 'sin_pago') as estado_pago
       FROM pedidos p
       LEFT JOIN LATERAL (
         SELECT estado FROM pagos WHERE pedido_id = p.id ORDER BY creado_en DESC LIMIT 1
       ) pg ON true
       ORDER BY p.creado_en DESC`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener pedidos' });
  }
});

// Actualizar estado de un pedido y agregar entrada a trazabilidad
router.patch('/pedidos/:id/estado', async (req, res) => {
  const { id } = req.params;
  const { estado, descripcion } = req.body;

  const estadosValidos = ['recibido', 'recolectado', 'en_lavado', 'planchado_listo', 'en_camino', 'entregado', 'cancelado'];
  if (!estadosValidos.includes(estado)) {
    return res.status(400).json({ error: 'Estado no válido' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      'UPDATE pedidos SET estado = $1, actualizado_en = CURRENT_TIMESTAMP WHERE id = $2',
      [estado, id]
    );

    await client.query(
      'INSERT INTO seguimiento_historial (pedido_id, estado, descripcion) VALUES ($1, $2, $3)',
      [id, estado, descripcion || `Estado actualizado a: ${estado}`]
    );

    await client.query('COMMIT');
    res.json({ mensaje: 'Estado del pedido actualizado exitosamente' });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Error al cambiar estado del pedido' });
  } finally {
    client.release();
  }
});

// Métricas rápidas para el dashboard
router.get('/estadisticas', async (req, res) => {
  try {
    const totalPedidos = await db.query('SELECT count(*) FROM pedidos');
    const pedidosActivos = await db.query("SELECT count(*) FROM pedidos WHERE estado NOT IN ('entregado', 'cancelado')");
    const ingresos = await db.query("SELECT COALESCE(sum(monto), 0) as total FROM pagos WHERE estado = 'completado'");

    res.json({
      totalPedidos: Number(totalPedidos.rows[0].count),
      pedidosActivos: Number(pedidosActivos.rows[0].count),
      ingresosTotales: Number(ingresos.rows[0].total)
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
});

module.exports = router;
