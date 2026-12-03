import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../config/db.js';
import { stripe } from '../../config/stripe.js';
import { generarNumeroPedido, generarCodigoPrivado, hashCodigo, verificarCodigo } from '../../utils/security.js';

const router = Router();

function tieneStripeReal() {
    const key = process.env.STRIPE_SECRET_KEY || '';
    return Boolean(
        key &&
        (key.startsWith('sk_test_') || key.startsWith('sk_live_')) &&
        !key.includes('yourStripeSecretKeyHere') &&
        key !== 'sk_test_mock'
    );
}

const crearPedidoSchema = z.object({
    nombre_contacto: z.string().min(3, 'El nombre es obligatorio').max(100),
    telefono: z.string().min(8, 'Teléfono inválido').max(25),
    calle_numero: z.string().min(3, 'Calle y número obligatorios').max(150),
    colonia: z.string().min(2, 'Colonia obligatoria').max(100),
    referencias: z.string().max(255).optional().nullable(),
    id_zona: z.number().int().positive(),
    id_franja_recogida: z.number().int().positive(),
    id_franja_entrega: z.number().int().positive(),
    descripcion_ropa: z.string().max(1000).optional().nullable(),
    modalidad_pago: z.enum(['EFECTIVO', 'STRIPE']),
    items: z.array(
        z.object({
            id_servicio: z.number().int().positive(),
            cantidad: z.number().int().positive().max(50),
        })
    ).min(1, 'Debes seleccionar al menos un servicio'),
});

