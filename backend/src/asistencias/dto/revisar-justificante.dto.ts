import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { SanitizeText } from '../../common/validation/transforms';

export class RevisarJustificanteDto {
  @IsBoolean()
  aceptar: boolean;

  @IsOptional()
  @SanitizeText()
  @IsString()
  @MaxLength(500)
  respuesta?: string;
}
