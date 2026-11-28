'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  CLAVE, cargar, crearSemilla, despachar, guardarReemplazo, reemplazar, type Adaptador, type Datos, type Resultado,
} from './domain';

export const PERFIL = 'Corredora (acceso local)';
export const CLAVE_ACCESO = 'barrio2026';
const CLAVE_SESION = 'registro-equipo-cuz2a:acceso';

const adaptador: Adaptador = {
  leer: () => window.localStorage.getItem(CLAVE),
  escribir: (v) => window.localStorage.setItem(CLAVE, v),
};

interface Store {
  listo: boolean;
  datos: Datos | null;
  error: string | null;
  autenticado: boolean;
  entrar: (clave: string) => boolean;
  salir: () => void;
  ejecutar: (tipo: string, payload: unknown, idComando: string) => Resultado;
  restaurar: (nuevo: Datos, motivo: string) => { ok: true } | { ok: false; error: string };
  restaurarPrueba: () => { ok: true } | { ok: false; error: string };
  filtro: { q: string; rol: string };
  setFiltro: (f: { q: string; rol: string }) => void;
  aviso: string | null;
  avisar: (t: string) => void;
  ahora: () => Date;
}
const Ctx = createContext<Store | null>(null);
export const useRegistro = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('Falta RegistroProvider');
  return c;
};
export const nuevoId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `cmd-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function RegistroProvider({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autenticado, setAut] = useState(false);
  const [filtro, setFiltro] = useState({ q: '', rol: '' });
  const [aviso, setAviso] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ahora = useCallback(() => new Date(), []);

  const recargar = useCallback(() => {
    const c = cargar(adaptador, { now: new Date(), perfil: PERFIL });
    if (c.ok) { setDatos(c.datos); setError(null); } else setError(c.error);
  }, []);

  useEffect(() => {
    try { setAut(window.sessionStorage.getItem(CLAVE_SESION) === '1'); } catch { /* sin sesión */ }
    recargar();
    setListo(true);
    const f = (e: StorageEvent) => { if (e.key === CLAVE) recargar(); };
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  }, [recargar]);

  const avisar = useCallback((t: string) => {
    setAviso(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAviso(null), 4000);
  }, []);

  const ejecutar = useCallback((tipo: string, payload: unknown, idComando: string) => {
    const r = despachar(adaptador, { idComando, tipo, payload }, { now: new Date(), perfil: PERFIL });
    if (r.ok && !r.duplicado) setDatos(r.state);
    return r;
  }, []);

  const restaurar = useCallback((nuevo: Datos, motivo: string) => {
    const ctx = { now: new Date(), perfil: PERFIL };
    const c = cargar(adaptador, ctx);
    const actual = c.ok ? c.datos : nuevo;
    const fin = reemplazar(actual, nuevo, ctx, motivo, `restauracion-${nuevoId()}`);
    const g = guardarReemplazo(adaptador, fin);
    if (g.ok) { setDatos(fin); setError(null); }
    return g;
  }, []);

  const restaurarPrueba = useCallback(() => {
    const c = cargar(adaptador, { now: new Date(), perfil: PERFIL });
    const nuevo = crearSemilla(new Date(), `semilla-${Date.now()}`, c.ok ? c.datos.seq : 1000);
    return restaurar(nuevo, 'Restauración de datos de prueba');
  }, [restaurar]);

  const value = useMemo<Store>(() => ({
    listo, datos, error, autenticado, filtro, setFiltro, aviso, avisar, ahora, ejecutar, restaurar, restaurarPrueba,
    entrar: (clave) => {
      if (clave !== CLAVE_ACCESO) return false;
      try { window.sessionStorage.setItem(CLAVE_SESION, '1'); } catch { /* sin sesión */ }
      setAut(true);
      return true;
    },
    salir: () => { try { window.sessionStorage.removeItem(CLAVE_SESION); } catch { /* */ } setAut(false); },
  }), [listo, datos, error, autenticado, filtro, aviso, avisar, ahora, ejecutar, restaurar, restaurarPrueba]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
