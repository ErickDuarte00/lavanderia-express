const express = require('express');
const router = express.Router();
const db = require('../../config/db');

// Obtener franjas horarias disponibles para recolección
router.get('/disponibilidad', async (req, res) => {
  const { fecha } = req.query; // YYYY-MM-DD
  try {
    const query = fecha
      ? 'SELECT * FROM horarios_disponibles WHERE fecha = $1 AND bloqueado = false AND pedidos_actuales < capacidad_pedidos ORDER BY franja_horaria ASC'
      : 'SELECT * FROM horarios_disponibles WHERE fecha >= CURRENT_DATE AND bloqueado = false ORDER BY fecha, franja_horaria ASC';

    const params = fecha ? [fecha] : [];
    const result = await db.query(query, params);
    
    // Si no hay datos creados dinámicamente en BD para esa fecha, retornamos franjas predeterminadas
    if (result.rows.length === 0 && fecha) {
      return res.json([
        { franja_horaria: '09:00 - 12:00', disponible: true },
        { franja_horaria: '12:00 - 15:00', disponible: true },
        { franja_horaria: '15:00 - 18:00', disponible: true }
      ]);
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Error al consultar agenda:', error);
    res.status(500).json({ error: 'Error al consultar disponibilidad' });
  }
});

module.exports = router;
