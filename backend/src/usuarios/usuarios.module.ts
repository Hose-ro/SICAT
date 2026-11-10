import { Module } from '@nestjs/common';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { CorreoCodigosService } from '../common/correo-codigos.service';

@Module({
  imports: [NotificacionesModule],
  controllers: [UsuariosController],
  providers: [UsuariosService, CorreoCodigosService],
  exports: [UsuariosService, CorreoCodigosService],
})
export class UsuariosModule {}
