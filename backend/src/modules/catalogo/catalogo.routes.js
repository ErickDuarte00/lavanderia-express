import { Router } from 'express';
import { pool } from '../../config/db.js';

const router = Router();

// GET /api/catalogo/servicios
router.get('/servicios', async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT id_servicio, nombre, descripcion, precio
       FROM servicio
       WHERE activo = TRUE
       ORDER BY id_servicio ASC`
        );
        res.json({ servicios: rows });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar el catálogo de servicios' });
    }
});

// GET /api/catalogo/zonas
router.get('/zonas', async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT id_zona, nombre_zona, codigo_postal
       FROM zona_cobertura
       WHERE activa = TRUE
       ORDER BY nombre_zona ASC`
        );
        res.json({ zonas: rows });
    } catch (error) {
        res.status(500).json({ message: 'Error al consultar las zonas de cobertura' });
    }
});

export default router;