import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { pool } from './config/db.js';
import catalogoRoutes from './modules/catalogo/catalogo.routes.js';
import agendaRoutes from './modules/agenda/agenda.routes.js';
import pedidosRoutes from './modules/pedidos/pedidos.routes.js';
import webhookRoutes from './modules/pagos/webhook.routes.js';
import seguimientoRoutes from './modules/seguimiento/seguimiento.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';


dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(helmet({
  contentSecurityPolicy: false,
}));
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
      /^http:\/\/localhost:\d+$/i.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Origen no permitido por CORS'));
  }
}));

// 1. Webhook Stripe (DEBE ir antes de express.json)
app.use('/api/webhooks', express.raw({ type: 'application/json' }), webhookRoutes);

// 2. Parser JSON para el resto de la API
app.use(express.json());

// 3. Rutas públicas operativas
app.get('/', (req, res) => {
  res.json({
    service: 'API Lavandería Express',
    status: 'OK',
    health: '/api/health',
  });
});
app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
  res.status(204).end();
});
app.use('/api/catalogo', catalogoRoutes);
app.use('/api/agenda', agendaRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/seguimiento', seguimientoRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT NOW() AS hora, COUNT(*) AS servicios FROM servicio WHERE activo = TRUE');
    res.json({
      status: 'OK',
      database: 'Neon PostgreSQL Conectada',
      hora: rows[0].hora,
      servicios_activos: Number(rows[0].servicios),
    });
  } catch (err) {
    res.status(500).json({ status: 'ERROR' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend Lavandería Express corriendo en http://localhost:${PORT}`);
});