-- 1. Administrador
CREATE TABLE administrador (
    id_administrador BIGSERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Servicio
CREATE TABLE servicio (
    id_servicio BIGSERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    precio DECIMAL(10,2) NOT NULL CHECK (precio >= 0),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Historial de Tarifas (Auditoría RNF-07)
CREATE TABLE historial_tarifa (
    id_historial_tarifa BIGSERIAL PRIMARY KEY,
    id_servicio BIGINT NOT NULL REFERENCES servicio(id_servicio) ON DELETE RESTRICT,
    id_administrador BIGINT NOT NULL REFERENCES administrador(id_administrador) ON DELETE RESTRICT,
    precio_anterior DECIMAL(10,2) NOT NULL,
    precio_nuevo DECIMAL(10,2) NOT NULL,
    fecha_cambio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. Zona de Cobertura (OR-01)
CREATE TABLE zona_cobertura (
    id_zona BIGSERIAL PRIMARY KEY,
    nombre_zona VARCHAR(120) NOT NULL,
    codigo_postal VARCHAR(10),
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5. Franja Horaria (RF-07, RF-08, RNF-03)
CREATE TABLE franja_horaria (
    id_franja BIGSERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('RECOLECCION', 'ENTREGA')),
    fecha DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    capacidad_maxima INTEGER NOT NULL CHECK (capacidad_maxima > 0),
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (tipo, fecha, hora_inicio, hora_fin)
);

-- 6. Pedido (Guest Checkout + Tracking Anónimo)
CREATE TABLE pedido (
    id_pedido BIGSERIAL PRIMARY KEY,
    numero_pedido VARCHAR(24) NOT NULL UNIQUE,
    codigo_hash VARCHAR(255) NOT NULL,
    nombre_contacto VARCHAR(100) NOT NULL,
    telefono VARCHAR(25) NOT NULL,
    calle_numero VARCHAR(150) NOT NULL,
    colonia VARCHAR(100) NOT NULL,
    referencias VARCHAR(255),
    id_zona BIGINT NOT NULL REFERENCES zona_cobertura(id_zona) ON DELETE RESTRICT,
    id_franja_recogida BIGINT NOT NULL REFERENCES franja_horaria(id_franja) ON DELETE RESTRICT,
    id_franja_entrega BIGINT NOT NULL REFERENCES franja_horaria(id_franja) ON DELETE RESTRICT,
    descripcion_ropa TEXT,
    total DECIMAL(10,2) NOT NULL CHECK (total >= 0),
    modalidad_pago VARCHAR(30) NOT NULL,
    estado_actual VARCHAR(40) NOT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. Detalle del Pedido
CREATE TABLE detalle_pedido (
    id_detalle BIGSERIAL PRIMARY KEY,
    id_pedido BIGINT NOT NULL REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    id_servicio BIGINT NOT NULL REFERENCES servicio(id_servicio) ON DELETE RESTRICT,
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario DECIMAL(10,2) NOT NULL CHECK (precio_unitario >= 0),
    subtotal DECIMAL(10,2) NOT NULL CHECK (subtotal >= 0)
);

-- 8. Historial de Estados
CREATE TABLE historial_estado (
    id_historial BIGSERIAL PRIMARY KEY,
    id_pedido BIGINT NOT NULL REFERENCES pedido(id_pedido) ON DELETE CASCADE,
    id_administrador BIGINT REFERENCES administrador(id_administrador) ON DELETE RESTRICT,
    estado_anterior VARCHAR(40),
    estado_nuevo VARCHAR(40) NOT NULL,
    fecha_cambio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Índices para rendimiento (RNF-01, RNF-03)
CREATE INDEX idx_pedido_franja_recogida ON pedido(id_franja_recogida, estado_actual);
CREATE INDEX idx_pedido_franja_entrega ON pedido(id_franja_entrega, estado_actual);

-- Datos semilla iniciales (MXN) - Colonias de Hidalgo del Parral, Chihuahua
INSERT INTO zona_cobertura (nombre_zona, codigo_postal) VALUES
('Centro', '33800'),
('Colonia Altavista', '33820'),
('Colonia Kennedy', '33870'),
('Cerro Mohinora', '33820'),
('El Hormiguero', '33820'),
('El Progreso', '33820'),
('Francisco Villa', '33820'),
('INFONAVIT El Milagro', '33820'),
('Loma Linda', '33820'),
('Mineros', '33820'),
('Valle del Sol', '33820'),
('El Pedregal', '33830'),
('El Potrero', '33830'),
('La Soledad', '33830'),
('Morelos', '33830'),
('Ricardo Flores Magón', '33830'),
('Barrio del Topo Chico', '33834'),
('Alfareña', '33834'),
('Agustín Méndez Rosas', '33840'),
('La Huerta', '33840'),
('San Antonio de las Huertas', '33840'),
('Santo Tomás', '33840'),
('San Francisco de Asís', '33840'),
('Del Parque', '33850'),
('Barrio El Conejo', '33850'),
('El Ojito', '33850'),
('Haciendas del Parque', '33850'),
('La Colmena', '33850'),
('Lomas del Parque', '33850'),
('Pensiones Praderas', '33850'),
('Residencial Cantera', '33850'),
('Soto Reyes', '33850'),
('Tecnológico', '33850'),
('Aquiles Serdán', '33860'),
('Fraccionamiento Fierro', '33860'),
('Barrio Guanajuato', '33860'),
('Las Quintas', '33860'),
('Ampliación Benito Juárez', '33870'),
('Benito Juárez', '33870'),
('Benito Juárez García', '33870'),
('Barrio España', '33870'),
('Hacienda de Sierra Seca', '33870'),
('Nuevo Parralito', '33870'),
('1° de Mayo FOVISSSTE', '33880'),
('Américas', '33880'),
('Ángela Peralta', '33880'),
('Burocrática', '33880'),
('El Camino', '33880'),
('Fuentes de Bellavista', '33880'),
('INFONAVIT Altavista', '33880'),
('Peña Bola', '33880'),
('Primavera', '33880'),
('Alamillo', '33890'),
('Fraccionamiento Baca', '33890'),
('Bellavista', '33890'),
('CNOP', '33890');

INSERT INTO servicio (nombre, descripcion, precio) VALUES
('Carga Estándar (Lavado y Secado)', 'Incluye detergente y suavizante para carga regular', 95.00),
('Lavado de Edredón Individual/Matrimonial', 'Lavado profundo y secado delicado', 140.00),
('Planchado por Docena', 'Planchado y doblado o en gancho (12 prendas)', 110.00),
('Cargo por Recolección y Entrega a Domicilio', 'Servicio local dentro de zona de cobertura', 35.00);