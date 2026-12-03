import { IsString, Matches } from 'class-validator';

export class RegistrarCodigoDto {
  @Matches(/^\d{4}$/, { message: 'El código son cuatro dígitos.' })
  @IsString()
  codigo: string;
}
