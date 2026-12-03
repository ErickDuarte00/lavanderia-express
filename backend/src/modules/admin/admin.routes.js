import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { verificarAdmin } from '../../middlewares/auth.js';
import { loginLimiter } from '../../middlewares/rateLimit.js';

const router = Router();

const ESTADOS_PERMITIDOS = [
    'PENDIENTE_PAGO',
    'PENDIENTE_RECOLECCION',
    'RECOLECTADO',
    'EN_LAVADO',
    'LISTO',
    'EN_ENTREGA',
    'ENTREGADO',
    'CANCELADO',
];

// ==========================================
// 1. AUTENTICACIÓN (RF-02)
// ==========================================
router.post('/login', loginLimiter, async (req, res) => {
    const { correo, password } = req.body;
    if (!correo || !password) {
        return res.status(400).json({ message: 'Correo y contraseña requeridos.' });
    }

    try {
        const { rows, rowCount } = await pool.query(
            'SELECT id_administrador, nombre, correo, password_hash, activo FROM administrador WHERE correo = $1',
            [correo.trim().toLowerCase()]
        );

        if (rowCount === 0 || !rows[0].activo) {
            return res.status(401).json({ message: 'Credenciales inválidas.' });
        }

        const admin = rows[0];
        const passwordOk = await bcrypt.compare(password, admin.password_hash);
        if (!passwordOk) {
            return res.status(401).json({ message: 'Credenciales inválidas.' });
        }

        const token = jwt.sign(
            { id_administrador: admin.id_administrador, correo: admin.correo, nombre: admin.nombre },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        return res.json({
            token,
            administrador: {
                id_administrador: admin.id_administrador,
                nombre: admin.nombre,
                correo: admin.correo,
            },
        });
    } catch (error) {
        return res.status(500).json({ message: 'Error al iniciar sesión.' });
    }
});

// ==========================================
// 2. GESTIÓN DE PEDIDOS Y ESTADOS (RF-09, RF-10, RNF-07)
// ==========================================
router.get('/pedidos', verificarAdmin, async (req, res) => {
    const { estado } = req.query;

    try {
        const params = [];
        let whereClause = '';
        if (estado && ESTADOS_PERMITIDOS.includes(estado)) {
            params.push(estado);
            whereClause = 'WHERE p.estado_actual = $1';
        }

        const { rows } = await pool.query(
            `SELECT 
        p.id_pedido, p.numero_pedido, p.nombre_contacto, p.telefono,
        p.calle_numero, p.colonia, p.referencias, p.descripcion_ropa,
        p.total, p.modalidad_pago, p.estado_actual, p.creado_en,
        z.nombre_zona,
        fr.fecha AS fecha_recoleccion, fr.hora_inicio AS inicio_rec, fr.hora_fin AS fin_rec,
        fe.fecha AS fecha_entrega, fe.hora_inicio AS inicio_ent, fe.hora_fin AS fin_ent,
        pg.estado_pago
      FROM pedido p
      JOIN zona_cobertura z ON p.id_zona = z.id_zona
      JOIN franja_horaria fr ON p.id_franja_recogida = fr.id_franja
      JOIN franja_horaria fe ON p.id_franja_entrega = fe.id_franja
      LEFT JOIN pago pg ON p.id_pedido = pg.id_pedido
      ${whereClause}
      ORDER BY p.creado_en DESC`,
            params
        );

        return res.json({ pedidos: rows });
    } catch (error) {
        return res.status(500).json({ message: 'Error al consultar pedidos.' });
    }
});

router.patch('/pedidos/:id/estado', verificarAdmin, async (req, res) => {
    const idPedido = Number(req.params.id);
    const { nuevo_estado } = req.body;

    if (!ESTADOS_PERMITIDOS.includes(nuevo_estado)) {
        return res.status(400).json({ message: 'Estado de pedido no permitido.' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const actualRes = await client.query(
            'SELECT estado_actual FROM pedido WHERE id_pedido = $1 FOR UPDATE',
            [idPedido]
        );

        if (actualRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Pedido no encontrado.' });
        }

        const estadoAnterior = actualRes.rows[0].estado_actual;

        await client.query(
            'UPDATE pedido SET estado_actual = $1 WHERE id_pedido = $2',
            [nuevo_estado, idPedido]
        );

        // Si se entrega un pedido en efectivo, marcar pago como PAGADO automáticamente
        if (nuevo_estado === 'ENTREGADO') {
            await client.query(
                `UPDATE pago SET estado_pago = 'PAGADO', fecha_pago = CURRENT_TIMESTAMP
         WHERE id_pedido = $1 AND proveedor = 'EFECTIVO' AND estado_pago = 'PENDIENTE'`,
                [idPedido]
            );
        }

        // Registrar auditoría en historial_estado (RNF-07)
        await client.query(
            `INSERT INTO historial_estado (id_pedido, id_administrador, estado_anterior, estado_nuevo)
       VALUES ($1, $2, $3, $4)`,
            [idPedido, req.admin.id_administrador, estadoAnterior, nuevo_estado]
        );

        await client.query('COMMIT');
        return res.json({ message: 'Estado actualizado correctamente.', estado_actual: nuevo_estado });
    } catch (error) {
        await client.query('ROLLBACK');
        return res.status(500).json({ message: 'No se pudo actualizar el estado del pedido.' });
    } finally {
        client.release();
    }
});

// ==========================================
// 3. ADMINISTRACIÓN DE CATÁLOGO Y TARIFAS (RF-14, RNF-07)
// ==========================================
const servicioSchema = z.object({
    nombre: z.string().min(2).max(100),
    descripcion: z.string().max(500).optional().nullable(),
    precio: z.number().nonnegative('El precio no puede ser negativo'),
    activo: z.boolean().optional(),
});

router.get('/servicios', verificarAdmin, async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM servicio ORDER BY id_servicio ASC');
    res.json({ servicios: rows });
});

router.post('/servicios', verificarAdmin, async (req, res) => {
    const parsed = servicioSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Datos de servicio inválidos.' });

    const { nombre, descripcion, precio, activo = true } = parsed.data;
    const { rows } = await pool.query(
        `INSERT INTO servicio (nombre, descripcion, precio, activo)
     VALUES ($1, $2, $3, $4) RETURNING *`,
        [nombre, descripcion || null, precio, activo]
    );
    res.status(201).json({ servicio: rows[0] });
});

router.put('/servicios/:id', verificarAdmin, async (req, res) => {
    const idServicio = Number(req.params.id);
    const parsed = servicioSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Datos de tarifa inválidos.' });

    const { nombre, descripcion, precio, activo = true } = parsed.data;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const prevRes = await client.query('SELECT precio FROM servicio WHERE id_servicio = $1 FOR UPDATE', [idServicio]);
        if (prevRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Servicio no encontrado.' });
        }

        const precioAnterior = Number(prevRes.rows[0].precio);

        const updated = await client.query(
            `UPDATE servicio SET nombre = $1, descripcion = $2, precio = $3, activo = $4
       WHERE id_servicio = $5 RETURNING *`,
            [nombre, descripcion || null, precio, activo, idServicio]
        );

        // Auditar cambio de tarifa si el precio cambió (RNF-07)
        if (precioAnterior !== precio) {
            await client.query(
                `INSERT INTO historial_tarifa (id_servicio, id_administrador, precio_anterior, precio_nuevo)
         VALUES ($1, $2, $3, $4)`,
                [idServicio, req.admin.id_administrador, precioAnterior, precio]
            );
        }

        await client.query('COMMIT');
        res.json({ servicio: updated.rows[0] });
    } catch (error) {
        await client.query('ROLLBACK');
        res.status(500).json({ message: 'Error al actualizar servicio.' });
    } finally {
        client.release();
    }
});

// ==========================================
// 4. CONFIGURACIÓN DE FRANJAS Y ZONAS (RF-07, RF-08, OR-01)
// ==========================================
router.post('/franjas', verificarAdmin, async (req, res) => {
    const { tipo, fecha, hora_inicio, hora_fin, capacidad_maxima } = req.body;
    if (!['RECOLECCION', 'ENTREGA'].includes(tipo) || !fecha || !hora_inicio || !hora_fin || Number(capacidad_maxima) <= 0) {
        return res.status(400).json({ message: 'Parámetros de franja horaria inválidos.' });
    }

    try {
        const { rows } = await pool.query(
            `INSERT INTO franja_horaria (tipo, fecha, hora_inicio, hora_fin, capacidad_maxima)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [tipo, fecha, hora_inicio, hora_fin, Number(capacidad_maxima)]
        );
        res.status(201).json({ franja: rows[0] });
    } catch (error) {
        res.status(409).json({ message: 'Ya existe una franja idéntica en esa fecha y horario.' });
    }
});

router.patch('/zonas/:id/estado', verificarAdmin, async (req, res) => {
    const idZona = Number(req.params.id);
    const { activa } = req.body;
    const { rows, rowCount } = await pool.query(
        'UPDATE zona_cobertura SET activa = $1 WHERE id_zona = $2 RETURNING *',
        [Boolean(activa), idZona]
    );
    if (rowCount === 0) return res.status(404).json({ message: 'Zona no encontrada.' });
    res.json({ zona: rows[0] });
});

router.get('/franjas', verificarAdmin, async (req, res) => {
    const { rows } = await pool.query(
        `SELECT f.id_franja, f.tipo, f.fecha::text AS fecha, f.hora_inicio, f.hora_fin, f.capacidad_maxima, f.activa,
       (SELECT COUNT(*)::INT FROM pedido p 
        WHERE ((f.tipo = 'RECOLECCION' AND p.id_franja_recogida = f.id_franja)
            OR (f.tipo = 'ENTREGA' AND p.id_franja_entrega = f.id_franja))
        AND p.estado_actual <> 'CANCELADO') AS ocupados
     FROM franja_horaria f
     ORDER BY f.fecha ASC, f.hora_inicio ASC`
    );
    res.json({ franjas: rows });
});

router.patch('/franjas/:id/capacidad', verificarAdmin, async (req, res) => {
    const idFranja = Number(req.params.id);
    const nuevaCapacidad = Number(req.body.capacidad_maxima);
    if (!Number.isInteger(nuevaCapacidad) || nuevaCapacidad < 1) {
        return res.status(400).json({ message: 'La capacidad máxima debe ser un entero mayor o igual a 1.' });
    }

    try {
        const occRes = await pool.query(
            `SELECT f.tipo,
               (SELECT COUNT(*)::INT FROM pedido p
                WHERE ((f.tipo = 'RECOLECCION' AND p.id_franja_recogida = f.id_franja)
                    OR (f.tipo = 'ENTREGA' AND p.id_franja_entrega = f.id_franja))
                  AND p.estado_actual <> 'CANCELADO') AS ocupados
             FROM franja_horaria f WHERE f.id_franja = $1`,
            [idFranja]
        );

        if (occRes.rowCount === 0) {
            return res.status(404).json({ message: 'Franja horaria no encontrada.' });
        }

        const ocupados = occRes.rows[0].ocupados;
        if (nuevaCapacidad < ocupados) {
            return res.status(400).json({ message: `No puedes reducir la capacidad por debajo de los ${ocupados} pedidos ya agendados.` });
        }

        const { rows } = await pool.query(
            'UPDATE franja_horaria SET capacidad_maxima = $1 WHERE id_franja = $2 RETURNING *, fecha::text AS fecha',
            [nuevaCapacidad, idFranja]
        );
        res.json({ franja: rows[0] });
    } catch (error) {
        res.status(500).json({ message: 'Error al actualizar capacidad de la franja.' });
    }
});

router.delete('/franjas/:id', verificarAdmin, async (req, res) => {
    const idFranja = Number(req.params.id);
    try {
        const usadosRes = await pool.query(
            'SELECT 1 FROM pedido WHERE id_franja_recogida = $1 OR id_franja_entrega = $1 LIMIT 1',
            [idFranja]
        );
        if (usadosRes.rowCount > 0) {
            return res.status(409).json({
                message: 'No se puede eliminar esta franja porque ya tiene pedidos asociados.'
            });
        }

        const delRes = await pool.query('DELETE FROM franja_horaria WHERE id_franja = $1 RETURNING id_franja', [idFranja]);
        if (delRes.rowCount === 0) {
            return res.status(404).json({ message: 'Franja horaria no encontrada.' });
        }
        res.json({ message: 'Franja horaria eliminada correctamente.' });
    } catch (error) {
        res.status(500).json({ message: 'Error al eliminar la franja horaria.' });
    }
});

router.get('/zonas', verificarAdmin, async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM zona_cobertura ORDER BY nombre_zona ASC');
    res.json({ zonas: rows });
});

router.get('/pedidos/:id/historial', verificarAdmin, async (req, res) => {
    const idPedido = Number(req.params.id);
    try {
        const { rows } = await pool.query(
            `SELECT h.id_historial, h.estado_anterior, h.estado_nuevo, h.fecha_cambio,
                    COALESCE(a.nombre, 'Sistema (Guest Checkout)') AS responsable
             FROM historial_estado h
             LEFT JOIN administrador a ON h.id_administrador = a.id_administrador
             WHERE h.id_pedido = $1
             ORDER BY h.fecha_cambio ASC`,
            [idPedido]
        );
        res.json({ historial: rows });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar bitácora del pedido.' });
    }
});

router.get('/historial-tarifas', verificarAdmin, async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT ht.id_historial_tarifa AS id,
                    s.nombre AS servicio,
                    ht.precio_anterior,
                    ht.precio_nuevo,
                    ht.fecha_cambio AS fecha,
                    COALESCE(a.nombre, 'Encargado') AS admin
             FROM historial_tarifa ht
             JOIN servicio s ON ht.id_servicio = s.id_servicio
             LEFT JOIN administrador a ON ht.id_administrador = a.id_administrador
             ORDER BY ht.fecha_cambio DESC
             LIMIT 30`
        );
        res.json({ historial: rows });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar historial de tarifas.' });
    }
});

export default router;