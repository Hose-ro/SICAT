import { Module } from '@nestjs/common';
import { JefesCarreraModule } from '../jefes-carrera/jefes-carrera.module';
import { TutoriasController } from './tutorias.controller';
import { TutoriasService } from './tutorias.service';

@Module({
  imports: [JefesCarreraModule],
  controllers: [TutoriasController],
  providers: [TutoriasService],
})
export class TutoriasModule {}
