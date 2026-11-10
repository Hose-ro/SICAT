import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export const ENTREGAS_CODIGOS = ['PERSONA', 'CORREO'] as const;
export type EntregaCodigos = (typeof ENTREGAS_CODIGOS)[number];

/** El docente sólo elige cómo se entregan: no reemplaza códigos de cuentas activas. */
export class EntregarCodigosMiGrupoDto {
  @ApiPropertyOptional({ enum: ENTREGAS_CODIGOS, default: 'PERSONA' })
  @IsOptional()
  @IsIn(ENTREGAS_CODIGOS)
  entrega?: EntregaCodigos;
}

export class GenerarCodigosActivacionDto {
  /** También a quienes ya activaron (les reemplaza el código anterior). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  todos?: boolean;

  /** En persona (PDF/Excel para repartir) o al correo institucional. */
  @ApiPropertyOptional({ enum: ENTREGAS_CODIGOS, default: 'PERSONA' })
  @IsOptional()
  @IsIn(ENTREGAS_CODIGOS)
  entrega?: EntregaCodigos;
}
