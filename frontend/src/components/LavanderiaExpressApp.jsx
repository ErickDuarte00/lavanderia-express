import React, { useState, useEffect, useMemo } from 'react';
import {
  Shirt,
  Truck,
  Clock,
  ShieldCheck,
  Search,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Plus,
  Minus,
  ShoppingBag,
  CreditCard,
  Banknote,
  Copy,
  Check,
  MapPin,
  Calendar,
  UserCheck,
  LogOut,
  Settings,
  ClipboardList,
  Tag,
  ChevronRight,
  ChevronLeft,
  History,
  Sparkles,
  Info,
  Eye,
  Menu,
  X,
  Trash2
} from 'lucide-react';
import { api } from '../lib/api.js';

// ============================================================================
// CONSTANTES DE NEGOCIO (Alineadas a la BD PostgreSQL y ERS IEEE 830)
// ============================================================================

const ESTADOS_TIMELINE = [
  'PENDIENTE_RECOLECCION',
  'RECOLECTADO',
  'EN_LAVADO',
  'LISTO',
  'EN_ENTREGA',
  'ENTREGADO'
];

const ESTADOS_ADMIN = [
  'PENDIENTE_PAGO',
  'PENDIENTE_RECOLECCION',
  'RECOLECTADO',
  'EN_LAVADO',
  'LISTO',
  'EN_ENTREGA',
  'ENTREGADO',
  'CANCELADO'
];

const LABELS_ESTADO = {
  PENDIENTE_PAGO: 'Pendiente de pago',
  PENDIENTE_RECOLECCION: 'Pendiente de recolección',
  RECOLECTADO: 'Recolectado',
  EN_LAVADO: 'En lavado',
  LISTO: 'Listo',
  EN_ENTREGA: 'En entrega',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado'
};

const formatMXN = (amount) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2
  }).format(Number(amount || 0)) + ' MXN';

const formatFechaCorta = (fechaStr) => (fechaStr ? String(fechaStr).slice(0, 10) : '');
const formatHoraCorta = (horaStr) => (horaStr ? String(horaStr).slice(0, 5) : '');

const etiquetaFecha = (fechaISO) => {
  if (!fechaISO) return '';
  const ahora = new Date();
  const toLocalISO = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const hoy = toLocalISO(ahora);
  const mananaDate = new Date(ahora);
  mananaDate.setDate(ahora.getDate() + 1);
  const manana = toLocalISO(mananaDate);

  if (fechaISO === hoy) return `Hoy (${fechaISO})`;
  if (fechaISO === manana) return `Mañana (${fechaISO})`;
  return fechaISO;
};

const inferirIconoServicio = (nombre = '') => {
  const n = nombre.toLowerCase();
  if (n.includes('domicilio') || n.includes('recolecci')) return 'truck';
  if (n.includes('edred')) return 'sparkles';
  return 'shirt';
};

const esServicioEnvio = (srv) => {
  const n = (srv?.nombre || '').toLowerCase();
  return n.includes('domicilio') || (n.includes('recolecci') && n.includes('entrega'));
};

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================

