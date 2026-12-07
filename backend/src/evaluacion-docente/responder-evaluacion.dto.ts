import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PREGUNTAS_EVALUACION } from './evaluacion-docente.service';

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
  @ArrayMinSize(PREGUNTAS_EVALUACION.length)
  @ArrayMaxSize(PREGUNTAS_EVALUACION.length)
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
}
