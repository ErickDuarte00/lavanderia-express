import rateLimit from 'express-rate-limit';

export const trackingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // Máximo 10 consultas por IP en esa ventana
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Demasiados intentos de consulta. Por seguridad, espera 15 minutos antes de intentar nuevamente.',
  },
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Demasiados intentos de inicio de sesión. Intenta más tarde.',
  },
});
