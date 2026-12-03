import jwt from 'jsonwebtoken';

export function verificarAdmin(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Acceso denegado. Token no proporcionado' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret_key');
    req.admin = decoded; // { id_administrador, correo, nombre }
    req.user = decoded;  // Compatibilidad con rutas que lean req.user
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Sesión inválida o expirada. Inicia sesión nuevamente' });
  }
}

// Alias de compatibilidad para módulos existentes que importen requireAuth
export const requireAuth = verificarAdmin;
