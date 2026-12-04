import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { JustificantesService } from './justificantes.service';

const sesion = {
  id: 9,
  fecha: new Date('2026-11-03T15:00:00Z'),
  docenteId: 2,
  materiaId: 4,
  grupoId: 1,
  unidadRef: { nombre: 'Unidad 2' },
  unidad: 2,
  materia: { id: 4, nombre: 'Cálculo Integral' },
  grupo: { id: 1, nombre: '3A' },
};
const detalle = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  motivo: 'Cita médica',
  estado: 'PENDIENTE',
  asistencia: {
    id: 30,
    estado: 'FALTA',
    alumno: { id: 5, nombre: 'Ana', numeroControl: '23Q0104' },
    claseSesion: sesion,
  },
  ...extra,
});

describe('JustificantesService', () => {
  const asistenciaFindUnique = jest.fn();
  const asistenciaUpdate = jest.fn();
  const justificanteUpsert = jest.fn();
  const justificanteFindUnique = jest.fn();
  const justificanteUpdate = jest.fn();
  const crear = jest.fn();
  const bitacora = jest.fn();
  const prisma = {
    bitacoraCambio: { createMany: bitacora },
    asistencia: { findUnique: asistenciaFindUnique, update: asistenciaUpdate },
    justificante: {
      upsert: justificanteUpsert,
      findUnique: justificanteFindUnique,
      update: justificanteUpdate,
    },
    $transaction: (ops: unknown[]) => Promise.all(ops),
  } as unknown as PrismaService;
  const service = new JustificantesService(prisma, {
    crear,
  } as unknown as NotificacionesService);

  beforeEach(() => jest.clearAllMocks());

  const falta = (extra: Record<string, unknown> = {}) => ({
    id: 30,
    alumnoId: 5,
    estado: 'FALTA',
    justificante: null,
    claseSesion: sesion,
    alumno: { nombre: 'Ana' },
    ...extra,
  });

  it('deja la falta como falta y avisa al docente que pasó lista', async () => {
    asistenciaFindUnique.mockResolvedValue(falta());
    justificanteUpsert.mockResolvedValue({ id: 7, estado: 'PENDIENTE' });

    await service.solicitar(5, 30, '  Cita médica ', {
      originalname: 'receta.pdf',
      buffer: Buffer.from('%PDF'),
      mimetype: 'application/pdf',
    });

    const { create } = justificanteUpsert.mock.calls[0][0];
    expect(create).toMatchObject({
      asistenciaId: 30,
      motivo: 'Cita médica',
      estado: 'PENDIENTE',
      archivoNombre: 'receta.pdf',
      archivoTamano: 4,
    });
    expect(asistenciaUpdate).not.toHaveBeenCalled();
    expect(bitacora).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          entidad: 'JUSTIFICANTE',
          registroId: 30,
          alumnoId: 5,
          materiaId: 4,
          grupoId: 1,
          usuarioId: 5,
          motivo: 'Cita médica',
          campo: 'estado',
          antes: null,
          despues: 'PENDIENTE',
          contexto: expect.stringMatching(/^Clase del /) as string,
        }),
      ],
    });
    expect(crear).toHaveBeenCalledWith(
      expect.objectContaining({ usuarioId: 2, tipo: 'JUSTIFICANTE_NUEVO' }),
    );
  });

  it('no deja justificar la falta de otro alumno ni una que no es falta', async () => {
    asistenciaFindUnique.mockResolvedValue(falta({ alumnoId: 6 }));
    await expect(service.solicitar(5, 30, 'x')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    asistenciaFindUnique.mockResolvedValue(falta({ estado: 'RETARDO' }));
    await expect(service.solicitar(5, 30, 'x')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('no acepta otro mientras uno sigue en revisión, pero sí tras un rechazo', async () => {
    asistenciaFindUnique.mockResolvedValue(
      falta({ justificante: { estado: 'PENDIENTE' } }),
    );
    await expect(service.solicitar(5, 30, 'x')).rejects.toBeInstanceOf(
      ConflictException,
    );

    asistenciaFindUnique.mockResolvedValue(
      falta({ justificante: { estado: 'RECHAZADO' } }),
    );
    justificanteUpsert.mockResolvedValue({ id: 7 });
    await service.solicitar(5, 30, 'Otra vez, con receta');
    expect(justificanteUpsert.mock.calls[0][0].update).toMatchObject({
      estado: 'PENDIENTE',
      respuesta: null,
      revisadoEn: null,
    });
  });

  it('al aceptarlo la falta pasa a justificada y se avisa al alumno', async () => {
    justificanteFindUnique.mockResolvedValue(detalle());
    justificanteUpdate.mockResolvedValue(detalle({ estado: 'ACEPTADO' }));

    await service.revisar({ id: 2, rol: 'DOCENTE' }, 7, true);

    expect(justificanteUpdate.mock.calls[0][0].data).toMatchObject({
      estado: 'ACEPTADO',
      revisadoPorId: 2,
    });
    expect(asistenciaUpdate).toHaveBeenCalledWith({
      where: { id: 30 },
      data: { estado: 'JUSTIFICADA', editadaPorId: 2 },
    });
    const renglon = { registroId: 30, alumnoId: 5, materiaId: 4, usuarioId: 2 };
    expect(bitacora).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          ...renglon,
          entidad: 'JUSTIFICANTE',
          antes: 'PENDIENTE',
          despues: 'ACEPTADO',
        }),
        expect.objectContaining({
          ...renglon,
          entidad: 'ASISTENCIA',
          antes: 'FALTA',
          despues: 'JUSTIFICADA',
          motivo: 'Justificante aceptado',
        }),
      ],
    });
    expect(crear).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: 5,
        tipo: 'JUSTIFICANTE_REVISADO',
        titulo: 'Falta justificada',
      }),
    );
  });

  it('al rechazarlo la falta se queda y el alumno ve el motivo', async () => {
    justificanteFindUnique.mockResolvedValue(detalle());
    justificanteUpdate.mockResolvedValue(detalle({ estado: 'RECHAZADO' }));

    await service.revisar({ id: 2, rol: 'DOCENTE' }, 7, false, 'Sin receta');

    expect(asistenciaUpdate).not.toHaveBeenCalled();
    expect(crear.mock.calls[0][0].mensaje).toContain('Sin receta');
  });

  it('sólo lo revisa el docente que pasó lista, y una sola vez', async () => {
    justificanteFindUnique.mockResolvedValue(detalle());
    await expect(
      service.revisar({ id: 3, rol: 'DOCENTE' }, 7, true),
    ).rejects.toBeInstanceOf(ForbiddenException);

    justificanteFindUnique.mockResolvedValue(detalle({ estado: 'ACEPTADO' }));
    await expect(
      service.revisar({ id: 2, rol: 'DOCENTE' }, 7, true),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el comprobante sólo lo ven el alumno y el docente de la clase', async () => {
    justificanteFindUnique.mockResolvedValue({
      archivo: new Uint8Array([1, 2]),
      archivoNombre: 'receta.pdf',
      archivoMime: 'application/pdf',
      asistencia: { alumnoId: 5, claseSesion: { docenteId: 2 } },
    });
    await expect(
      service.archivo({ id: 5, rol: 'ALUMNO' }, 7),
    ).resolves.toMatchObject({ nombre: 'receta.pdf' });
    await expect(
      service.archivo({ id: 6, rol: 'ALUMNO' }, 7),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.archivo({ id: 3, rol: 'DOCENTE' }, 7),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
