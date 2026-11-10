import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AsistenciasController } from '../asistencias/asistencias.controller';
import { CalificacionesController } from '../calificaciones/calificaciones.controller';
import { CierreCursoController } from '../calificaciones/cierre-curso.controller';
import { TareasController } from '../tareas/tareas.controller';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const createContext = (rol: string) =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user: { rol } }),
      }),
    }) as unknown as ExecutionContext;

  it('permite al docente acceder a una ruta de docentes', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['DOCENTE']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createContext('DOCENTE'))).toBe(true);
  });

  it('devuelve un mensaje localizado cuando el rol no está autorizado', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['DOCENTE']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createContext('ALUMNO'))).toThrow(
      new ForbiddenException('No tienes permisos para realizar esta acción'),
    );
  });

  it.each([
    [
      'pasar lista',
      AsistenciasController,
      AsistenciasController.prototype.pasarLista,
    ],
    [
      'capturar calificaciones',
      CalificacionesController,
      CalificacionesController.prototype.guardarManualLote,
    ],
    [
      'cerrar curso',
      CierreCursoController,
      CierreCursoController.prototype.cerrar,
    ],
    ['crear tarea', TareasController, TareasController.prototype.crear],
  ] as const)(
    'reserva «%s» para el docente',
    (_accion, controller, handler) => {
      const guard = new RolesGuard(new Reflector());
      const contexto = (rol: string) =>
        ({
          ...createContext(rol),
          getClass: () => controller,
          getHandler: () => handler,
        }) as ExecutionContext;

      expect(guard.canActivate(contexto('DOCENTE'))).toBe(true);
      expect(() => guard.canActivate(contexto('ADMIN'))).toThrow(
        ForbiddenException,
      );
    },
  );
});
