import { Router } from 'express';
import { pool } from '../../config/db.js';

const router = Router();

// GET /api/agenda/disponibilidad?fecha=2026-12-01&tipo=RECOLECCION
router.get('/disponibilidad', async (req, res) => {
    const { fecha, tipo } = req.query;

    if (!fecha || !['RECOLECCION', 'ENTREGA'].includes(tipo)) {
        return res.status(400).json({ message: 'Parámetros fecha y tipo (RECOLECCION|ENTREGA) son obligatorios' });
    }

    const columnaFranja = tipo === 'RECOLECCION' ? 'id_franja_recogida' : 'id_franja_entrega';

    try {
        const query = `
      SELECT 
        f.id_franja,
        f.tipo,
        f.fecha::text AS fecha,
        f.hora_inicio,
        f.hora_fin,
        f.capacidad_maxima,
        COUNT(p.id_pedido)::INT AS ocupados,
        GREATEST(0, f.capacidad_maxima - COUNT(p.id_pedido)::INT) AS disponibles
      FROM franja_horaria f
      LEFT JOIN pedido p 
        ON p.${columnaFranja} = f.id_franja 
        AND p.estado_actual <> 'CANCELADO'
      WHERE f.fecha = $1 
        AND f.tipo = $2 
        AND f.activa = TRUE
      GROUP BY f.id_franja
      ORDER BY f.hora_inicio ASC
    `;

        const { rows } = await pool.query(query, [fecha, tipo]);
        res.json({ franjas: rows });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar disponibilidad de horarios' });
    }
});

// GET /api/agenda/franjas-activas (todas las franjas activas con ocupación real)
router.get('/franjas-activas', async (req, res) => {
    try {
        const { rows } = await pool.query(`
      SELECT
        f.id_franja,
        f.tipo,
        f.fecha::text AS fecha,
        f.hora_inicio,
        f.hora_fin,
        f.capacidad_maxima,
        (SELECT COUNT(*)::INT FROM pedido p
         WHERE ((f.tipo = 'RECOLECCION' AND p.id_franja_recogida = f.id_franja)
             OR (f.tipo = 'ENTREGA' AND p.id_franja_entrega = f.id_franja))
           AND p.estado_actual <> 'CANCELADO') AS ocupados
      FROM franja_horaria f
      WHERE f.activa = TRUE
      ORDER BY f.fecha ASC, f.hora_inicio ASC
    `);
        res.json({
            franjas: rows.map((r) => ({
                ...r,
                disponibles: Math.max(0, r.capacidad_maxima - r.ocupados),
            })),
        });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar franjas activas' });
    }
});

export default router;
