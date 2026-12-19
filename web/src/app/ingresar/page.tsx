'use client';

/**
 * Ingreso.
 *
 * Es la única pantalla que necesita internet sí o sí: la contraseña la valida el
 * servidor. Por eso la app pide ingresar una vez, en puerto o con señal, y
 * después funciona días sin volver a pedirlo.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ErrorApi, SinSeñal, ingresar, traerBuques, traerCatalogo, traerFormulario } from '@/lib/api';
import { guardarBuques, guardarCatalogo, guardarSesion, leerSesion } from '@/lib/almacen';
import type { DefinicionFormulario } from '@/lib/tipos';

export default function PaginaIngreso() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [paso, setPaso] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Si ya hay sesión en esta compu, no se vuelve a pedir.
  useEffect(() => {
    void leerSesion().then((s) => { if (s) router.replace('/'); });
  }, [router]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setTrabajando(true);
    setError(null);
    try {
      setPaso('Verificando…');
      const { token, user } = await ingresar(email.trim(), password);
      await guardarSesion({ token, usuario: user, obtenidoEn: new Date().toISOString() });

      // Acá está la parte que importa para el barco: antes de soltar al usuario,
      // se baja TODO el catálogo con los campos de cada formulario y se guarda en
      // la compu. Después de esto la app puede pasar días sin señal, porque ya
      // sabe qué formularios existen y cómo son.
      setPaso('Descargando los formularios para poder usarlos sin internet…');
      const { procedures } = await traerCatalogo(token);
      const tipos = procedures.flatMap((p) => p.recordTypes);
      const definiciones: DefinicionFormulario[] = [];
      for (const t of tipos) {
        definiciones.push(await traerFormulario(token, t.id));
      }
      await guardarCatalogo(definiciones);

      const { vessels } = await traerBuques(token);
      await guardarBuques(vessels);

      router.replace('/');
    } catch (err) {
      if (err instanceof SinSeñal) {
        setError('No hay conexión con el servidor. Para ingresar por primera vez en '
               + 'esta compu hace falta internet; después la app funciona sin señal.');
      } else if (err instanceof ErrorApi) {
        setError(err.message);
      } else {
        setError('No se pudo ingresar.');
      }
      setTrabajando(false);
      setPaso('');
    }
  }

  return (
    <div className="contenedor" style={{ maxWidth: 440, paddingTop: '3rem' }}>
      <h1>Sistema de Gestión de Seguridad</h1>
      <p className="ayuda">
        Ingresá una vez con señal. Después la app queda instalada en esta compu y
        funciona sin internet.
      </p>

      <form className="panel" onSubmit={entrar}>
        <div className="campo">
          <label htmlFor="email">Correo</label>
          <input
            id="email" type="email" value={email} autoComplete="username" required
            onChange={(e) => setEmail(e.target.value)} disabled={trabajando}
          />
        </div>
        <div className="campo">
          <label htmlFor="password">Contraseña</label>
          <input
            id="password" type="password" value={password} autoComplete="current-password"
            required onChange={(e) => setPassword(e.target.value)} disabled={trabajando}
          />
        </div>

        {error && <div className="aviso aviso-problema">{error}</div>}
        {trabajando && paso && <div className="aviso aviso-ok">{paso}</div>}

        <div className="botonera">
          <button type="submit" className="principal" disabled={trabajando}>
            {trabajando ? 'Entrando…' : 'Entrar'}
          </button>
        </div>
      </form>
    </div>
  );
}
