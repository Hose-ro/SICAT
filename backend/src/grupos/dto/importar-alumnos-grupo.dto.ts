import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { AlumnoImportadoDto } from '../../inscripciones/dto/importar-alumnos.dto';

/**
 * Misma fila que la importación por materia; aquí el destino es el grupo, así
 * que no viaja `grupoId`: es el de la ruta.
 */
export class ImportarAlumnosGrupoDto {
  @ApiProperty({ type: [AlumnoImportadoDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => AlumnoImportadoDto)
  alumnos: AlumnoImportadoDto[];

  /** Saca del grupo a quien ya no viene en la lista (su cuenta se conserva). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  quitarAusentes?: boolean;

  /** Corrige el nombre de quien ya está en el grupo con el de la lista. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  actualizarNombres?: boolean;
}
