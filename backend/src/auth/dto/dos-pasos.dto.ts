import { IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DesafioDosPasosDto {
  @ApiProperty({ description: 'Desafío que devolvió el login' })
  @IsString()
  @MaxLength(2000)
  desafio: string;
}

export class VerificarDosPasosDto extends DesafioDosPasosDto {
  @ApiProperty({ description: 'Código de 6 dígitos o de recuperación' })
  @IsString()
  @Matches(/^[\sA-Za-z0-9-]{6,20}$/, { message: 'Código inválido' })
  codigo: string;
}
