import { Module } from '@nestjs/common';
import { PeriodosService } from './periodos.service';
import { PeriodosController } from './periodos.controller';
import { CicloPeriodoService } from './ciclo-periodo.service';
import { CicloPeriodoController } from './ciclo-periodo.controller';
import { AvisosModule } from '../avisos/avisos.module';

@Module({
  imports: [AvisosModule],
  providers: [PeriodosService, CicloPeriodoService],
  controllers: [PeriodosController, CicloPeriodoController],
  exports: [PeriodosService, CicloPeriodoService],
})
export class PeriodosModule {}
