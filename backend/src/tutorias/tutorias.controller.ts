import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AsignarTutorDto, SesionTutoriaDto } from './tutorias.dto';
import { TutoriasService } from './tutorias.service';

@ApiTags('Tutorías')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tutorias')
export class TutoriasController {
  constructor(private tutorias: TutoriasService) {}

  @Get('mis-grupos')
  @Roles('DOCENTE')
  @ApiOperation({ summary: 'Grupos de los que el docente es tutor' })
  misGrupos(@Req() req: AuthenticatedRequest) {
    return this.tutorias.misGrupos(req.user.id);
  }

  @Get('grupos/:grupoId')
  @Roles('DOCENTE', 'JEFE_CARRERA', 'ADMIN')
  @ApiOperation({ summary: 'Tutor, alumnos y bitácora de tutoría del grupo' })
  detalle(
    @Req() req: AuthenticatedRequest,
    @Param('grupoId', ParseIntPipe) grupoId: number,
  ) {
    return this.tutorias.detalle(req.user, grupoId);
  }

  @Get('grupos/:grupoId/riesgo')
  @Roles('DOCENTE')
  @ApiOperation({ summary: 'Alumnos en riesgo del grupo (para su tutor)' })
  riesgo(
    @Req() req: AuthenticatedRequest,
    @Param('grupoId', ParseIntPipe) grupoId: number,
  ) {
    return this.tutorias.riesgo(req.user, grupoId);
  }

  @Patch('grupos/:grupoId/tutor')
  @Roles('JEFE_CARRERA', 'ADMIN')
  @ApiOperation({ summary: 'Asignar o quitar al tutor del grupo' })
  asignar(
    @Req() req: AuthenticatedRequest,
    @Param('grupoId', ParseIntPipe) grupoId: number,
    @Body() dto: AsignarTutorDto,
  ) {
    return this.tutorias.asignarTutor(req.user, grupoId, dto.tutorId);
  }

  @Post('grupos/:grupoId/sesiones')
  @Roles('DOCENTE')
  @ApiOperation({ summary: 'Registrar una sesión de tutoría' })
  registrar(
    @Req() req: AuthenticatedRequest,
    @Param('grupoId', ParseIntPipe) grupoId: number,
    @Body() dto: SesionTutoriaDto,
  ) {
    return this.tutorias.registrarSesion(req.user.id, grupoId, dto);
  }

  @Delete('sesiones/:id')
  @Roles('DOCENTE')
  @ApiOperation({ summary: 'Borrar una sesión propia' })
  borrar(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.tutorias.borrarSesion(req.user.id, id);
  }
}
