import {
  GrupoParaCierre,
  lotesDeAlumnos,
  nombreGrupoSiguiente,
  planearCierre,
  semestreSiguiente,
} from './ciclo-periodo.util';

const grupo = (
  id: number,
  semestre: number,
  extra: Partial<GrupoParaCierre> = {},
): GrupoParaCierre => ({
  id,
  nombre: `${semestre}06A`,
  semestre,
  seccion: 'A',
  carreraId: 1,
  modalidad: 'ESCOLARIZADO',
  periodo: '2026-B',
  createdAt: new Date(2026, 7, 1),
  ...extra,
});

describe('semestreSiguiente', () => {
  it('sube un semestre con tope en 12°', () => {
    expect(semestreSiguiente(3)).toBe(4);
    expect(semestreSiguiente(11)).toBe(12);
    expect(semestreSiguiente(12)).toBe(12);
  });

  it('no inventa un semestre que no existe', () => {
    expect(semestreSiguiente(null)).toBeNull();
    expect(semestreSiguiente(0)).toBeNull();
  });
});

describe('nombreGrupoSiguiente', () => {
  it('cambia el semestre que va delante de la clave de carrera', () => {
    expect(nombreGrupoSiguiente('306A', 3)).toBe('406A');
    expect(nombreGrupoSiguiente('103-SA', 1)).toBe('203-SA');
    expect(nombreGrupoSiguiente('906A', 9)).toBe('1006A');
    expect(nombreGrupoSiguiente('1006A', 10)).toBe('1106A');
  });

  it('acepta el nombre corto y conserva los nombres libres', () => {
    expect(nombreGrupoSiguiente('3A', 3)).toBe('4A');
    expect(nombreGrupoSiguiente('GRUPO NUEVO', 3)).toBe('GRUPO NUEVO');
    // 1103A no es "semestre 1": el prefijo tiene que cuadrar completo.
    expect(nombreGrupoSiguiente('1103A', 1)).toBe('1103A');
  });
});

describe('planearCierre', () => {
  const base = { clave: '2026-B', siguiente: '2027-A' };

  it('archiva el periodo, copia un semestre arriba y pasa a los alumnos', () => {
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 3), grupo(2, 5, { seccion: 'B', nombre: '506B' })],
      alumnos: [
        { id: 10, semestre: 3, grupoId: 1 },
        { id: 11, semestre: 5, grupoId: 2 },
      ],
      copiarGrupos: true,
    });

    expect(plan.archivar).toEqual([1, 2]);
    expect(plan.copias).toEqual([
      expect.objectContaining({
        origenId: 1,
        nombre: '406A',
        semestre: 4,
        seccion: 'A',
        existenteId: null,
      }),
      expect.objectContaining({ origenId: 2, nombre: '606B', semestre: 6 }),
    ]);
    expect(plan.alumnos).toEqual([
      { id: 10, semestre: 4, copiaDe: 1 },
      { id: 11, semestre: 6, copiaDe: 2 },
    ]);
    expect(plan.conteos).toMatchObject({ promovidos: 2, pasanACopia: 2 });
  });

  it('sin copiar grupos, todos suben y quedan sin grupo', () => {
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 3)],
      alumnos: [
        { id: 10, semestre: 3, grupoId: 1 },
        { id: 12, semestre: 7, grupoId: null },
      ],
      copiarGrupos: false,
    });

    expect(plan.copias).toEqual([]);
    expect(plan.sinCopia).toEqual([{ origenId: 1, motivo: 'SIN_COPIA' }]);
    expect(plan.alumnos).toEqual([
      { id: 10, semestre: 4, copiaDe: null },
      { id: 12, semestre: 8 },
    ]);
    expect(plan.conteos).toMatchObject({ promovidos: 2, quedanSinGrupo: 1 });
  });

  it('en 12° no se copia el grupo ni sube el alumno', () => {
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 12, { nombre: '1206A' })],
      alumnos: [{ id: 10, semestre: 12, grupoId: 1 }],
      copiarGrupos: true,
    });

    expect(plan.sinCopia).toEqual([{ origenId: 1, motivo: 'ULTIMO_SEMESTRE' }]);
    expect(plan.alumnos).toEqual([{ id: 10, semestre: 12, copiaDe: null }]);
    expect(plan.conteos).toMatchObject({
      promovidos: 0,
      enUltimoSemestre: 1,
      quedanSinGrupo: 1,
    });
  });

  it('respeta los grupos que administración desmarcó', () => {
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 3), grupo(2, 3, { seccion: 'B', nombre: '306B' })],
      alumnos: [{ id: 11, semestre: 3, grupoId: 2 }],
      copiarGrupos: true,
      gruposSinCopiar: [2],
    });

    expect(plan.copias.map((c) => c.origenId)).toEqual([1]);
    expect(plan.sinCopia).toEqual([{ origenId: 2, motivo: 'EXCLUIDO' }]);
    expect(plan.alumnos).toEqual([{ id: 11, semestre: 4, copiaDe: null }]);
  });

  it('no toca los grupos ya creados para el periodo siguiente y los reutiliza', () => {
    const nuevo = grupo(9, 4, {
      nombre: '406A',
      periodo: 'Enero-Junio 2027',
      createdAt: new Date(2026, 11, 1),
    });
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 3), nuevo],
      alumnos: [
        { id: 10, semestre: 3, grupoId: 1 },
        { id: 20, semestre: 4, grupoId: 9 },
      ],
      copiarGrupos: true,
    });

    expect(plan.archivar).toEqual([1]);
    expect(plan.conservar).toEqual([9]);
    expect(plan.copias[0]).toMatchObject({ origenId: 1, existenteId: 9 });
    // El alumno que ya estaba en el grupo nuevo no se mueve ni sube otra vez.
    expect(plan.alumnos.map((a) => a.id)).toEqual([10]);
  });

  it('toma el semestre del grupo cuando el alumno no lo tiene', () => {
    const plan = planearCierre({
      ...base,
      grupos: [grupo(1, 5)],
      alumnos: [
        { id: 10, semestre: null, grupoId: 1 },
        { id: 11, semestre: null, grupoId: null },
      ],
      copiarGrupos: true,
    });

    expect(plan.alumnos).toEqual([{ id: 10, semestre: 6, copiaDe: 1 }]);
    expect(plan.conteos).toMatchObject({ promovidos: 1, sinSemestre: 1 });
  });

  it('separa los mixtos de los escolarizados con la misma sección', () => {
    const plan = planearCierre({
      ...base,
      grupos: [
        grupo(1, 3),
        grupo(2, 3, { modalidad: 'MIXTO', nombre: '306-SA' }),
      ],
      alumnos: [],
      copiarGrupos: true,
    });

    expect(plan.copias.map((c) => [c.nombre, c.modalidad])).toEqual([
      ['406A', 'ESCOLARIZADO'],
      ['406-SA', 'MIXTO'],
    ]);
  });
});

describe('lotesDeAlumnos', () => {
  it('agrupa por semestre y grupo destino', () => {
    const lotes = lotesDeAlumnos(
      [
        { id: 1, semestre: 4, copiaDe: 7 },
        { id: 2, semestre: 4, copiaDe: 7 },
        { id: 3, semestre: 4, copiaDe: null },
        { id: 4, semestre: 8 },
      ],
      new Map([[7, 70]]),
    );

    expect(lotes).toEqual([
      { semestre: 4, grupoId: 70, ids: [1, 2] },
      { semestre: 4, grupoId: null, ids: [3] },
      { semestre: 8, ids: [4] },
    ]);
  });
});
