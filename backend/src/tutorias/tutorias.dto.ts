import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class AsignarTutorDto {
  @ApiProperty({ nullable: true, description: 'Docente tutor; null lo quita' })
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  tutorId: number | null;
}

export class SesionTutoriaDto {
  @ApiProperty({ example: '2026-11-20' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Fecha inválida' })
  fecha: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  tema: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notas?: string;

  @ApiProperty({ type: [Number], required: false })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsInt({ each: true })
  alumnoIds?: number[];
}
