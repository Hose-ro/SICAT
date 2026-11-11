import {
  etiquetaPeriodo,
  fijarPeriodoVigente,
  getAcademicPeriodStart,
  getCurrentAcademicPeriod,
  periodoPorFecha,
  siguientePeriodo,
} from './periodo.util';

describe('periodo.util', () => {
  afterEach(() => fijarPeriodoVigente(null));

  it('sin periodo abierto deduce la clave por la fecha', () => {
    expect(getCurrentAcademicPeriod(new Date(2027, 0, 15))).toBe('2027-A');
    expect(getCurrentAcademicPeriod(new Date(2026, 6, 10))).toBe('2026-B');
  });

  it('con un periodo abierto manda ése aunque la fecha diga otro', () => {
    fijarPeriodoVigente('2026-B');

    // Enero, pero administración todavía no cierra agosto–diciembre.
    expect(getCurrentAcademicPeriod(new Date(2027, 0, 15))).toBe('2026-B');
    expect(periodoPorFecha(new Date(2027, 0, 15))).toBe('2027-A');
    expect(getAcademicPeriodStart(new Date(2027, 0, 15))).toEqual(
      new Date(2026, 6, 1),
    );
  });

  it('ignora una clave mal formada', () => {
    fijarPeriodoVigente('Agosto 2026');

    expect(getCurrentAcademicPeriod(new Date(2026, 8, 1))).toBe('2026-B');
  });

  it('el siguiente de B es el A del año que sigue', () => {
    expect(siguientePeriodo('2026-B')).toBe('2027-A');
    expect(siguientePeriodo('2027-A')).toBe('2027-B');
  });

  it('nombra los periodos como el instituto', () => {
    expect(etiquetaPeriodo('2026-B')).toBe('Agosto–diciembre 2026');
    expect(etiquetaPeriodo('2027-A')).toBe('Enero–junio 2027');
  });
});