// POST /api/pedidos
router.post('/', async (req, res) => {
    const validacion = crearPedidoSchema.safeParse(req.body);
    if (!validacion.success) {
        return res.status(400).json({
            message: 'Datos del formulario inválidos',
            errores: validacion.error.flatten().fieldErrors,
        });
    }

    const data = validacion.data;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Validar zona de cobertura activa (OR-01)
        const zonaRes = await client.query(
            'SELECT id_zona FROM zona_cobertura WHERE id_zona = $1 AND activa = TRUE',
            [data.id_zona]
        );
        if (zonaRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: 'La zona seleccionada no cuenta con cobertura activa' });
        }

        // 2. Bloquear filas de franjas horarias para evitar sobreventa concurrente (RNF-03)
        const franjasRes = await client.query(
            `SELECT id_franja, tipo, fecha, hora_inicio, hora_fin, capacidad_maxima, activa
       FROM franja_horaria
       WHERE id_franja IN ($1, $2)
       FOR UPDATE`,
            [data.id_franja_recogida, data.id_franja_entrega]
        );

        const franjaRec = franjasRes.rows.find((f) => Number(f.id_franja) === data.id_franja_recogida && f.tipo === 'RECOLECCION' && f.activa);
        const franjaEnt = franjasRes.rows.find((f) => Number(f.id_franja) === data.id_franja_entrega && f.tipo === 'ENTREGA' && f.activa);

        if (!franjaRec || !franjaEnt) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: 'Alguna de las franjas horarias elegidas no es válida o está inactiva' });
        }

        // Verificar orden cronológico básico (entrega no puede ser antes de recolección)
        if (new Date(franjaEnt.fecha) < new Date(franjaRec.fecha)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: 'La fecha de entrega no puede ser anterior a la recolección' });
        }

        // 3. Contar cupo ocupado real dentro de la transacción bloqueada
        const ocupadosRec = await client.query(
            `SELECT COUNT(*)::INT AS total FROM pedido WHERE id_franja_recogida = $1 AND estado_actual <> 'CANCELADO'`,
            [data.id_franja_recogida]
        );
        if (ocupadosRec.rows[0].total >= franjaRec.capacidad_maxima) {
            await client.query('ROLLBACK');
            return res.status(409).json({ message: 'El horario de recolección acaba de agotarse. Elige otra franja.' });
        }

        const ocupadosEnt = await client.query(
            `SELECT COUNT(*)::INT AS total FROM pedido WHERE id_franja_entrega = $1 AND estado_actual <> 'CANCELADO'`,
            [data.id_franja_entrega]
        );
        if (ocupadosEnt.rows[0].total >= franjaEnt.capacidad_maxima) {
            await client.query('ROLLBACK');
            return res.status(409).json({ message: 'El horario de entrega acaba de agotarse. Elige otra franja.' });
        }

        // 4. Consultar tarifas reales desde BD y calcular total (RF-12)
        // Asegurar que el servicio de Recolección y Entrega a Domicilio activo siempre esté incluido (1 unidad)
        const envioRes = await client.query(
            `SELECT id_servicio FROM servicio
             WHERE activo = TRUE AND (LOWER(nombre) LIKE '%recolecci%entrega%' OR LOWER(nombre) LIKE '%domicilio%')
             ORDER BY id_servicio ASC LIMIT 1`
        );
        const itemsFinales = [...data.items];
        if (envioRes.rowCount > 0) {
            const idEnvio = Number(envioRes.rows[0].id_servicio);
            if (!itemsFinales.some((i) => Number(i.id_servicio) === idEnvio)) {
                itemsFinales.push({ id_servicio: idEnvio, cantidad: 1 });
            }
        }

        const idsServicios = itemsFinales.map((i) => i.id_servicio);
        const serviciosRes = await client.query(
            `SELECT id_servicio, nombre, precio FROM servicio WHERE id_servicio = ANY($1::bigint[]) AND activo = TRUE`,
            [idsServicios]
        );

        if (serviciosRes.rowCount !== new Set(idsServicios).size) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: 'Uno o más servicios seleccionados ya no están disponibles' });
        }

        let totalCalculado = 0;
        const detallesPreparados = itemsFinales.map((item) => {
            const srv = serviciosRes.rows.find((s) => Number(s.id_servicio) === item.id_servicio);
            const precioUnitario = Number(srv.precio);
            const subtotal = Number((precioUnitario * item.cantidad).toFixed(2));
            totalCalculado = Number((totalCalculado + subtotal).toFixed(2));
            return {
                id_servicio: item.id_servicio,
                nombre: srv.nombre,
                cantidad: item.cantidad,
                precio_unitario: precioUnitario,
                subtotal,
            };
        });

        // 5. Generar credenciales de seguimiento anónimo (RF-06, RNF-05)
        const numeroPedido = generarNumeroPedido();
        const codigoPrivadoPlano = generarCodigoPrivado();
        const codigoHash = await hashCodigo(codigoPrivadoPlano);
        const estadoInicial = data.modalidad_pago === 'STRIPE' ? 'PENDIENTE_PAGO' : 'PENDIENTE_RECOLECCION';

        const pedidoInsert = await client.query(
            `INSERT INTO pedido (
        numero_pedido, codigo_hash, nombre_contacto, telefono, calle_numero,
        colonia, referencias, id_zona, id_franja_recogida, id_franja_entrega,
        descripcion_ropa, total, modalidad_pago, estado_actual
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING id_pedido, creado_en`,
            [
                numeroPedido,
                codigoHash,
                data.nombre_contacto,
                data.telefono,
                data.calle_numero,
                data.colonia,
                data.referencias || null,
                data.id_zona,
                data.id_franja_recogida,
                data.id_franja_entrega,
                data.descripcion_ropa || null,
                totalCalculado,
                data.modalidad_pago,
                estadoInicial,
            ]
        );

        const idPedido = pedidoInsert.rows[0].id_pedido;

        // 6. Insertar detalles inmutables (DetallePedido)
        for (const det of detallesPreparados) {
            await client.query(
                `INSERT INTO detalle_pedido (id_pedido, id_servicio, cantidad, precio_unitario, subtotal)
         VALUES ($1, $2, $3, $4, $5)`,
                [idPedido, det.id_servicio, det.cantidad, det.precio_unitario, det.subtotal]
            );
        }

        // 7. Registrar estado inicial en HistorialEstado
        await client.query(
            `INSERT INTO historial_estado (id_pedido, id_administrador, estado_anterior, estado_nuevo)
       VALUES ($1, NULL, NULL, $2)`,
            [idPedido, estadoInicial]
        );

        // 8. Crear sesión de Stripe Checkout si aplica (RF-15)
        let checkoutUrl = null;
        let stripeSessionId = null;
        let stripeSandbox = false;

        if (data.modalidad_pago === 'STRIPE') {
            if (tieneStripeReal()) {
                const session = await stripe.checkout.sessions.create({
                    mode: 'payment',
                    payment_method_types: ['card'],
                    currency: 'mxn',
                    line_items: detallesPreparados.map((det) => ({
                        price_data: {
                            currency: 'mxn',
                            product_data: { name: det.nombre },
                            unit_amount: Math.round(det.precio_unitario * 100), // Stripe usa centavos
                        },
                        quantity: det.cantidad,
                    })),
                    metadata: {
                        id_pedido: String(idPedido),
                        numero_pedido: numeroPedido,
                    },
                    success_url: `${process.env.FRONTEND_URL}/?pago=exitoso&folio=${numeroPedido}`,
                    cancel_url: `${process.env.FRONTEND_URL}/?pago=cancelado&folio=${numeroPedido}`,
                });

                checkoutUrl = session.url;
                stripeSessionId = session.id;
            } else {
                stripeSandbox = true;
                stripeSessionId = `cs_test_sandbox_${Date.now()}`;
            }
        }

        // 9. Registrar intención/modalidad en tabla pago
        await client.query(
            `INSERT INTO pago (id_pedido, proveedor, referencia_externa, monto, moneda, estado_pago)
       VALUES ($1, $2, $3, $4, 'MXN', 'PENDIENTE')`,
            [idPedido, data.modalidad_pago, stripeSessionId, totalCalculado]
        );

        await client.query('COMMIT');

        // Devolver el código privado plano ÚNICAMENTE en esta respuesta
        return res.status(201).json({
            message: 'Pedido registrado correctamente',
            pedido: {
                numero_pedido: numeroPedido,
                codigo_privado: codigoPrivadoPlano,
                total: totalCalculado,
                modalidad_pago: data.modalidad_pago,
                estado_actual: estadoInicial,
                checkout_url: checkoutUrl,
                stripe_sandbox: stripeSandbox,
                creado_en: pedidoInsert.rows[0].creado_en,
            },
        });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al crear pedido:', error);
        return res.status(500).json({ message: 'No se pudo registrar el pedido. Intenta nuevamente.' });
    } finally {
        client.release();
    }
});