export default function LavanderiaExpressApp() {
  // Navegación global: 'inicio' | 'pedido' | 'confirmacion' | 'seguimiento' | 'admin'
  const [vistaActual, setVistaActual] = useState('inicio');
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  // Datos públicos reales desde API
  const [servicios, setServicios] = useState([]);
  const [zonas, setZonas] = useState([]);
  const [franjasActivas, setFranjasActivas] = useState([]);
  const [cargandoPublico, setCargandoPublico] = useState(true);
  const [errorPublico, setErrorPublico] = useState('');

  // Carrito de compras del cliente invitado: { [id_servicio]: cantidad }
  const [carrito, setCarrito] = useState({});

  // Referencia local en dispositivo (IC-01 / OR-02: solo folio, nunca datos privados)
  const [folioRecienteDispositivo, setFolioRecienteDispositivo] = useState('');
  const [ultimoPedidoConfirmado, setUltimoPedidoConfirmado] = useState(null);
  const [bannerStripe, setBannerStripe] = useState(null);

  // Autenticación del encargado (RF-02, RF-03)
  const [adminAutenticado, setAdminAutenticado] = useState(false);
  const [adminInfo, setAdminInfo] = useState(null);

  // Carga inicial de datos públicos y retorno desde Stripe
  useEffect(() => {
    const savedFolio = localStorage.getItem('le_ultimo_folio');
    if (savedFolio) {
      setFolioRecienteDispositivo(savedFolio);
    }

    const tokenAdmin = localStorage.getItem('le_admin_token');
    if (tokenAdmin) {
      setAdminAutenticado(true);
    }

    const params = new URLSearchParams(window.location.search);
    const pagoStatus = params.get('pago');
    const folioUrl = params.get('folio');
    if (pagoStatus && folioUrl) {
      setBannerStripe({ tipo: pagoStatus, folio: folioUrl });
      setFolioRecienteDispositivo(folioUrl);
      setVistaActual('seguimiento');
      window.history.replaceState({}, '', '/');
    }

    cargarDatosPublicos();
  }, []);

  async function cargarDatosPublicos() {
    setCargandoPublico(true);
    setErrorPublico('');
    try {
      const [srvData, zonasData, franjasData] = await Promise.all([
        api.getServicios(),
        api.getZonas(),
        api.getFranjasActivas()
      ]);
      setServicios(srvData.servicios || []);
      setZonas(zonasData.zonas || []);
      setFranjasActivas(franjasData.franjas || []);
    } catch (err) {
      setErrorPublico(err.message || 'No se pudo cargar el catálogo desde el servidor.');
    } finally {
      setCargandoPublico(false);
    }
  }

  const actualizarCantidadCarrito = (idServicio, delta) => {
    const idNum = Number(idServicio);
    setCarrito((prev) => {
      const actual = prev[idNum] || 0;
      const nueva = Math.max(0, actual + delta);
      const copia = { ...prev };
      if (nueva === 0) {
        delete copia[idNum];
      } else {
        copia[idNum] = nueva;
      }
      return copia;
    });
  };

  const servicioEnvio = useMemo(
    () => servicios.find((s) => esServicioEnvio(s)),
    [servicios]
  );

  const itemsCarrito = useMemo(() => {
    const base = Object.entries(carrito)
      .map(([idStr, cantidad]) => {
        const srv = servicios.find((s) => Number(s.id_servicio) === Number(idStr));
        if (!srv || esServicioEnvio(srv)) return null;
        const precioNum = Number(srv.precio);
        return {
          ...srv,
          id_servicio: Number(srv.id_servicio),
          precio: precioNum,
          cantidad,
          subtotal: precioNum * cantidad
        };
      })
      .filter(Boolean);

    if (base.length > 0 && servicioEnvio) {
      const precioEnvio = Number(servicioEnvio.precio);
      base.push({
        ...servicioEnvio,
        id_servicio: Number(servicioEnvio.id_servicio),
        precio: precioEnvio,
        cantidad: 1,
        subtotal: precioEnvio,
        esEnvioObligatorio: true
      });
    }
    return base;
  }, [carrito, servicios, servicioEnvio]);

  const totalCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.subtotal, 0),
    [itemsCarrito]
  );

  const totalUnidadesCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.cantidad, 0),
    [itemsCarrito]
  );

  const navegarA = (vista) => {
    setVistaActual(vista);
    setMenuMovilAbierto(false);
    if (vista === 'pedido' || vista === 'inicio') {
      cargarDatosPublicos();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* BARRA SUPERIOR DE CONTEXTO Y NAVEGACIÓN (Separación Pública vs Privada RF-03) */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
        <div className="bg-slate-900 text-slate-200 text-xs py-1.5 px-4">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Plataforma <strong>Lavandería Express</strong> — Servicio a Domicilio (Precios en MXN)
            </span>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 hidden sm:inline">Cambiar vista rápida:</span>
              <button
                onClick={() => navegarA('inicio')}
                className={`px-2.5 py-0.5 rounded text-xs font-medium transition ${
                  vistaActual !== 'admin'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Zona Pública (Cliente Invitado)
              </button>
              <button
                onClick={() => navegarA('admin')}
                className={`px-2.5 py-0.5 rounded text-xs font-medium transition flex items-center gap-1 ${
                  vistaActual === 'admin'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Lock className="w-3 h-3" />
                Panel Encargado {adminAutenticado ? '(Activo)' : ''}
              </button>
            </div>
          </div>
        </div>

        {/* Navbar Principal */}
        <nav className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <button
            onClick={() => navegarA('inicio')}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm group-hover:bg-sky-700 transition">
              <Shirt className="w-6 h-6" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900 block leading-none">
                Lavandería Express
              </span>
              <span className="text-xs text-sky-600 font-medium">
                Recolección y entrega a domicilio
              </span>
            </div>
          </button>

          {/* Enlaces Desktop */}
          <div className="hidden md:flex items-center gap-2">
            <button
              onClick={() => navegarA('inicio')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                vistaActual === 'inicio'
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Catálogo de Servicios
            </button>
            <button
              onClick={() => navegarA('pedido')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                vistaActual === 'pedido'
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Hacer Pedido
              {totalUnidadesCarrito > 0 && (
                <span className="bg-sky-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                  {totalUnidadesCarrito}
                </span>
              )}
            </button>
            <button
              onClick={() => navegarA('seguimiento')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                vistaActual === 'seguimiento'
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Search className="w-4 h-4" />
              Rastrear Pedido
            </button>
            <div className="h-5 w-px bg-slate-200 mx-1" />
            <button
              onClick={() => navegarA('admin')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
                vistaActual === 'admin'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              {adminAutenticado ? 'Panel Admin' : 'Acceso Encargado'}
            </button>
          </div>

          {/* Botón Menú Móvil */}
          <button
            onClick={() => setMenuMovilAbierto(!menuMovilAbierto)}
            className="md:hidden p-2.5 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Abrir menú"
          >
            {menuMovilAbierto ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </nav>

        {/* Menú Desplegable Móvil */}
        {menuMovilAbierto && (
          <div className="md:hidden bg-white border-t border-slate-200 px-4 py-3 space-y-1.5 shadow-lg">
            <button
              onClick={() => navegarA('inicio')}
              className="w-full text-left px-4 py-3 rounded-lg text-sm font-medium hover:bg-slate-100 block"
            >
              Catálogo de Servicios
            </button>
            <button
              onClick={() => navegarA('pedido')}
              className="w-full text-left px-4 py-3 rounded-lg text-sm font-medium hover:bg-slate-100 flex items-center justify-between"
            >
              <span>Hacer Pedido sin Cuenta</span>
              {totalUnidadesCarrito > 0 && (
                <span className="bg-sky-600 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                  {totalUnidadesCarrito}
                </span>
              )}
            </button>
            <button
              onClick={() => navegarA('seguimiento')}
              className="w-full text-left px-4 py-3 rounded-lg text-sm font-medium hover:bg-slate-100 block"
            >
              Rastrear Pedido (Código Privado)
            </button>
            <button
              onClick={() => navegarA('admin')}
              className="w-full text-left px-4 py-3 rounded-lg text-sm font-semibold text-amber-700 bg-amber-50 block"
            >
              Acceso Encargado / Administración
            </button>
          </div>
        )}
      </header>

      {/* CONTENIDO PRINCIPAL POR VISTA */}
      <main className="flex-1">
        {vistaActual === 'inicio' && (
          <VistaInicioCatalogo
            servicios={servicios}
            cargando={cargandoPublico}
            error={errorPublico}
            reintentar={cargarDatosPublicos}
            carrito={carrito}
            actualizarCantidad={actualizarCantidadCarrito}
            itemsCarrito={itemsCarrito}
            totalCarrito={totalCarrito}
            totalUnidades={totalUnidadesCarrito}
            folioReciente={folioRecienteDispositivo}
            irAPedido={() => navegarA('pedido')}
            irASeguimiento={() => navegarA('seguimiento')}
          />
        )}

        {vistaActual === 'pedido' && (
          <VistaGuestCheckout
            servicios={servicios}
            zonas={zonas}
            franjasActivas={franjasActivas}
            carrito={carrito}
            actualizarCantidad={actualizarCantidadCarrito}
            itemsCarrito={itemsCarrito}
            totalCarrito={totalCarrito}
            onPedidoConfirmado={(pedidoConfirmado) => {
              localStorage.setItem('le_ultimo_folio', pedidoConfirmado.numero_pedido);
              setFolioRecienteDispositivo(pedidoConfirmado.numero_pedido);
              setUltimoPedidoConfirmado(pedidoConfirmado);
              setCarrito({});
              cargarDatosPublicos();
              navegarA('confirmacion');
            }}
            volverCatalogo={() => navegarA('inicio')}
          />
        )}

        {vistaActual === 'confirmacion' && (
          <VistaConfirmacionPedido
            pedido={ultimoPedidoConfirmado}
            franjas={franjasActivas}
            irASeguimiento={() => navegarA('seguimiento')}
            irAInicio={() => navegarA('inicio')}
          />
        )}

        {vistaActual === 'seguimiento' && (
          <VistaSeguimientoAnonimo
            folioReciente={folioRecienteDispositivo}
            ultimoPedido={ultimoPedidoConfirmado}
            bannerStripe={bannerStripe}
            cerrarBannerStripe={() => setBannerStripe(null)}
          />
        )}

        {vistaActual === 'admin' && (
          <VistaPanelAdministrativo
            autenticado={adminAutenticado}
            adminInfo={adminInfo}
            onLoginSuccess={(adminData) => {
              setAdminInfo(adminData);
              setAdminAutenticado(true);
            }}
            onLogout={() => {
              localStorage.removeItem('le_admin_token');
              setAdminAutenticado(false);
              setAdminInfo(null);
              navegarA('inicio');
            }}
            onCatalogoActualizado={cargarDatosPublicos}
          />
        )}
      </main>

      {/* PIE DE PÁGINA */}
      <footer className="bg-white border-t border-slate-200 py-6 px-4 mt-12">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">Lavandería Express — Hidalgo del Parral, Chihuahua</p>
            <p>Operación sin registro de cuentas (Guest Checkout) y seguimiento anónimo protegido.</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Privacidad de datos protegida
            </span>
            <span>Moneda: MXN</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ============================================================================
// 1. VISTA INICIO Y CATÁLOGO (/)
// ============================================================================

function VistaInicioCatalogo({
  servicios,
  cargando,
  error,
  reintentar,
  carrito,
  actualizarCantidad,
  itemsCarrito,
  totalCarrito,
  totalUnidades,
  folioReciente,
  irAPedido,
  irASeguimiento
}) {
  return (
    <div className="pb-24">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-sky-700 via-sky-600 to-slate-800 text-white py-12 md:py-16 px-4">
        <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-xs font-medium text-sky-100">
              <CheckCircle2 className="w-4 h-4 text-sky-300" />
              Sin crear cuentas ni contraseñas • Pedido en 2 minutos
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              Tu ropa limpia y lista a domicilio, sin filas ni registros.
            </h1>
            <p className="text-sky-100 text-base sm:text-lg max-w-2xl leading-relaxed">
              Selecciona tus servicios, elige el horario de recolección y entrega que mejor te acomode y consulta el avance en tiempo real con tu código privado.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={irAPedido}
                className="px-6 py-3.5 rounded-xl bg-white text-sky-800 font-bold text-sm sm:text-base shadow-lg hover:bg-sky-50 transition flex items-center justify-center gap-2"
              >
                <Truck className="w-5 h-5 text-sky-600" />
                Solicitar Recolección
              </button>
              <button
                onClick={irASeguimiento}
                className="px-6 py-3.5 rounded-xl bg-sky-800/70 hover:bg-sky-800 text-white border border-sky-400/40 font-semibold text-sm sm:text-base transition flex items-center justify-center gap-2"
              >
                <Search className="w-5 h-5" />
                Consultar mi Pedido
              </button>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-6 space-y-4">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-sky-300" />
                ¿Cómo funciona el servicio?
              </h2>
              <ul className="space-y-3 text-sm text-sky-50">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-sky-500 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>Elige tus cargas, edredones o planchado desde el catálogo transparente en MXN.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-sky-500 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>Indica tu domicilio dentro de nuestra cobertura urbana y aparta tu franja horaria.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-sky-500 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>Recibe tu <strong>Número de Pedido</strong> y <strong>Código Privado</strong> para rastrear sin iniciar sesión.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 mt-8 space-y-8">
        {/* Banner Discreto de Referencia Local (Cumplimiento IC-01 y OR-02) */}
        {folioReciente && (
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  Pedido reciente detectado en este navegador: <span className="font-mono text-sky-700">{folioReciente}</span>
                </p>
                <p className="text-xs text-slate-600">
                  Por tu privacidad, necesitarás ingresar tu código privado para ver los detalles.
                </p>
              </div>
            </div>
            <button
              onClick={irASeguimiento}
              className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition shrink-0"
            >
              Verificar estado
            </button>
          </div>
        )}

        {/* Catálogo de Servicios Activos desde PostgreSQL (RF-04) */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Catálogo de Servicios y Tarifas</h2>
              <p className="text-sm text-slate-600">
                Tarifas fijas por carga o modalidad sin pesajes ocultos. Selecciona lo que necesitas:
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 bg-slate-200/70 px-3 py-1 rounded-full self-start sm:self-auto">
              Mostrando {servicios.length} servicios disponibles
            </span>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
              <p className="text-sm text-red-800 font-medium">{error}</p>
              <button
                onClick={reintentar}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition"
              >
                Reintentar conexión
              </button>
            </div>
          )}

          {cargando ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="bg-white rounded-2xl border border-slate-200 p-5 h-40 animate-pulse" />
              ))}
            </div>
          ) : !error && servicios.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
              <p className="font-semibold text-slate-800">No hay servicios activos en este momento</p>
              <p className="text-sm text-slate-500">Por favor intenta más tarde o consulta al encargado.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {servicios.map((srv) => {
                const idSrv = Number(srv.id_servicio);
                const cantidad = carrito[idSrv] || 0;
                const icono = inferirIconoServicio(srv.nombre);
                return (
                  <div
                    key={idSrv}
                    className={`bg-white rounded-2xl border p-5 transition flex flex-col justify-between gap-4 ${
                      cantidad > 0
                        ? 'border-sky-500 ring-2 ring-sky-500/15 shadow-md'
                        : 'border-slate-200 hover:border-slate-300 shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="p-2 rounded-lg bg-sky-50 text-sky-600">
                            {icono === 'truck' ? (
                              <Truck className="w-5 h-5" />
                            ) : icono === 'sparkles' ? (
                              <Sparkles className="w-5 h-5" />
                            ) : (
                              <Shirt className="w-5 h-5" />
                            )}
                          </span>
                          <h3 className="font-bold text-slate-900 text-base sm:text-lg leading-snug">
                            {srv.nombre}
                          </h3>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {srv.descripcion}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-lg font-extrabold text-slate-900 block">
                          {formatMXN(srv.precio)}
                        </span>
                        <span className="text-xs text-slate-400">por unidad</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      {esServicioEnvio(srv) ? (
                        <div className="w-full py-2.5 px-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 font-semibold text-xs text-center">
                          Incluido automáticamente en todo pedido a domicilio
                        </div>
                      ) : cantidad === 0 ? (
                        <button
                          onClick={() => actualizarCantidad(idSrv, 1)}
                          className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-sky-600 text-slate-800 hover:text-white font-semibold text-sm transition flex items-center justify-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          Agregar al pedido
                        </button>
                      ) : (
                        <div className="w-full flex items-center justify-between bg-sky-50 rounded-xl p-1.5 border border-sky-200">
                          <button
                            onClick={() => actualizarCantidad(idSrv, -1)}
                            className="w-10 h-10 rounded-lg bg-white text-slate-700 hover:bg-slate-100 flex items-center justify-center shadow-sm transition"
                            aria-label="Disminuir cantidad"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <div className="text-center">
                            <span className="font-bold text-sky-900 text-sm block">
                              {cantidad} {cantidad === 1 ? 'seleccionado' : 'seleccionados'}
                            </span>
                            <span className="text-xs text-sky-700 font-medium">
                              Subtotal: {formatMXN(Number(srv.precio) * cantidad)}
                            </span>
                          </div>
                          <button
                            onClick={() => actualizarCantidad(idSrv, 1)}
                            className="w-10 h-10 rounded-lg bg-sky-600 text-white hover:bg-sky-700 flex items-center justify-center shadow-sm transition"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Barra Flotante Inferior cuando el carrito tiene artículos */}
      {totalUnidades > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] px-4 py-3.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center relative">
                <ShoppingBag className="w-5 h-5" />
                <span className="absolute -top-1.5 -right-1.5 bg-slate-900 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {totalUnidades}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">
                  {itemsCarrito.length} {itemsCarrito.length === 1 ? 'concepto' : 'conceptos'} en tu solicitud
                </p>
                <p className="text-base sm:text-lg font-extrabold text-slate-900">
                  Total estimado: {formatMXN(totalCarrito)}
                </p>
              </div>
            </div>
            <button
              onClick={irAPedido}
              className="px-5 sm:px-7 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-md transition flex items-center gap-2"
            >
              Continuar Pedido
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. VISTA GUEST CHECKOUT / CREACIÓN DE PEDIDO (/pedido)
// ============================================================================

function VistaGuestCheckout({
  servicios,
  zonas,
  franjasActivas,
  carrito,
  actualizarCantidad,
  itemsCarrito,
  totalCarrito,
  onPedidoConfirmado,
  volverCatalogo
}) {
  const [paso, setPaso] = useState(1);

  // Datos del formulario
  const [descripcionRopa, setDescripcionRopa] = useState('');
  const [nombreContacto, setNombreContacto] = useState('');
  const [telefono, setTelefono] = useState('');
  const [zonaSeleccionada, setZonaSeleccionada] = useState('');
  const [calleNumero, setCalleNumero] = useState('');
  const [referencias, setReferencias] = useState('');

  // Fechas dinámicas según franjas activas en BD
  const fechasRecoleccion = useMemo(() => {
    const setF = new Set(
      franjasActivas.filter((f) => f.tipo === 'RECOLECCION').map((f) => formatFechaCorta(f.fecha))
    );
    return Array.from(setF).sort();
  }, [franjasActivas]);

  const fechasEntrega = useMemo(() => {
    const setF = new Set(
      franjasActivas.filter((f) => f.tipo === 'ENTREGA').map((f) => formatFechaCorta(f.fecha))
    );
    return Array.from(setF).sort();
  }, [franjasActivas]);

  const [fechaRecogida, setFechaRecogida] = useState('');
  const [idFranjaRecogida, setIdFranjaRecogida] = useState(null);
  const [fechaEntrega, setFechaEntrega] = useState('');
  const [idFranjaEntrega, setIdFranjaEntrega] = useState(null);

  const [modalidadPago, setModalidadPago] = useState('EFECTIVO');
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);

  // Modal Simulador Stripe Checkout (cuando el backend opera sin llave real de Stripe)
  const [pedidoSandboxPendiente, setPedidoSandboxPendiente] = useState(null);
  const [procesandoSandbox, setProcesandoSandbox] = useState(false);
  const [errorStripe, setErrorStripe] = useState('');
  const [stripeEmail, setStripeEmail] = useState('');
  const [stripeCardNumber, setStripeCardNumber] = useState('4242 4242 4242 4242');
  const [stripeExpiry, setStripeExpiry] = useState('12/28');
  const [stripeCvc, setStripeCvc] = useState('424');
  const [stripeCardName, setStripeCardName] = useState('');
  const [stripePostal, setStripePostal] = useState('33800');

  // Inicializar zona y fechas por defecto cuando llegan desde BD
  useEffect(() => {
    if (!zonaSeleccionada && zonas.length > 0) {
      setZonaSeleccionada(String(zonas[0].id_zona));
    }
  }, [zonas, zonaSeleccionada]);

  useEffect(() => {
    if (!fechaRecogida && fechasRecoleccion.length > 0) {
      setFechaRecogida(fechasRecoleccion[0]);
    }
  }, [fechasRecoleccion, fechaRecogida]);

  useEffect(() => {
    if (!fechaEntrega && fechasEntrega.length > 0) {
      setFechaEntrega(fechasEntrega[0]);
    }
  }, [fechasEntrega, fechaEntrega]);

  const fueraDeCobertura = zonaSeleccionada === 'FUERA';

  const franjasRecogidaDisponibles = useMemo(
    () =>
      franjasActivas.filter(
        (f) => f.tipo === 'RECOLECCION' && formatFechaCorta(f.fecha) === fechaRecogida
      ),
    [franjasActivas, fechaRecogida]
  );

  const franjasEntregaDisponibles = useMemo(
    () =>
      franjasActivas.filter(
        (f) => f.tipo === 'ENTREGA' && formatFechaCorta(f.fecha) === fechaEntrega
      ),
    [franjasActivas, fechaEntrega]
  );

  const validarPaso = (numPaso) => {
    const nuevosErrores = {};

    if (numPaso === 1) {
      if (itemsCarrito.length === 0) {
        nuevosErrores.carrito = 'Debes seleccionar al menos un servicio del catálogo para continuar.';
      }
    }

    if (numPaso === 2) {
      if (!nombreContacto.trim() || nombreContacto.trim().length < 3) {
        nuevosErrores.nombreContacto = 'Ingresa tu nombre completo (mínimo 3 caracteres).';
      }
      if (!telefono.trim() || telefono.replace(/\D/g, '').length < 10) {
        nuevosErrores.telefono = 'Ingresa un teléfono de contacto válido a 10 dígitos.';
      }
      if (fueraDeCobertura || !zonaSeleccionada) {
        nuevosErrores.zona = 'Lo sentimos, la ubicación está fuera de nuestra zona urbana de cobertura.';
      }
      if (!calleNumero.trim() || calleNumero.trim().length < 3) {
        nuevosErrores.calleNumero = 'Ingresa la calle y número exterior/interior del domicilio.';
      }
    }

    if (numPaso === 3) {
      if (!idFranjaRecogida) {
        nuevosErrores.franjaRecogida = 'Selecciona una franja horaria disponible para la recolección.';
      }
      if (!idFranjaEntrega) {
        nuevosErrores.franjaEntrega = 'Selecciona una franja horaria disponible para la entrega.';
      }
      if (fechaEntrega && fechaRecogida && fechaEntrega < fechaRecogida) {
        nuevosErrores.fechaEntrega = 'La fecha de entrega no puede ser anterior a la recolección.';
      }
    }

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const avanzarPaso = () => {
    if (validarPaso(paso)) {
      setPaso((p) => Math.min(4, p + 1));
    }
  };

  const manejarConfirmacion = async () => {
    if (!validarPaso(1) || !validarPaso(2) || !validarPaso(3)) return;

    setEnviando(true);
    setErrores({});

    try {
      const zonaObj = zonas.find((z) => Number(z.id_zona) === Number(zonaSeleccionada));
      const payload = {
        nombre_contacto: nombreContacto.trim(),
        telefono: telefono.trim(),
        calle_numero: calleNumero.trim(),
        colonia: zonaObj ? zonaObj.nombre_zona : 'Centro',
        referencias: referencias.trim() || null,
        id_zona: Number(zonaSeleccionada),
        id_franja_recogida: Number(idFranjaRecogida),
        id_franja_entrega: Number(idFranjaEntrega),
        descripcion_ropa: descripcionRopa.trim() || null,
        modalidad_pago: modalidadPago,
        items: itemsCarrito.map((i) => ({
          id_servicio: Number(i.id_servicio),
          cantidad: i.cantidad
        }))
      };

      const res = await api.crearPedido(payload);
      const pedidoCreado = {
        ...res.pedido,
        id_franja_recogida: Number(idFranjaRecogida),
        id_franja_entrega: Number(idFranjaEntrega),
        estado_pago: modalidadPago === 'EFECTIVO' ? 'PENDIENTE' : 'PENDIENTE'
      };

      // Caso 1: Stripe Checkout real configurado con clave real
      if (modalidadPago === 'STRIPE' && pedidoCreado.checkout_url) {
        localStorage.setItem('le_ultimo_folio', pedidoCreado.numero_pedido);
        sessionStorage.setItem(`le_code_${pedidoCreado.numero_pedido}`, pedidoCreado.codigo_privado);
        window.location.href = pedidoCreado.checkout_url;
        return;
      }

      // Caso 2: Stripe Sandbox local (sin API key real en .env) -> Abrir Modal Simulador conectado al backend
      if (modalidadPago === 'STRIPE' && pedidoCreado.stripe_sandbox) {
        setErrorStripe('');
        setPedidoSandboxPendiente(pedidoCreado);
        return;
      }

      // Caso 3: Efectivo -> Confirmación inmediata
      onPedidoConfirmado(pedidoCreado);
    } catch (err) {
      setErrores({ general: err.message || 'No se pudo registrar el pedido.' });
    } finally {
      setEnviando(false);
    }
  };

  const simularResultadoStripe = async (aprobado) => {
    if (!pedidoSandboxPendiente) return;
    setProcesandoSandbox(true);
    setErrorStripe('');

    try {
      const res = await api.confirmarStripeSandbox(
        pedidoSandboxPendiente.numero_pedido,
        pedidoSandboxPendiente.codigo_privado,
        aprobado
      );
      const pedidoFinal = {
        ...pedidoSandboxPendiente,
        estado_actual: res.estado_actual,
        estado_pago: res.estado_pago
      };
      setPedidoSandboxPendiente(null);
      onPedidoConfirmado(pedidoFinal);
    } catch (err) {
      setErrorStripe(err.message);
      if (!aprobado) {
        // El pedido declinado quedó cancelado en BD; si vuelve a intentar Stripe se crea uno nuevo al cerrar.
      }
    } finally {
      setProcesandoSandbox(false);
    }
  };

  const pasosInfo = [
    { num: 1, titulo: 'Servicios' },
    { num: 2, titulo: 'Domicilio' },
    { num: 3, titulo: 'Horarios' },
    { num: 4, titulo: 'Pago' }
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <button
            onClick={volverCatalogo}
            className="text-xs font-semibold text-sky-600 hover:text-sky-800 flex items-center gap-1 mb-1"
          >
            <ChevronLeft className="w-4 h-4" /> Volver al catálogo
          </button>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Solicitar Servicio sin Cuenta
          </h1>
          <p className="text-sm text-slate-600">
            Completa los 4 pasos. Al confirmar recibirás tu folio y código privado de seguimiento.
          </p>
        </div>
      </div>

      {/* Stepper Visual */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-6 shadow-sm">
        <div className="grid grid-cols-4 gap-2">
          {pasosInfo.map((p) => {
            const activo = paso === p.num;
            const completado = paso > p.num;
            return (
              <button
                key={p.num}
                type="button"
                onClick={() => {
                  if (p.num < paso) setPaso(p.num);
                }}
                className={`flex flex-col sm:flex-row items-center justify-center gap-2 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                  activo
                    ? 'bg-sky-600 text-white shadow-sm'
                    : completado
                    ? 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                    : 'bg-slate-50 text-slate-400 cursor-default'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    activo
                      ? 'bg-white text-sky-700'
                      : completado
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {completado ? '✓' : p.num}
                </span>
                <span>{p.titulo}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errores.general && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 flex items-center gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errores.general}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
          {/* PASO 1 */}
          {paso === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">1. Revisa tus servicios y prendas</h2>
                <p className="text-sm text-slate-500">Ajusta las cantidades o añade indicaciones especiales sobre tu ropa.</p>
              </div>

              {errores.carrito && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3.5 rounded-xl flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{errores.carrito}</span>
                </div>
              )}

              <div className="space-y-3">
                {servicios.map((srv) => {
                  const idSrv = Number(srv.id_servicio);
                  const cant = carrito[idSrv] || 0;
                  const esEnvio = esServicioEnvio(srv);
                  return (
                    <div
                      key={idSrv}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <div>
                        <p className="font-semibold text-slate-800 text-sm">{srv.nombre}</p>
                        <p className="text-xs text-slate-500">{formatMXN(srv.precio)} c/u</p>
                      </div>
                      {esEnvio ? (
                        <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-sky-100 text-sky-800">
                          Incluido (1)
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => actualizarCantidad(idSrv, -1)}
                            disabled={cant === 0}
                            className="w-8 h-8 rounded-lg border border-slate-300 bg-white flex items-center justify-center disabled:opacity-40 hover:bg-slate-100"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center font-bold text-sm">{cant}</span>
                          <button
                            type="button"
                            onClick={() => actualizarCantidad(idSrv, 1)}
                            className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center hover:bg-sky-700"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Descripción de la ropa / indicaciones (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={descripcionRopa}
                  onChange={(e) => setDescripcionRopa(e.target.value)}
                  placeholder="Ej. 2 camisas blancas delicadas van en la carga, separar ropa oscura..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={avanzarPaso}
                  className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm flex items-center gap-2 transition"
                >
                  Siguiente: Domicilio
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* PASO 2 */}
          {paso === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">2. Contacto y Dirección de Recolección/Entrega</h2>
                <p className="text-sm text-slate-500">
                  Estos datos se asocian únicamente a esta solicitud sin crear una cuenta.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    value={nombreContacto}
                    onChange={(e) => setNombreContacto(e.target.value)}
                    placeholder="Ej. Laura Hernández"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                      errores.nombreContacto ? 'border-red-500 bg-red-50/40' : 'border-slate-300 focus:border-sky-500'
                    }`}
                  />
                  {errores.nombreContacto && (
                    <p className="text-xs text-red-600 mt-1">{errores.nombreContacto}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Teléfono / WhatsApp (10 dígitos) *
                  </label>
                  <input
                    type="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="Ej. 6271234567"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                      errores.telefono ? 'border-red-500 bg-red-50/40' : 'border-slate-300 focus:border-sky-500'
                    }`}
                  />
                  {errores.telefono && (
                    <p className="text-xs text-red-600 mt-1">{errores.telefono}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Colonia / Zona de Cobertura *
                </label>
                <select
                  value={zonaSeleccionada}
                  onChange={(e) => setZonaSeleccionada(e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none bg-white ${
                    fueraDeCobertura || errores.zona
                      ? 'border-red-500 bg-red-50/40 text-red-900'
                      : 'border-slate-300 focus:border-sky-500'
                  }`}
                >
                  {zonas.map((z) => (
                    <option key={z.id_zona} value={z.id_zona}>
                      {z.nombre_zona} {z.codigo_postal ? `(CP ${z.codigo_postal})` : ''} — Cobertura Activa
                    </option>
                  ))}
                  <option value="FUERA">Otra colonia / Periferia (Simular fuera de cobertura)</option>
                </select>

                {(fueraDeCobertura || errores.zona) && (
                  <div className="mt-2.5 bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-red-800 text-xs">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Ubicación fuera de cobertura</p>
                      <p className="mt-0.5">
                        Por el momento Lavandería Express solo realiza recolección y entrega en las zonas urbanas habilitadas. Selecciona una colonia activa para continuar.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Calle y número *
                </label>
                <input
                  type="text"
                  value={calleNumero}
                  onChange={(e) => setCalleNumero(e.target.value)}
                  placeholder="Ej. Calle 20 de Noviembre #412"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                    errores.calleNumero ? 'border-red-500 bg-red-50/40' : 'border-slate-300 focus:border-sky-500'
                  }`}
                />
                {errores.calleNumero && (
                  <p className="text-xs text-red-600 mt-1">{errores.calleNumero}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Referencias del domicilio (Opcional)
                </label>
                <input
                  type="text"
                  value={referencias}
                  onChange={(e) => setReferencias(e.target.value)}
                  placeholder="Ej. Casa blanca con reja negra, frente a parque"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPaso(1)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
                >
                  Atrás
                </button>
                <button
                  type="button"
                  onClick={avanzarPaso}
                  className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm flex items-center gap-2 transition"
                >
                  Siguiente: Horarios
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* PASO 3 */}
          {paso === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">3. Agenda tu Recolección y Entrega</h2>
                <p className="text-sm text-slate-500">
                  Las franjas muestran los lugares disponibles en tiempo real desde la base de datos.
                </p>
              </div>

              {/* Bloque Recolección */}
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-sky-600" />
                    Fecha y Franja de Recolección *
                  </label>
                  <select
                    value={fechaRecogida}
                    onChange={(e) => {
                      setFechaRecogida(e.target.value);
                      setIdFranjaRecogida(null);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {fechasRecoleccion.length === 0 ? (
                      <option value="">Sin fechas configuradas</option>
                    ) : (
                      fechasRecoleccion.map((f) => (
                        <option key={f} value={f}>{etiquetaFecha(f)}</option>
                      ))
                    )}
                  </select>
                </div>

                {franjasRecogidaDisponibles.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No hay franjas de recolección disponibles para esta fecha.</p>
                ) : (
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {franjasRecogidaDisponibles.map((f) => {
                      const disponibles = Number(f.disponibles ?? Math.max(0, f.capacidad_maxima - (f.ocupados || 0)));
                      const agotado = disponibles <= 0;
                      const seleccionado = Number(idFranjaRecogida) === Number(f.id_franja);

                      return (
                        <button
                          key={f.id_franja}
                          type="button"
                          disabled={agotado}
                          onClick={() => setIdFranjaRecogida(Number(f.id_franja))}
                          className={`p-3 rounded-xl border text-left transition ${
                            agotado
                              ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                              : seleccionado
                              ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                              : 'bg-white border-slate-200 hover:border-sky-400'
                          }`}
                        >
                          <p className="font-bold text-sm">
                            {formatHoraCorta(f.hora_inicio)} - {formatHoraCorta(f.hora_fin)}
                          </p>
                          <p
                            className={`text-xs mt-1 font-medium ${
                              agotado
                                ? 'text-red-600'
                                : seleccionado
                                ? 'text-sky-100'
                                : 'text-emerald-600'
                            }`}
                          >
                            {agotado ? 'Cupo agotado' : `${disponibles} de ${f.capacidad_maxima} lugares`}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
                {errores.franjaRecogida && (
                  <p className="text-xs text-red-600 font-medium">{errores.franjaRecogida}</p>
                )}
              </div>

              {/* Bloque Entrega */}
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    Fecha y Franja de Entrega *
                  </label>
                  <select
                    value={fechaEntrega}
                    onChange={(e) => {
                      setFechaEntrega(e.target.value);
                      setIdFranjaEntrega(null);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {fechasEntrega.length === 0 ? (
                      <option value="">Sin fechas configuradas</option>
                    ) : (
                      fechasEntrega.map((f) => (
                        <option key={f} value={f}>{etiquetaFecha(f)}</option>
                      ))
                    )}
                  </select>
                </div>

                {franjasEntregaDisponibles.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No hay franjas de entrega disponibles para esta fecha.</p>
                ) : (
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {franjasEntregaDisponibles.map((f) => {
                      const disponibles = Number(f.disponibles ?? Math.max(0, f.capacidad_maxima - (f.ocupados || 0)));
                      const agotado = disponibles <= 0;
                      const seleccionado = Number(idFranjaEntrega) === Number(f.id_franja);

                      return (
                        <button
                          key={f.id_franja}
                          type="button"
                          disabled={agotado}
                          onClick={() => setIdFranjaEntrega(Number(f.id_franja))}
                          className={`p-3 rounded-xl border text-left transition ${
                            agotado
                              ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                              : seleccionado
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-white border-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          <p className="font-bold text-sm">
                            {formatHoraCorta(f.hora_inicio)} - {formatHoraCorta(f.hora_fin)}
                          </p>
                          <p
                            className={`text-xs mt-1 font-medium ${
                              agotado
                                ? 'text-red-600'
                                : seleccionado
                                ? 'text-emerald-100'
                                : 'text-emerald-600'
                            }`}
                          >
                            {agotado ? 'Cupo agotado' : `${disponibles} de ${f.capacidad_maxima} lugares`}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
                {errores.franjaEntrega && (
                  <p className="text-xs text-red-600 font-medium">{errores.franjaEntrega}</p>
                )}
                {errores.fechaEntrega && (
                  <p className="text-xs text-red-600 font-medium">{errores.fechaEntrega}</p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPaso(2)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
                >
                  Atrás
                </button>
                <button
                  type="button"
                  onClick={avanzarPaso}
                  className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm flex items-center gap-2 transition"
                >
                  Siguiente: Modalidad de Pago
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* PASO 4 */}
          {paso === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">4. Elige tu Modalidad de Pago</h2>
                <p className="text-sm text-slate-500">
                  Puedes pagar en efectivo al recibir tu ropa limpia o pagar en línea con tarjeta mediante Stripe.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setModalidadPago('EFECTIVO')}
                  className={`w-full p-4 rounded-2xl border text-left transition flex items-start gap-4 ${
                    modalidadPago === 'EFECTIVO'
                      ? 'border-sky-600 bg-sky-50/70 ring-2 ring-sky-600/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Pago en Efectivo al Entregar</span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Sin anticipo
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Liquida el importe total ({formatMXN(totalCarrito)}) directamente al repartidor cuando te entregue tus prendas.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setModalidadPago('STRIPE')}
                  className={`w-full p-4 rounded-2xl border text-left transition flex items-start gap-4 ${
                    modalidadPago === 'STRIPE'
                      ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="p-2.5 rounded-xl bg-indigo-100 text-indigo-700 shrink-0">
                    <CreditCard className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Tarjeta de Débito / Crédito (Stripe)</span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                        Pago Seguro
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Serás redirigido a Stripe Checkout (o al modo sandbox local) para procesar tu pago en MXN.
                    </p>
                  </div>
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">Resumen de entrega:</p>
                <p>• Contacto: <strong>{nombreContacto}</strong> ({telefono})</p>
                <p>• Domicilio: <strong>{calleNumero}</strong>, {zonas.find((z) => Number(z.id_zona) === Number(zonaSeleccionada))?.nombre_zona}</p>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPaso(3)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
                >
                  Atrás
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={manejarConfirmacion}
                  className={`px-6 py-3.5 rounded-xl text-white font-bold text-sm shadow-md flex items-center gap-2 transition disabled:opacity-60 ${
                    modalidadPago === 'STRIPE'
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {enviando ? (
                    'Registrando pedido...'
                  ) : modalidadPago === 'STRIPE' ? (
                    <>
                      <Lock className="w-4 h-4" />
                      Continuar a Stripe Checkout
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Confirmar Pedido Ahora
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: RESUMEN DE CUENTA EN VIVO */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm sticky top-24 space-y-4">
          <h3 className="font-bold text-slate-900 text-base border-b border-slate-100 pb-3 flex items-center justify-between">
            <span>Desglose de Cuenta</span>
            <span className="text-xs font-normal text-slate-500">Sin pesajes</span>
          </h3>

          {itemsCarrito.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              Aún no has seleccionado servicios.
            </p>
          ) : (
            <div className="space-y-2.5">
              {itemsCarrito.map((item) => (
                <div key={item.id_servicio} className="flex items-start justify-between text-sm gap-2">
                  <div>
                    <span className="font-medium text-slate-800">{item.nombre}</span>
                    <span className="text-xs text-slate-500 block">
                      {item.cantidad} x {formatMXN(item.precio)}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-900 shrink-0">
                    {formatMXN(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
            <span className="font-bold text-slate-900">Total a Pagar</span>
            <span className="text-xl font-extrabold text-sky-700">{formatMXN(totalCarrito)}</span>
          </div>

          <div className="bg-sky-50/70 rounded-xl p-3 text-xs text-sky-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <span>
              Al confirmar, las tarifas quedan congeladas en PostgreSQL y se generará tu código privado cifrado.
            </span>
          </div>
        </div>
      </div>

      {/* MODAL SIMULADOR STRIPE CHECKOUT (cuando STRIPE_SECRET_KEY es de prueba local) */}
      {pedidoSandboxPendiente && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 my-4">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-tight text-lg">stripe</span>
                <span className="bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded">
                  Sandbox Local
                </span>
              </div>
              <button
                onClick={() => setPedidoSandboxPendiente(null)}
                className="text-slate-400 hover:text-white text-xs font-medium"
              >
                Cancelar y volver
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <p className="text-xs text-slate-500 uppercase font-semibold">
                  Comercio: Lavandería Express • Folio {pedidoSandboxPendiente.numero_pedido}
                </p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1">
                  {formatMXN(pedidoSandboxPendiente.total)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cliente invitado: {nombreContacto}
                </p>
              </div>

              {errorStripe && (
                <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-xl text-xs flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorStripe}</span>
                </div>
              )}

              {/* Formulario completo estilo Stripe Checkout */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo electrónico (para recibo)
                  </label>
                  <input
                    type="email"
                    value={stripeEmail}
                    onChange={(e) => setStripeEmail(e.target.value)}
                    placeholder="cliente@ejemplo.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Información de la tarjeta
                  </label>
                  <div className="rounded-lg border border-slate-300 overflow-hidden focus-within:border-indigo-500">
                    <div className="flex items-center px-3 py-2 border-b border-slate-200 bg-white">
                      <CreditCard className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        maxLength={19}
                        value={stripeCardNumber}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
                          setStripeCardNumber(digits.replace(/(\d{4})(?=\d)/g, '$1 '));
                        }}
                        placeholder="1234 1234 1234 1234"
                        className="w-full text-sm font-mono outline-none"
                      />
                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded ml-2">
                        VISA
                      </span>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-slate-200 bg-white">
                      <input
                        type="text"
                        maxLength={5}
                        value={stripeExpiry}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setStripeExpiry(v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v);
                        }}
                        placeholder="MM/AA"
                        className="px-3 py-2 text-sm font-mono outline-none"
                      />
                      <input
                        type="text"
                        maxLength={4}
                        value={stripeCvc}
                        onChange={(e) => setStripeCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="CVC"
                        className="px-3 py-2 text-sm font-mono outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del titular de la tarjeta
                  </label>
                  <input
                    type="text"
                    value={stripeCardName || nombreContacto}
                    onChange={(e) => setStripeCardName(e.target.value)}
                    placeholder="Nombre como aparece en la tarjeta"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      País o región
                    </label>
                    <select
                      defaultValue="MX"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white outline-none focus:border-indigo-500"
                    >
                      <option value="MX">México</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Código postal
                    </label>
                    <input
                      type="text"
                      maxLength={5}
                      value={stripePostal}
                      onChange={(e) => setStripePostal(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder="33800"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700">
                  Selecciona un escenario de tarjeta de prueba:
                </p>

                <button
                  type="button"
                  disabled={procesandoSandbox}
                  onClick={() => simularResultadoStripe(true)}
                  className="w-full p-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm shadow transition flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    {procesandoSandbox ? 'Confirmando en BD...' : 'Pagar con Visa 4242 •••• 4242'}
                  </span>
                  <span className="text-xs bg-indigo-500 px-2 py-0.5 rounded">Aprobado</span>
                </button>

                <button
                  type="button"
                  disabled={procesandoSandbox}
                  onClick={() => simularResultadoStripe(false)}
                  className="w-full p-3 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100/70 disabled:opacity-60 text-red-800 font-semibold text-xs transition flex items-center justify-between"
                >
                  <span>Simular Tarjeta sin Fondos (4000 •••• 9995)</span>
                  <span className="font-bold">Declinar</span>
                </button>
              </div>

              <p className="text-[11px] text-center text-slate-400">
                Modo sandbox activo porque <code>STRIPE_SECRET_KEY</code> en <code>backend/.env</code> aún es de ejemplo.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. VISTA CONFIRMACIÓN DE PEDIDO
// ============================================================================

function VistaConfirmacionPedido({ pedido, franjas, irASeguimiento, irAInicio }) {
  const [copiadoFolio, setCopiadoFolio] = useState(false);
  const [copiadoCodigo, setCopiadoCodigo] = useState(false);

  if (!pedido) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-slate-600">No hay un pedido recién confirmado en esta sesión.</p>
        <button onClick={irAInicio} className="px-5 py-2.5 rounded-xl bg-sky-600 text-white font-semibold text-sm">
          Ir al Inicio
        </button>
      </div>
    );
  }

  const franjaRec = franjas.find((f) => Number(f.id_franja) === Number(pedido.id_franja_recogida));
  const franjaEnt = franjas.find((f) => Number(f.id_franja) === Number(pedido.id_franja_entrega));

  const copiarTexto = (texto, tipo) => {
    navigator.clipboard?.writeText(texto);
    if (tipo === 'folio') {
      setCopiadoFolio(true);
      setTimeout(() => setCopiadoFolio(false), 2000);
    } else {
      setCopiadoCodigo(true);
      setTimeout(() => setCopiadoCodigo(false), 2000);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            ¡Pedido Registrado con Éxito!
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Guarda tu número de pedido y tu código privado. Con ellos podrás consultar el avance de tu lavado sin iniciar sesión.
          </p>
        </div>

        {/* Credenciales de Seguimiento Anónimo (RF-06) */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <span className="text-xs text-slate-400 uppercase tracking-wider block">Número de Pedido</span>
              <span className="font-mono text-xl sm:text-2xl font-extrabold text-sky-400">
                {pedido.numero_pedido}
              </span>
            </div>
            <button
              onClick={() => copiarTexto(pedido.numero_pedido, 'folio')}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              {copiadoFolio ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiadoFolio ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-400 uppercase tracking-wider block">Código Privado Único</span>
              <span className="font-mono text-xl sm:text-2xl font-extrabold text-amber-400">
                {pedido.codigo_privado}
              </span>
            </div>
            <button
              onClick={() => copiarTexto(pedido.codigo_privado, 'codigo')}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              {copiadoCodigo ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copiadoCodigo ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="bg-amber-500/15 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Importante:</strong> Por seguridad, este código se almacena cifrado en nuestro servidor y no volverá a mostrarse en pantalla.
            </span>
          </div>
        </div>

        {/* Resumen Operativo */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Recolección agendada:</span>
            <span className="font-semibold text-slate-900">
              {franjaRec
                ? `${formatFechaCorta(franjaRec.fecha)} (${formatHoraCorta(franjaRec.hora_inicio)} - ${formatHoraCorta(franjaRec.hora_fin)})`
                : 'Agendada'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Entrega estimada:</span>
            <span className="font-semibold text-slate-900">
              {franjaEnt
                ? `${formatFechaCorta(franjaEnt.fecha)} (${formatHoraCorta(franjaEnt.hora_inicio)} - ${formatHoraCorta(franjaEnt.hora_fin)})`
                : 'Agendada'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Modalidad de pago:</span>
            <span className="font-semibold text-slate-900">
              {pedido.modalidad_pago === 'STRIPE'
                ? `Tarjeta (Stripe — ${pedido.estado_pago || 'PAGADO'})`
                : 'Efectivo al entregar (PENDIENTE)'}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <span className="font-bold text-slate-800">Total confirmado:</span>
            <span className="font-extrabold text-sky-700">{formatMXN(pedido.total)}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={irASeguimiento}
            className="flex-1 py-3.5 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" />
            Ir a Seguimiento Anónimo
          </button>
          <button
            onClick={irAInicio}
            className="py-3.5 px-5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition"
          >
            Volver al Inicio
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. VISTA SEGUIMIENTO ANÓNIMO DE PEDIDOS (/seguimiento)
// ============================================================================

function VistaSeguimientoAnonimo({ folioReciente, ultimoPedido, bannerStripe, cerrarBannerStripe }) {
  const [folioInput, setFolioInput] = useState(folioReciente || '');
  const [codigoInput, setCodigoInput] = useState('');
  const [pedidoConsultado, setPedidoConsultado] = useState(null);
  const [errorConsulta, setErrorConsulta] = useState('');
  const [buscando, setBuscando] = useState(false);

  const consultarPedido = async (e) => {
    e.preventDefault();
    setErrorConsulta('');
    setPedidoConsultado(null);

    const folioLimpio = folioInput.trim().toUpperCase();
    const codigoLimpio = codigoInput.trim().toUpperCase();

    if (!folioLimpio || !codigoLimpio) {
      setErrorConsulta('Debes ingresar tanto el Número de Pedido como el Código Privado.');
      return;
    }

    setBuscando(true);
    try {
      const res = await api.consultarSeguimiento(folioLimpio, codigoLimpio);
      setPedidoConsultado(res.pedido);
    } catch (err) {
      setErrorConsulta(err.message || 'El número de pedido o el código privado no coinciden.');
    } finally {
      setBuscando(false);
    }
  };

  const indiceEstadoActual = pedidoConsultado
    ? ESTADOS_TIMELINE.indexOf(pedidoConsultado.estado_actual)
    : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {bannerStripe && (
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between gap-3 text-sm ${
            bannerStripe.tipo === 'exitoso'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {bannerStripe.tipo === 'exitoso'
                ? `¡Pago con Stripe acreditado para el pedido ${bannerStripe.folio}! Ingresa tu código privado para ver el estado.`
                : `El pago en Stripe para ${bannerStripe.folio} fue cancelado.`}
            </span>
          </div>
          <button onClick={cerrarBannerStripe} className="text-xs font-bold underline">
            Cerrar
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 bg-sky-50 px-3 py-1 rounded-full">
            <Lock className="w-3.5 h-3.5" /> Seguimiento Anónimo Protegido
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Rastrea el Estado de tu Pedido
          </h1>
          <p className="text-sm text-slate-600">
            Ingresa el folio y el código privado que recibiste al confirmar tu solicitud.
          </p>
        </div>

        {/* Atajo solo para el pedido recién creado en esta misma sesión (en memoria) */}
        {ultimoPedido?.codigo_privado && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-emerald-900 font-medium">
              Tienes un pedido recién creado en esta sesión: <strong className="font-mono">{ultimoPedido.numero_pedido}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setFolioInput(ultimoPedido.numero_pedido);
                setCodigoInput(ultimoPedido.codigo_privado);
                setErrorConsulta('');
              }}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition"
            >
              Rellenar folio y código
            </button>
          </div>
        )}

        <form onSubmit={consultarPedido} className="grid sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Número de Pedido *
            </label>
            <input
              type="text"
              value={folioInput}
              onChange={(e) => setFolioInput(e.target.value)}
              placeholder="Ej. LE-2026-00001"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono uppercase outline-none focus:border-sky-500"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Código Privado *
            </label>
            <input
              type="text"
              value={codigoInput}
              onChange={(e) => setCodigoInput(e.target.value)}
              placeholder="Ej. A7B9-K3M2"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono uppercase outline-none focus:border-sky-500"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={buscando}
              className="w-full py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-bold text-sm shadow transition flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              {buscando ? 'Consultando...' : 'Consultar'}
            </button>
          </div>
        </form>

        {errorConsulta && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 flex items-center gap-3 text-sm">
            <XCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorConsulta}</span>
          </div>
        )}
      </div>

      {/* RESULTADO AUTORIZADO (RF-11 y RF-13) */}
      {pedidoConsultado && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <span className="text-xs text-slate-500 font-medium">Folio verificado</span>
              <h2 className="text-2xl font-extrabold text-slate-900 font-mono">
                {pedidoConsultado.numero_pedido}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Titular: <strong>{pedidoConsultado.nombre_contacto}</strong> • Registrado:{' '}
                {new Date(pedidoConsultado.creado_en).toLocaleString('es-MX')}
              </p>
            </div>
            <div className="self-start sm:self-center">
              <span
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-bold text-sm ${
                  pedidoConsultado.estado_actual === 'CANCELADO'
                    ? 'bg-red-100 text-red-800'
                    : pedidoConsultado.estado_actual === 'ENTREGADO'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-900'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-current animate-pulse" />
                {LABELS_ESTADO[pedidoConsultado.estado_actual] || pedidoConsultado.estado_actual}
              </span>
            </div>
          </div>

          {/* Línea de Tiempo Visual de Estados */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 mb-4">Progreso del Servicio</h3>
            {pedidoConsultado.estado_actual === 'CANCELADO' ? (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm">
                Este pedido se encuentra cancelado.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {ESTADOS_TIMELINE.map((etapa, idx) => {
                  const completado = indiceEstadoActual >= 0 && idx <= indiceEstadoActual;
                  const esActual = idx === indiceEstadoActual;
                  return (
                    <div
                      key={etapa}
                      className={`p-3 rounded-xl border text-center transition ${
                        esActual
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : completado
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-slate-50 text-slate-400 border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-extrabold mb-1">
                        {completado ? '✓' : idx + 1}
                      </div>
                      <p className="text-[11px] font-semibold leading-tight">
                        {LABELS_ESTADO[etapa]}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Horarios y Desglose de Cuenta (RF-13) */}
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3 text-sm">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-600" />
                Horarios Agendados
              </h3>
              <div>
                <span className="text-xs text-slate-500 block">Recolección:</span>
                <span className="font-semibold text-slate-800">
                  {formatFechaCorta(pedidoConsultado.recoleccion?.fecha)} de {pedidoConsultado.recoleccion?.horario}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Entrega:</span>
                <span className="font-semibold text-slate-800">
                  {formatFechaCorta(pedidoConsultado.entrega?.fecha)} de {pedidoConsultado.entrega?.horario}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Domicilio:</span>
                <span className="font-medium text-slate-700">
                  {pedidoConsultado.direccion}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center justify-between">
                <span>Desglose de Cuenta</span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                    pedidoConsultado.estado_pago === 'PAGADO'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {pedidoConsultado.modalidad_pago} • {pedidoConsultado.estado_pago}
                </span>
              </h3>

              <div className="space-y-2 border-b border-slate-200 pb-3">
                {(pedidoConsultado.desglose || []).map((det, i) => (
                  <div key={i} className="flex justify-between text-xs sm:text-sm">
                    <span className="text-slate-700">
                      {det.nombre} <strong>(x{det.cantidad})</strong>
                    </span>
                    <span className="font-semibold text-slate-900">{formatMXN(det.subtotal)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center pt-1">
                <span className="font-bold text-slate-900 text-sm">Importe Total</span>
                <span className="text-lg font-extrabold text-sky-700">
                  {formatMXN(pedidoConsultado.total)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. VISTAS PRIVADAS DEL ENCARGADO (/admin) — Conectado a API + JWT
// ============================================================================

function VistaPanelAdministrativo({
  autenticado,
  adminInfo,
  onLoginSuccess,
  onLogout,
  onCatalogoActualizado
}) {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [errorLogin, setErrorLogin] = useState('');
  const [cargandoLogin, setCargandoLogin] = useState(false);

  const [tabActiva, setTabActiva] = useState('pedidos');
  const [pedidos, setPedidos] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [historialTarifas, setHistorialTarifas] = useState([]);
  const [franjas, setFranjas] = useState([]);
  const [zonas, setZonas] = useState([]);

  const [filtroEstado, setFiltroEstado] = useState('');
  const [pedidoSeleccionadoId, setPedidoSeleccionadoId] = useState(null);
  const [historialPedido, setHistorialPedido] = useState([]);

  const [nuevoServicioNombre, setNuevoServicioNombre] = useState('');
  const [nuevoServicioDesc, setNuevoServicioDesc] = useState('');
  const [nuevoServicioPrecio, setNuevoServicioPrecio] = useState('');
  const [preciosEditados, setPreciosEditados] = useState({});

  const [nuevaFranja, setNuevaFranja] = useState({
    tipo: 'RECOLECCION',
    fecha: new Date().toISOString().slice(0, 10),
    hora_inicio: '09:00',
    hora_fin: '11:00',
    capacidad_maxima: 4
  });

  const [mensajeAdmin, setMensajeAdmin] = useState('');
  const [errorAdmin, setErrorAdmin] = useState('');

  const mostrarNotificacion = (msg) => {
    setErrorAdmin('');
    setMensajeAdmin(msg);
    setTimeout(() => setMensajeAdmin(''), 3500);
  };

  useEffect(() => {
    if (autenticado) {
      cargarDatosAdmin();
    }
  }, [autenticado]);

  useEffect(() => {
    if (autenticado) {
      cargarPedidos(filtroEstado);
    }
  }, [filtroEstado]);

  useEffect(() => {
    if (!autenticado || !pedidoSeleccionadoId) {
      setHistorialPedido([]);
      return;
    }
    api.getAdminPedidoHistorial(pedidoSeleccionadoId)
      .then((res) => setHistorialPedido(res.historial || []))
      .catch(() => setHistorialPedido([]));
  }, [autenticado, pedidoSeleccionadoId]);

  async function cargarPedidos(estado = filtroEstado) {
    try {
      const pedRes = await api.getAdminPedidos(estado);
      const lista = pedRes.pedidos || [];
      setPedidos(lista);
      if (lista.length > 0 && !lista.some((p) => Number(p.id_pedido) === Number(pedidoSeleccionadoId))) {
        setPedidoSeleccionadoId(lista[0].id_pedido);
      }
    } catch (err) {
      if (err.message.toLowerCase().includes('sesión') || err.message.toLowerCase().includes('token')) {
        onLogout();
      }
    }
  }

  async function cargarDatosAdmin() {
    try {
      const [pedRes, srvRes, tarRes, frRes, zonRes] = await Promise.all([
        api.getAdminPedidos(filtroEstado),
        api.getAdminServicios(),
        api.getHistorialTarifas(),
        api.getAdminFranjas(),
        api.getAdminZonas()
      ]);
      const listaPedidos = pedRes.pedidos || [];
      setPedidos(listaPedidos);
      if (listaPedidos.length > 0 && !pedidoSeleccionadoId) {
        setPedidoSeleccionadoId(listaPedidos[0].id_pedido);
      }
      setServicios(srvRes.servicios || []);
      setHistorialTarifas(tarRes.historial || []);
      setFranjas(frRes.franjas || []);
      setZonas(zonRes.zonas || []);
    } catch (err) {
      setErrorAdmin(err.message);
      if (!localStorage.getItem('le_admin_token')) {
        onLogout();
      }
    }
  }

  const manejarLogin = async (e) => {
    e.preventDefault();
    setErrorLogin('');
    setCargandoLogin(true);
    try {
      const res = await api.loginAdmin(correo.trim(), password);
      localStorage.setItem('le_admin_token', res.token);
      onLoginSuccess(res.administrador);
    } catch (err) {
      setErrorLogin(err.message || 'Credenciales inválidas.');
    } finally {
      setCargandoLogin(false);
    }
  };

  if (!autenticado) {
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-lg space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900">Acceso Administrativo</h1>
            <p className="text-xs text-slate-500">
              Área restringida para personal autorizado de Lavandería Express.
            </p>
          </div>

          <form onSubmit={manejarLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Correo del Encargado
              </label>
              <input
                type="email"
                required
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="admin@lavanderiaexpress.mx"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-slate-900"
              />
            </div>

            {errorLogin && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-xl">
                {errorLogin}
              </div>
            )}

            <button
              type="submit"
              disabled={cargandoLogin}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm transition"
            >
              {cargandoLogin ? 'Verificando...' : 'Iniciar Sesión'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const actualizarEstadoPedido = async (idPedido, nuevoEstado) => {
    try {
      await api.cambiarEstadoPedido(idPedido, nuevoEstado);
      await cargarPedidos(filtroEstado);
      const histRes = await api.getAdminPedidoHistorial(idPedido);
      setHistorialPedido(histRes.historial || []);
      mostrarNotificacion(`Estado actualizado a "${LABELS_ESTADO[nuevoEstado] || nuevoEstado}" y guardado en bitácora.`);
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const guardarNuevaTarifa = async (srv) => {
    const valorStr = preciosEditados[srv.id_servicio];
    const nuevoPrecio = valorStr !== undefined ? parseFloat(valorStr) : Number(srv.precio);
    if (isNaN(nuevoPrecio) || nuevoPrecio < 0) {
      setErrorAdmin('Error: El precio debe ser un número mayor o igual a 0.');
      return;
    }
    if (nuevoPrecio === Number(srv.precio)) return;

    try {
      await api.actualizarServicio(srv.id_servicio, {
        nombre: srv.nombre,
        descripcion: srv.descripcion,
        precio: nuevoPrecio,
        activo: srv.activo
      });
      await cargarDatosAdmin();
      onCatalogoActualizado();
      mostrarNotificacion(`Tarifa de "${srv.nombre}" actualizada a ${formatMXN(nuevoPrecio)}.`);
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const toggleActivoServicio = async (srv) => {
    try {
      await api.actualizarServicio(srv.id_servicio, {
        nombre: srv.nombre,
        descripcion: srv.descripcion,
        precio: Number(srv.precio),
        activo: !srv.activo
      });
      await cargarDatosAdmin();
      onCatalogoActualizado();
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const agregarServicioCatalogo = async (e) => {
    e.preventDefault();
    const precioNum = parseFloat(nuevoServicioPrecio);
    if (!nuevoServicioNombre.trim() || isNaN(precioNum) || precioNum < 0) {
      setErrorAdmin('Completa un nombre válido y un precio no negativo.');
      return;
    }
    try {
      await api.crearServicio({
        nombre: nuevoServicioNombre.trim(),
        descripcion: nuevoServicioDesc.trim() || 'Servicio configurado por administración.',
        precio: precioNum,
        activo: true
      });
      setNuevoServicioNombre('');
      setNuevoServicioDesc('');
      setNuevoServicioPrecio('');
      await cargarDatosAdmin();
      onCatalogoActualizado();
      mostrarNotificacion(`Servicio "${nuevoServicioNombre.trim()}" agregado al catálogo público.`);
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const actualizarCapacidadFranja = async (franja, delta) => {
    const nuevaCap = Math.max(Math.max(1, franja.ocupados || 0), Number(franja.capacidad_maxima) + delta);
    if (nuevaCap === Number(franja.capacidad_maxima)) return;
    try {
      await api.actualizarCapacidadFranja(franja.id_franja, nuevaCap);
      await cargarDatosAdmin();
      onCatalogoActualizado();
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const handleCrearFranja = async (e) => {
    e.preventDefault();
    try {
      await api.crearFranja({
        ...nuevaFranja,
        capacidad_maxima: Number(nuevaFranja.capacidad_maxima)
      });
      await cargarDatosAdmin();
      onCatalogoActualizado();
      mostrarNotificacion('Nueva franja horaria registrada.');
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const handleEliminarFranja = async (franja) => {
    try {
      await api.eliminarFranja(franja.id_franja);
      await cargarDatosAdmin();
      onCatalogoActualizado();
      mostrarNotificacion('Franja horaria eliminada.');
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const toggleZonaCobertura = async (zona) => {
    try {
      await api.toggleZona(zona.id_zona, !zona.activa);
      await cargarDatosAdmin();
      onCatalogoActualizado();
    } catch (err) {
      setErrorAdmin(err.message);
    }
  };

  const pedidoDetalle = pedidos.find((p) => Number(p.id_pedido) === Number(pedidoSeleccionadoId)) || pedidos[0];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Panel Administrativo Privado {adminInfo?.nombre ? `• ${adminInfo.nombre}` : ''}
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">
            Gestión Operativa — Lavandería Express
          </h1>
        </div>
        <button
          onClick={onLogout}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-bold transition flex items-center gap-2 self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          Cerrar Sesión
        </button>
      </div>

      {mensajeAdmin && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{mensajeAdmin}</span>
        </div>
      )}

      {errorAdmin && (
        <div className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorAdmin}</span>
          </div>
          <button onClick={() => setErrorAdmin('')} className="text-xs font-bold underline">Cerrar</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setTabActiva('pedidos')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
            tabActiva === 'pedidos'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Pedidos Recibidos ({pedidos.length})
        </button>
        <button
          onClick={() => setTabActiva('catalogo')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
            tabActiva === 'catalogo'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Tag className="w-4 h-4" />
          Catálogo y Tarifas
        </button>
        <button
          onClick={() => setTabActiva('horarios')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition ${
            tabActiva === 'horarios'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Settings className="w-4 h-4" />
          Horarios y Cobertura
        </button>
      </div>

      {/* TAB 1: PEDIDOS */}
      {tabActiva === 'pedidos' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900">Solicitudes Registradas</h2>
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold bg-white"
              >
                <option value="">Todos los estados</option>
                {ESTADOS_ADMIN.map((est) => (
                  <option key={est} value={est}>
                    {LABELS_ESTADO[est]}
                  </option>
                ))}
              </select>
            </div>

            {pedidos.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No hay pedidos registrados con este filtro.</p>
            ) : (
              <div className="space-y-2.5">
                {pedidos.map((p) => {
                  const seleccionado = Number(pedidoDetalle?.id_pedido) === Number(p.id_pedido);
                  return (
                    <button
                      key={p.id_pedido}
                      onClick={() => setPedidoSeleccionadoId(p.id_pedido)}
                      className={`w-full text-left p-4 rounded-xl border transition flex items-center justify-between gap-3 ${
                        seleccionado
                          ? 'border-sky-600 bg-sky-50/60 ring-2 ring-sky-600/15'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-slate-900">
                            {p.numero_pedido}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-semibold">
                            {LABELS_ESTADO[p.estado_actual] || p.estado_actual}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          <strong>{p.nombre_contacto}</strong> • {p.colonia}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Total: {formatMXN(p.total)} ({p.modalidad_pago} — {p.estado_pago || 'PENDIENTE'})
                        </p>
                      </div>
                      <Eye className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {pedidoDetalle && (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <span className="text-xs text-slate-500">Detalle Operativo</span>
                <h3 className="text-xl font-extrabold font-mono text-slate-900">
                  {pedidoDetalle.numero_pedido}
                </h3>
                <p className="text-xs text-slate-500">
                  Recolección: {formatFechaCorta(pedidoDetalle.fecha_recoleccion)} ({formatHoraCorta(pedidoDetalle.inicio_rec)}-{formatHoraCorta(pedidoDetalle.fin_rec)})
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <p><strong>Cliente:</strong> {pedidoDetalle.nombre_contacto} ({pedidoDetalle.telefono})</p>
                <p><strong>Domicilio:</strong> {pedidoDetalle.calle_numero}, {pedidoDetalle.colonia}</p>
                {pedidoDetalle.referencias && (
                  <p><strong>Referencias:</strong> {pedidoDetalle.referencias}</p>
                )}
                {pedidoDetalle.descripcion_ropa && (
                  <p className="bg-amber-50 text-amber-900 p-2 rounded-lg border border-amber-200">
                    <strong>Notas de ropa:</strong> {pedidoDetalle.descripcion_ropa}
                  </p>
                )}
                <p>
                  <strong>Pago:</strong> {pedidoDetalle.modalidad_pago} —{' '}
                  <span className="font-bold">{pedidoDetalle.estado_pago || 'PENDIENTE'}</span> ({formatMXN(pedidoDetalle.total)})
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                <label className="block text-xs font-bold text-slate-800 uppercase">
                  Actualizar Etapa del Lavado
                </label>
                <select
                  value={pedidoDetalle.estado_actual}
                  onChange={(e) => actualizarEstadoPedido(pedidoDetalle.id_pedido, e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
                >
                  {ESTADOS_ADMIN.map((est) => (
                    <option key={est} value={est}>
                      {LABELS_ESTADO[est]}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  El cambio se guarda en PostgreSQL y se refleja al instante en el seguimiento anónimo.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase">Bitácora de Estados</h4>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {historialPedido.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin movimientos registrados.</p>
                  ) : (
                    historialPedido.map((h) => (
                      <div key={h.id_historial} className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <span className="font-bold text-slate-800">
                          {LABELS_ESTADO[h.estado_nuevo] || h.estado_nuevo}
                        </span>
                        <span className="text-slate-500 block text-[11px]">
                          {new Date(h.fecha_cambio).toLocaleString('es-MX')} • Por: {h.responsable}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CATÁLOGO Y TARIFAS */}
      {tabActiva === 'catalogo' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="font-bold text-slate-900">Servicios y Tarifas Vigentes (MXN)</h2>
            <div className="space-y-3">
              {servicios.map((srv) => {
                const valorInput =
                  preciosEditados[srv.id_servicio] !== undefined
                    ? preciosEditados[srv.id_servicio]
                    : srv.precio;
                return (
                  <div
                    key={srv.id_servicio}
                    className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{srv.nombre}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            srv.activo
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {srv.activo ? 'Activo' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{srv.descripcion}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        step="0.50"
                        min="0"
                        value={valorInput}
                        onChange={(e) =>
                          setPreciosEditados((prev) => ({
                            ...prev,
                            [srv.id_servicio]: e.target.value
                          }))
                        }
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold text-right"
                      />
                      <button
                        onClick={() => guardarNuevaTarifa(srv)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                      >
                        Guardar
                      </button>
                      <button
                        onClick={() => toggleActivoServicio(srv)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100"
                      >
                        {srv.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={agregarServicioCatalogo}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3"
            >
              <h3 className="font-bold text-slate-900 text-sm">Agregar Nuevo Servicio</h3>
              <input
                type="text"
                placeholder="Nombre del servicio (ej. Lavado de Tenis)"
                value={nuevoServicioNombre}
                onChange={(e) => setNuevoServicioNombre(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Descripción breve"
                value={nuevoServicioDesc}
                onChange={(e) => setNuevoServicioDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  placeholder="Precio MXN"
                  value={nuevoServicioPrecio}
                  onChange={(e) => setNuevoServicioPrecio(e.target.value)}
                  className="w-1/2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-1/2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
                >
                  + Agregar al Catálogo
                </button>
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="font-bold text-slate-900 text-sm">Auditoría de Cambios de Tarifa</h3>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {historialTarifas.length === 0 ? (
                  <p className="text-xs text-slate-400">Aún no se han registrado cambios de tarifa.</p>
                ) : (
                  historialTarifas.map((h) => (
                    <div key={h.id} className="text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <p className="font-bold text-slate-800">{h.servicio}</p>
                      <p className="text-slate-600">
                        {formatMXN(h.precio_anterior)} → <strong className="text-sky-700">{formatMXN(h.precio_nuevo)}</strong>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(h.fecha).toLocaleString('es-MX')} • {h.admin}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HORARIOS Y COBERTURA */}
      {tabActiva === 'horarios' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
            <div>
              <h2 className="font-bold text-slate-900">Capacidad Máxima por Franja Horaria</h2>
              <p className="text-xs text-slate-500">
                Crea nuevas franjas o ajusta el límite de pedidos permitidos por horario.
              </p>
            </div>

            <form onSubmit={handleCrearFranja} className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <select
                value={nuevaFranja.tipo}
                onChange={(e) => setNuevaFranja({ ...nuevaFranja, tipo: e.target.value })}
                className="border border-slate-300 bg-white rounded-lg p-2 sm:col-span-2"
              >
                <option value="RECOLECCION">RECOLECCION</option>
                <option value="ENTREGA">ENTREGA</option>
              </select>
              <input
                type="date"
                value={nuevaFranja.fecha}
                onChange={(e) => setNuevaFranja({ ...nuevaFranja, fecha: e.target.value })}
                className="border border-slate-300 bg-white rounded-lg p-2 sm:col-span-2"
              />
              <input
                type="number"
                min="1"
                value={nuevaFranja.capacidad_maxima}
                onChange={(e) => setNuevaFranja({ ...nuevaFranja, capacidad_maxima: e.target.value })}
                className="border border-slate-300 bg-white rounded-lg p-2"
                placeholder="Cupo"
              />
              <input
                type="time"
                value={nuevaFranja.hora_inicio}
                onChange={(e) => setNuevaFranja({ ...nuevaFranja, hora_inicio: e.target.value })}
                className="border border-slate-300 bg-white rounded-lg p-2 sm:col-span-2"
              />
              <input
                type="time"
                value={nuevaFranja.hora_fin}
                onChange={(e) => setNuevaFranja({ ...nuevaFranja, hora_fin: e.target.value })}
                className="border border-slate-300 bg-white rounded-lg p-2 sm:col-span-2"
              />
              <button type="submit" className="bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg p-2 sm:col-span-2">
                + Crear Franja
              </button>
            </form>

            <div className="space-y-2.5">
              {franjas.map((f) => {
                const ocupados = Number(f.ocupados || 0);
                const cap = Number(f.capacidad_maxima);
                const porcentaje = Math.min(100, Math.round((ocupados / cap) * 100));
                return (
                  <div
                    key={f.id_franja}
                    className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            f.tipo === 'RECOLECCION'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {f.tipo}
                        </span>
                        <span className="font-bold text-xs text-slate-900">
                          {formatFechaCorta(f.fecha)} • {formatHoraCorta(f.hora_inicio)} - {formatHoraCorta(f.hora_fin)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              porcentaje >= 100 ? 'bg-red-500' : 'bg-sky-600'
                            }`}
                            style={{ width: `${porcentaje}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-600">
                          {ocupados} / {cap} ocupados
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => actualizarCapacidadFranja(f, -1)}
                        className="w-8 h-8 rounded-lg border border-slate-300 flex items-center justify-center hover:bg-slate-100"
                        title="Reducir cupo máximo"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold">{cap}</span>
                      <button
                        onClick={() => actualizarCapacidadFranja(f, 1)}
                        className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800"
                        title="Aumentar cupo máximo"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleEliminarFranja(f)}
                        className="w-8 h-8 rounded-lg border border-red-200 bg-red-50 text-red-600 flex items-center justify-center hover:bg-red-100 ml-1"
                        title="Eliminar franja"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600" />
                Zonas de Cobertura Urbana
              </h2>
              <p className="text-xs text-slate-500">
                Activa o desactiva las colonias disponibles en el formulario de Guest Checkout.
              </p>
            </div>

            <div className="space-y-2.5">
              {zonas.map((z) => (
                <div
                  key={z.id_zona}
                  className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold text-sm text-slate-900">{z.nombre_zona}</p>
                    <p className="text-xs text-slate-500">CP {z.codigo_postal || 'N/A'}</p>
                  </div>
                  <button
                    onClick={() => toggleZonaCobertura(z)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      z.activa
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    }`}
                  >
                    {z.activa ? 'Habilitada' : 'Deshabilitada'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
