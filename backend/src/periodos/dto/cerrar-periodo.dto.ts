import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  Matches,
} from 'class-validator';

export class CerrarPeriodoDto {
  /** El periodo que se cierra; tiene que ser el que está en curso. */
  @Matches(/^\d{4}-[AB]$/, { message: 'El periodo debe ser AAAA-A o AAAA-B' })
  clave: string;

  /** Copiar los grupos un semestre arriba, con sus alumnos y sin horarios. */
  @IsBoolean()
  copiarGrupos: boolean;

  /** Grupos que no se copian aunque `copiarGrupos` esté activo. */
  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  @IsInt({ each: true })
  gruposSinCopiar?: number[];
}
