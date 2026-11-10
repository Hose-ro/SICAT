import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** La versión del aviso que el usuario acaba de leer y aceptar. */
export class AceptarAvisoPrivacidadDto {
  @ApiProperty({ example: '2026-11-05' })
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  version: string;
}
