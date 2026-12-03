-- ============================================================
-- ESQUEMA DE BASE DE DATOS: LAVANDERIA EXPRESS
-- Compatible con PostgreSQL (Neon / Local)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabla de Usuarios / Administradores
CREATE TABLE IF NOT EXISTS usuarios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(30) DEFAULT 'admin' CHECK (rol IN ('admin', 'operador')),
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Catálogo de Servicios / Prendas
CREATE TABLE IF NOT EXISTS servicios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nombre VARCHAR(120) NOT NULL,
    descripcion TEXT,
    categoria VARCHAR(60) NOT NULL, -- ej: 'lavado_kilo', 'tintoreria', 'planchado', 'calzado'
    precio_unitario NUMERIC(10, 2) NOT NULL CHECK (precio_unitario >= 0),
    unidad_medida VARCHAR(20) DEFAULT 'pieza', -- 'kg', 'pieza', 'par', etc.
    activo BOOLEAN DEFAULT TRUE,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Disponibilidad / Agenda de Recolección y Entrega
CREATE TABLE IF NOT EXISTS horarios_disponibles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fecha DATE NOT NULL,
    franja_horaria VARCHAR(50) NOT NULL, -- ej: '09:00 - 12:00', '14:00 - 18:00'
    capacidad_pedidos INT DEFAULT 10,
    pedidos_actuales INT DEFAULT 0,
    bloqueado BOOLEAN DEFAULT FALSE,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_capacidad CHECK (pedidos_actuales <= capacidad_pedidos)
);

-- 4. Pedidos
CREATE TABLE IF NOT EXISTS pedidos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    codigo_seguimiento VARCHAR(16) UNIQUE NOT NULL, -- ej: 'LAV-829104'
    cliente_nombre VARCHAR(120) NOT NULL,
    cliente_telefono VARCHAR(20) NOT NULL,
    cliente_email VARCHAR(150) NOT NULL,
    direccion_recoleccion TEXT NOT NULL,
    referencia_direccion TEXT,
    fecha_recoleccion DATE NOT NULL,
    franja_recoleccion VARCHAR(50) NOT NULL,
    fecha_entrega DATE,
    franja_entrega VARCHAR(50),
    total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    estado VARCHAR(30) DEFAULT 'recibido' CHECK (
        estado IN ('recibido', 'recolectado', 'en_lavado', 'planchado_listo', 'en_camino', 'entregado', 'cancelado')
    ),
    notas TEXT,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Detalle de Pedidos
CREATE TABLE IF NOT EXISTS pedido_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    servicio_id UUID REFERENCES servicios(id),
    nombre_servicio VARCHAR(120) NOT NULL,
    cantidad NUMERIC(10, 2) NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL,
    instrucciones_especiales TEXT
);

-- 6. Historial de Seguimiento / Trazabilidad
CREATE TABLE IF NOT EXISTS seguimiento_historial (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    estado VARCHAR(30) NOT NULL,
    descripcion TEXT,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Pagos (Integración con Stripe)
CREATE TABLE IF NOT EXISTS pagos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pedido_id UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    stripe_session_id VARCHAR(255) UNIQUE,
    stripe_payment_intent_id VARCHAR(255) UNIQUE,
    monto NUMERIC(10, 2) NOT NULL,
    moneda VARCHAR(10) DEFAULT 'mxn',
    estado VARCHAR(40) DEFAULT 'pendiente' CHECK (
        estado IN ('pendiente', 'completado', 'fallido', 'reembolsado')
    ),
    metodo_pago VARCHAR(50), -- 'card', 'oxxo', etc.
    metadata JSONB,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices para optimizar búsquedas frecuentes
CREATE INDEX IF NOT EXISTS idx_pedidos_codigo ON pedidos(codigo_seguimiento);
CREATE INDEX IF NOT EXISTS idx_pedidos_estado ON pedidos(estado);
CREATE INDEX IF NOT EXISTS idx_pagos_pedido_id ON pagos(pedido_id);
CREATE INDEX IF NOT EXISTS idx_pagos_stripe_session ON pagos(stripe_session_id);
CREATE INDEX IF NOT EXISTS idx_horarios_fecha ON horarios_disponibles(fecha);

-- Datos iniciales de prueba (Seed Data)
INSERT INTO servicios (nombre, descripcion, categoria, precio_unitario, unidad_medida) VALUES
('Lavado por Kilo (Ropa General)', 'Lavado, secado y doblado de ropa de uso diario.', 'lavado_kilo', 35.00, 'kg'),
('Tintorería - Traje Completo (2 piezas)', 'Lavado en seco profesional, desmanchado y planchado.', 'tintoreria', 180.00, 'pieza'),
('Tintorería - Abrigo / Gabardina', 'Tratamiento delicado para abrigos pesados o paño.', 'tintoreria', 220.00, 'pieza'),
('Planchado Docena', 'Planchado al vapor con terminado impecable.', 'planchado', 150.00, 'docena'),
('Edredón Matrimonial / King Size', 'Lavado especializado y sanitizado antiácaros.', 'especial', 250.00, 'pieza'),
('Limpieza de Tenis / Sneakers', 'Lavado profundo exterior, suela e interiores.', 'calzado', 160.00, 'par')
ON CONFLICT DO NOTHING;
