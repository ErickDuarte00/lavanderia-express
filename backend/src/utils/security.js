import crypto from 'crypto';
import bcrypt from 'bcrypt';

const ALFABETO_SEGURO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generarNumeroPedido() {
    const anio = new Date().getFullYear();
    const sufijo = crypto.randomInt(10000, 99999);
    return `LE-${anio}-${sufijo}`;
}

export function generarCodigoPrivado(longitud = 8) {
    let codigo = '';
    for (let i = 0; i < longitud; i++) {
        const idx = crypto.randomInt(0, ALFABETO_SEGURO.length);
        codigo += ALFABETO_SEGURO[idx];
    }
    return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

export async function hashCodigo(codigoPlano) {
    const normalizado = codigoPlano.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return bcrypt.hash(normalizado, 10);
}

export async function verificarCodigo(codigoPlano, codigoHash) {
    const normalizado = codigoPlano.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return bcrypt.compare(normalizado, codigoHash);
}