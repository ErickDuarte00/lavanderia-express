const express = require('express');
const router = express.Router();
const db = require('../../config/db');

// Obtener catálogo público de servicios
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, nombre, descripcion, categoria, precio_unitario, unidad_medida FROM servicios WHERE activo = true ORDER BY categoria, nombre ASC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error al listar catálogo:', error);
    res.status(500).json({ error: 'Error interno al consultar el catálogo' });
  }
});

module.exports = router;
