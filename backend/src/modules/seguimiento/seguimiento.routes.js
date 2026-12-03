import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { verificarCodigo } from '../../utils/security.js';
import { trackingLimiter } from '../../middlewares/rateLimit.js';

const router = Router();

const consultaTrackingSchema = z.object({
    numero_pedido: z.string().min(5).max(24),
    codigo_privado: z.string().min(4).max(20),
});

// POST /api/seguimiento/consultar
router.post('/consultar', trackingLimiter, async (req, res) => {
    const validacion = consultaTrackingSchema.safeParse(req.body);
    if (!validacion.success) {
        return res.status(400).json({ message: 'Ingresa un número de pedido y código privado válidos.' });
    }

    const numeroPedido = validacion.data.numero_pedido.trim().toUpperCase();
    const codigoPrivado = validacion.data.codigo_privado.trim();

    try {
        // 1. Buscar pedido junto con sus horarios y estado de pago
        const pedidoRes = await pool.query(
            `SELECT 
        p.id_pedido,
        p.numero_pedido,
        p.codigo_hash,
        p.nombre_contacto,
        p.calle_numero,
        p.colonia,
        p.descripcion_ropa,
        p.total,
        p.modalidad_pago,
        p.estado_actual,
        p.creado_en,
        fr.fecha AS fecha_recoleccion,
        fr.hora_inicio AS inicio_recoleccion,
        fr.hora_fin AS fin_recoleccion,
        fe.fecha AS fecha_entrega,
        fe.hora_inicio AS inicio_entrega,
        fe.hora_fin AS fin_entrega,
        pg.estado_pago
      FROM pedido p
      JOIN franja_horaria fr ON p.id_franja_recogida = fr.id_franja
      JOIN franja_horaria fe ON p.id_franja_entrega = fe.id_franja
      LEFT JOIN pago pg ON p.id_pedido = pg.id_pedido
      WHERE p.numero_pedido = $1`,
            [numeroPedido]
        );

        // Respuesta uniforme para no revelar si el folio existe o no (RNF-05)
        if (pedidoRes.rowCount === 0) {
            return res.status(401).json({ message: 'El número de pedido o el código privado no coinciden.' });
        }

        const pedido = pedidoRes.rows[0];
        const esValido = await verificarCodigo(codigoPrivado, pedido.codigo_hash);

        if (!esValido) {
            return res.status(401).json({ message: 'El número de pedido o el código privado no coinciden.' });
        }

        // 2. Obtener desglose de servicios contratados (RF-13)
        const detallesRes = await pool.query(
            `SELECT s.nombre, dp.cantidad, dp.precio_unitario, dp.subtotal
       FROM detalle_pedido dp
       JOIN servicio s ON dp.id_servicio = s.id_servicio
       WHERE dp.id_pedido = $1
       ORDER BY dp.id_detalle ASC`,
            [pedido.id_pedido]
        );

        // 3. Obtener historial de movimientos cronológico
        const historialRes = await pool.query(
            `SELECT estado_nuevo, fecha_cambio
       FROM historial_estado
       WHERE id_pedido = $1
       ORDER BY fecha_cambio ASC`,
            [pedido.id_pedido]
        );

        return res.json({
            pedido: {
                numero_pedido: pedido.numero_pedido,
                nombre_contacto: pedido.nombre_contacto,
                direccion: `${pedido.calle_numero}, ${pedido.colonia}`,
                descripcion_ropa: pedido.descripcion_ropa,
                estado_actual: pedido.estado_actual,
                modalidad_pago: pedido.modalidad_pago,
                estado_pago: pedido.estado_pago || 'PENDIENTE',
                total: Number(pedido.total),
                creado_en: pedido.creado_en,
                recoleccion: {
                    fecha: pedido.fecha_recoleccion,
                    horario: `${pedido.inicio_recoleccion.slice(0, 5)} - ${pedido.fin_recoleccion.slice(0, 5)}`,
                },
                entrega: {
                    fecha: pedido.fecha_entrega,
                    horario: `${pedido.inicio_entrega.slice(0, 5)} - ${pedido.fin_entrega.slice(0, 5)}`,
                },
                desglose: detallesRes.rows,
                historial: historialRes.rows,
            },
        });
    } catch (error) {
        console.error('Error en seguimiento anónimo:', error);
        return res.status(500).json({ message: 'No se pudo consultar el seguimiento en este momento.' });
    }
});

export default router;