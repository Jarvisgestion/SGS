'use client';

/**
 * Quién está usando esta compu.
 *
 * La decisión importante de este módulo: **el vencimiento del token no cierra la
 * app**. El servidor vence la sesión a las doce horas, y una marea dura días. Si
 * al volver de pescar la app pidiera contraseña y no hubiera internet para
 * validarla, el capitán se quedaría afuera de su propio trabajo, con el
 * zafarrancho sin cargar y la compu llena de datos que no puede ver.
 *
 * Entonces: con el token vencido se sigue trabajando normalmente —los datos están
 * en esta compu, no en el servidor— y lo único que queda bloqueado es subir. La
 * barra de arriba avisa que hay que reingresar, y eso recién hace falta cuando
 * vuelve la señal, que es justo cuando se puede.
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { type SesionGuardada, borrarSesion, leerSesion } from './almacen';

export interface EstadoSesion {
  cargando: boolean;
  sesion: SesionGuardada | null;
}

export function useSesion(exigir = true): EstadoSesion & { salir: () => Promise<void> } {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoSesion>({ cargando: true, sesion: null });

  useEffect(() => {
    let vigente = true;
    void leerSesion().then((s) => {
      if (!vigente) return;
      setEstado({ cargando: false, sesion: s });
      if (exigir && !s) router.replace('/ingresar/');
    });
    return () => { vigente = false; };
  }, [exigir, router]);

  const salir = useCallback(async () => {
    // Se borra la sesión, no los datos: lo que está sin subir sigue en la compu
    // y se sube cuando alguien vuelva a ingresar. Borrarlo sería tirar trabajo.
    await borrarSesion();
    setEstado({ cargando: false, sesion: null });
    router.replace('/ingresar/');
  }, [router]);

  return { ...estado, salir };
}
