# Lavandería Express 🧺⚡

Plataforma full-stack moderna para servicios de lavandería, tintorería, planchado y cuidado de calzado con recolección y entrega a domicilio, pagos mediante Stripe y seguimiento anónimo en tiempo real.

---

## 📁 Arquitectura del Proyecto

```
lavanderia-express/
├── .gitignore
├── README.md
├── database/
│   └── schema.sql              # DDL completo PostgreSQL (incluye tabla pagos para Stripe)
├── backend/                    # API Express desplegable en Render
│   ├── .env                    # Configuración de variables de entorno
│   ├── package.json
│   └── src/
│       ├── config/
│       │   ├── db.js           # Conexión PostgreSQL (Neon SSL / Local)
│       │   └── stripe.js       # SDK oficial de Stripe
│       ├── middlewares/
│       │   ├── auth.js         # Autenticación y verificación JWT para el admin
│       │   └── rateLimit.js    # Rate limiting para seguimiento anónimo y API
│       ├── modules/
│       │   ├── catalogo/       # Catálogo de servicios y precios
│       │   ├── agenda/         # Franjas horarias y disponibilidad
│       │   ├── pedidos/        # Creación y cálculo de pedidos
│       │   ├── pagos/          # Stripe Checkout Session + Webhook Raw
│       │   ├── seguimiento/    # Trazabilidad y consulta pública con privacidad
│       │   └── admin/          # Métricas, login y cambio de estados
│       └── app.js              # Entrypoint Express, CORS y middleware Webhook
└── frontend/                   # Aplicación en Astro + React (desplegable en Vercel)
    ├── .env
    ├── package.json
    ├── astro.config.mjs        # Adaptador para Vercel
    └── src/
        ├── layouts/
        │   └── Layout.astro    # Layout global responsivo y SEO-ready
        ├── components/         # Islas interactivas en React
        │   ├── FormularioPedido.tsx   # Cotizador y pasarela directa a Stripe
        │   ├── RastrearPedido.tsx     # Timeline visual de estados del pedido
        │   └── PanelAdmin.tsx         # Dashboard administrativo autenticado
        └── pages/
            ├── index.astro            # Landing page informativa
            ├── pedido.astro           # Página de cotización y agendamiento
            ├── seguimiento.astro      # Consulta pública de estado del pedido
            └── admin/
                └── index.astro        # Portal administrativo
```

---

## 🚀 Despliegue en Producción

### 1. Base de Datos (Neon PostgreSQL)
1. Crea un proyecto en [Neon.tech](https://neon.tech).
2. Ejecuta el archivo `database/schema.sql` en el SQL Editor de Neon.
3. Copia tu `DATABASE_URL` (incluye `?sslmode=require`).

### 2. Backend (Render)
1. En [Render.com](https://render.com), crea un **Web Service**.
2. Configura el **Root Directory** como `backend`.
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Configura las variables de entorno en Render:
   - `DATABASE_URL`: Tu conexión de Neon.
   - `PGSSL`: `true`
   - `STRIPE_SECRET_KEY`: `sk_live_...` (o `sk_test_...`)
   - `STRIPE_WEBHOOK_SECRET`: `whsec_...` (Webhook URL: `https://tu-backend.onrender.com/api/pagos/webhook`)
   - `JWT_SECRET`: Llave segura para tokens.
   - `CLIENT_URL`: URL del frontend en Vercel (`https://tu-frontend.vercel.app`).

### 3. Frontend (Vercel)
1. En [Vercel](https://vercel.com), importa el repositorio.
2. Configura el **Root Directory** como `frontend`.
3. Vercel detectará automáticamente **Astro**.
4. Agrega la variable de entorno:
   - `PUBLIC_API_URL`: `https://tu-backend.onrender.com/api`
