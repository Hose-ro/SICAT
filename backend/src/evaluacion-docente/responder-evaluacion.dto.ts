import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAXIMO_PREGUNTAS } from './evaluacion-docente.service';

export class ResponderEvaluacionDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  materiaId: number;

  @ApiProperty({
    type: [Number],
    description: 'Una calificación 1–5 por pregunta',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAXIMO_PREGUNTAS)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(5, { each: true })
  respuestas: number[];
}

export class AplicarEvaluacionDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  carreraId: number;

  @ApiProperty({ example: '2026-B' })
  @IsString()
  @Matches(/^\d{4}-[AB]$/)
  periodo: string;

  @ApiProperty({
    example: '2026-11-23',
    description: 'Primer día (YYYY-MM-DD)',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  abre: string;

  @ApiProperty({
    example: '2026-12-11',
    description: 'Último día (YYYY-MM-DD)',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  cierra: string;

  @ApiProperty({
    type: [String],
    required: false,
    description:
      'Preguntas de la evaluación; sin ellas se conservan las actuales',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAXIMO_PREGUNTAS)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  preguntas?: string[];
}