// POST /api/pedidos/:numeroPedido/confirmar-sandbox (simulador Stripe local cuando no hay llave real)
router.post('/:numeroPedido/confirmar-sandbox', async (req, res) => {
    if (tieneStripeReal()) {
        return res.status(403).json({ message: 'Modo sandbox deshabilitado con Stripe real activo.' });
    }

    const { numeroPedido } = req.params;
    const { codigo_privado, aprobado } = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const pedRes = await client.query(
            'SELECT id_pedido, codigo_hash, estado_actual FROM pedido WHERE numero_pedido = $1 FOR UPDATE',
            [numeroPedido.trim().toUpperCase()]
        );

        if (pedRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Pedido no encontrado.' });
        }

        const pedido = pedRes.rows[0];
        const valido = await verificarCodigo(String(codigo_privado || ''), pedido.codigo_hash);
        if (!valido) {
            await client.query('ROLLBACK');
            return res.status(401).json({ message: 'Código privado inválido.' });
        }

        if (aprobado) {
            await client.query(
                `UPDATE pago SET estado_pago = 'PAGADO', fecha_pago = CURRENT_TIMESTAMP WHERE id_pedido = $1`,
                [pedido.id_pedido]
            );
            await client.query(
                `UPDATE pedido SET estado_actual = 'PENDIENTE_RECOLECCION' WHERE id_pedido = $1 AND estado_actual = 'PENDIENTE_PAGO'`,
                [pedido.id_pedido]
            );
            await client.query(
                `INSERT INTO historial_estado (id_pedido, id_administrador, estado_anterior, estado_nuevo)
                 VALUES ($1, NULL, 'PENDIENTE_PAGO', 'PENDIENTE_RECOLECCION')`,
                [pedido.id_pedido]
            );
            await client.query('COMMIT');
            return res.json({ estado_actual: 'PENDIENTE_RECOLECCION', estado_pago: 'PAGADO' });
        } else {
            await client.query(`UPDATE pago SET estado_pago = 'FALLIDO' WHERE id_pedido = $1`, [pedido.id_pedido]);
            await client.query(`UPDATE pedido SET estado_actual = 'CANCELADO' WHERE id_pedido = $1`, [pedido.id_pedido]);
            await client.query(
                `INSERT INTO historial_estado (id_pedido, id_administrador, estado_anterior, estado_nuevo)
                 VALUES ($1, NULL, $2, 'CANCELADO')`,
                [pedido.id_pedido, pedido.estado_actual]
            );
            await client.query('COMMIT');
            return res.status(402).json({
                message: 'Tu tarjeta de prueba (4000 •••• 9995) fue declinada por fondos insuficientes. No se realizó ningún cargo ni se confirmó el pedido (RF-16).'
            });
        }
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error en sandbox Stripe:', error);
        return res.status(500).json({ message: 'Error al procesar pago de prueba.' });
    } finally {
        client.release();
    }
});

export default router;