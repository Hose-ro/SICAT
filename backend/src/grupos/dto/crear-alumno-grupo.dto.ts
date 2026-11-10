import * as V from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  NUMERO_CONTROL_MENSAJE,
  NUMERO_CONTROL_PATRON,
} from '../../common/identity-normalization';
import {
  ENTREGAS_CODIGOS,
  type EntregaCodigos,
} from './generar-codigos-activacion.dto';

/**
 * Alta de un alumno directamente en el grupo del docente. La carrera y el
 * semestre no se piden: son los del grupo. Tampoco la contraseña: el alumno
 * activa su cuenta con un código de un solo uso.
 */
export class CrearAlumnoGrupoDto {
  @V.Matches(/\S/, { message: 'El texto no puede estar vacío' })
  @ApiProperty({ example: 'Ana López' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nombre: string;

  @V.MaxLength(200)
  @ApiProperty({ example: '225Q0103' })
  @IsString()
  @Matches(NUMERO_CONTROL_PATRON, { message: NUMERO_CONTROL_MENSAJE })
  numeroControl: string;

  /** Cómo le llega su código de activación: en persona o a su correo. */
  @ApiPropertyOptional({ enum: ENTREGAS_CODIGOS, default: 'PERSONA' })
  @V.IsOptional()
  @V.IsIn(ENTREGAS_CODIGOS)
  entrega?: EntregaCodigos;

  @ApiPropertyOptional()
  @V.ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @V.MaxLength(200)
  @ApiPropertyOptional({ example: '9611234567' })
  @V.ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/^\d{10}$/, { message: 'El teléfono debe contener 10 dígitos' })
  telefono?: string;
}
