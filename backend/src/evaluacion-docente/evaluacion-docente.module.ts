import { Module } from '@nestjs/common';
import { PeriodosModule } from '../periodos/periodos.module';
import { EvaluacionDocenteController } from './evaluacion-docente.controller';
import { EvaluacionDocenteService } from './evaluacion-docente.service';

@Module({
  imports: [PeriodosModule],
  controllers: [EvaluacionDocenteController],
  providers: [EvaluacionDocenteService],
})
export class EvaluacionDocenteModule {}
