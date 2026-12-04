import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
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
