import { Router } from 'express';
import { pool } from '../../config/db.js';
import { stripe } from '../../config/stripe.js';

const router = Router();

// POST /api/webhooks/stripe (recibe express.raw)
router.post('/stripe', async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;

    try {
        event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
        console.error('Firma de webhook Stripe inválida:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    const client = await pool.connect();

    try {
        if (event.type === 'checkout.session.completed') {
            const session = event.data.object;
            const idPedido = Number(session.metadata?.id_pedido);

            await client.query('BEGIN');

            await client.query(
                `UPDATE pago
         SET estado_pago = 'PAGADO',
             referencia_externa = $1,
             fecha_pago = CURRENT_TIMESTAMP
         WHERE id_pedido = $2`,
                [session.payment_intent || session.id, idPedido]
            );

            await client.query(
                `UPDATE pedido
         SET estado_actual = 'PENDIENTE_RECOLECCION'
         WHERE id_pedido = $1 AND estado_actual = 'PENDIENTE_PAGO'`,
                [idPedido]
            );

            await client.query(
                `INSERT INTO historial_estado (id_pedido, id_administrador, estado_anterior, estado_nuevo)
         VALUES ($1, NULL, 'PENDIENTE_PAGO', 'PENDIENTE_RECOLECCION')`,
                [idPedido]
            );

            await client.query('COMMIT');
        }

        if (event.type === 'checkout.session.expired') {
            const session = event.data.object;
            const idPedido = Number(session.metadata?.id_pedido);

            await client.query('BEGIN');
            await client.query(`UPDATE pago SET estado_pago = 'FALLIDO' WHERE id_pedido = $1`, [idPedido]);
            await client.query(`UPDATE pedido SET estado_actual = 'CANCELADO' WHERE id_pedido = $1`, [idPedido]);
            await client.query('COMMIT');
        }

        res.json({ received: true });
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error procesando evento Stripe:', error);
        res.status(500).json({ message: 'Error interno al procesar webhook' });
    } finally {
        client.release();
    }
});

export default router;