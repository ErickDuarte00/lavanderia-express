const express = require('express');
const router = express.Router();
const stripe = require('../../config/stripe');
const db = require('../../config/db');

// Endpoint para crear Checkout Session de Stripe
router.post('/crear-checkout-session', async (req, res) => {
  try {
    const { pedido_id } = req.body;

    if (!pedido_id) {
      return res.status(400).json({ error: 'Se requiere el pedido_id' });
    }

    // Consultar pedido y sus items
    const pedidoQuery = await db.query('SELECT * FROM pedidos WHERE id = $1', [pedido_id]);
    if (pedidoQuery.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }
    const pedido = pedidoQuery.rows[0];

    const itemsQuery = await db.query('SELECT * FROM pedido_items WHERE pedido_id = $1', [pedido_id]);
    const items = itemsQuery.rows;

    // Crear line items para Stripe
    const line_items = items.map((item) => ({
      price_data: {
        currency: 'mxn',
        product_data: {
          name: item.nombre_servicio,
          description: `Servicio de lavandería para el pedido ${pedido.codigo_seguimiento}`
        },
        unit_amount: Math.round(Number(item.precio_unitario) * 100) // Centavos
      },
      quantity: Math.max(1, Math.round(Number(item.cantidad)))
    }));

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:4321';

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: pedido.cliente_email,
      line_items,
      success_url: `${clientUrl}/seguimiento?codigo=${pedido.codigo_seguimiento}&pago=exito`,
      cancel_url: `${clientUrl}/seguimiento?codigo=${pedido.codigo_seguimiento}&pago=cancelado`,
      metadata: {
        pedido_id: pedido.id,
        codigo_seguimiento: pedido.codigo_seguimiento
      }
    });

    // Registrar o actualizar registro de pago en estado 'pendiente'
    await db.query(
      `INSERT INTO pagos (pedido_id, stripe_session_id, monto, moneda, estado, metadata)
       VALUES ($1, $2, $3, 'mxn', 'pendiente', $4)
       ON CONFLICT (stripe_session_id) DO UPDATE SET actualizado_en = CURRENT_TIMESTAMP`,
      [pedido.id, session.id, pedido.total, JSON.stringify({ session_url: session.url })]
    );

    res.json({
      sessionId: session.id,
      url: session.url
    });
  } catch (error) {
    console.error('Error al generar Checkout Session de Stripe:', error);
    res.status(500).json({ error: 'Error al iniciar proceso de pago' });
  }
});

// Manejador del Webhook de Stripe (recibe eventos en crudo / raw)
const handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    if (endpointSecret) {
      event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    } else {
      event = req.body; // Fallback si no hay secret configurado localmente
    }
  } catch (err) {
    console.error(`Webhook signature verification failed:`, err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Procesar eventos de Stripe
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const pedidoId = session.metadata?.pedido_id;
    const paymentIntentId = session.payment_intent;

    try {
      await db.query(
        `UPDATE pagos
         SET estado = 'completado',
             stripe_payment_intent_id = $1,
             actualizado_en = CURRENT_TIMESTAMP
         WHERE stripe_session_id = $2`,
        [paymentIntentId, session.id]
      );

      if (pedidoId) {
        // Registrar en historial del pedido
        await db.query(
          `INSERT INTO seguimiento_historial (pedido_id, estado, descripcion)
           VALUES ($1, 'pago_completado', 'Pago en línea acreditado exitosamente vía Stripe.')`,
          [pedidoId]
        );
      }
      console.log(`[Stripe Webhook] Pago confirmado para la sesión: ${session.id}`);
    } catch (dbErr) {
      console.error('[Stripe Webhook] Error actualizando BD:', dbErr);
    }
  }

  res.json({ received: true });
};

module.exports = {
  router,
  handleWebhook
};
