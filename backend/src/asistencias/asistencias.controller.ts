import { JustificarFaltaDto } from './dto/justificar-falta.dto';
import { RegistrarParticipacionDto } from './dto/participacion.dto';
import type { AuthenticatedRequest } from '../auth/auth.types';
import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  Req,
  ParseIntPipe,
  Query,
  UploadedFile,
  UseInterceptors,
  Res,
  Patch,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  comprobanteUploadOptions,
  JustificantesService,
} from './justificantes.service';
import { AsistenciasService } from './asistencias.service';
import { ReportesService } from '../reportes/reportes.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PasarListaDto } from './dto/pasar-lista.dto';
import { ActualizarAsistenciaDto } from './dto/actualizar-asistencia.dto';
import { RegistrarCodigoDto } from './dto/registrar-codigo.dto';
import { PaseListaService } from './pase-lista.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('asistencias')
export class AsistenciasController {
  constructor(
    private readonly asistenciasService: AsistenciasService,
    private readonly reportesService: ReportesService,
    private readonly justificantesService: JustificantesService,
    private readonly paseLista: PaseListaService,
  ) {}

  @Post('pasar-lista')
  @Roles('DOCENTE')
  pasarLista(@Req() req, @Body() dto: PasarListaDto) {
    return this.asistenciasService.pasarLista(req.user, dto);
  }

  @Patch('sesion/:claseSesionId/participacion')
  @Roles('DOCENTE')
  participacion(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: RegistrarParticipacionDto,
  ) {
    return this.asistenciasService.registrarParticipacion(id, req.user, dto);
  }

  @Get('sesion/:claseSesionId/pase')
  @Roles('DOCENTE')
  estadoPase(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paseLista.estado(id, req.user);
  }

  @Post('sesion/:claseSesionId/pase')
  @Roles('DOCENTE')
  abrirPase(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paseLista.abrir(id, req.user);
  }

  @Post('sesion/:claseSesionId/pase/extender')
  @Roles('DOCENTE')
  extenderPase(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paseLista.extender(id, req.user);
  }

  @Post('sesion/:claseSesionId/pase/cerrar')
  @Roles('DOCENTE')
  cerrarPase(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paseLista.cerrar(id, req.user);
  }

  /** El alumno se registra con el código que dicta el docente. */
  @Post('sesion/:claseSesionId/registrar')
  @Roles('ALUMNO')
  registrarConCodigo(
    @Param('claseSesionId', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: RegistrarCodigoDto,
  ) {
    return this.paseLista.registrar(id, req.user.id, dto.codigo);
  }

  @Get('sesion/:claseSesionId')
  @Roles('DOCENTE')
  listaSesion(@Param('claseSesionId', ParseIntPipe) id: number, @Req() req) {
    return this.asistenciasService.obtenerListaSesion(id, req.user);
  }

  @Get('materia/:materiaId')
  @Roles('DOCENTE')
  resumenMateria(
    @Req() req,
    @Param('materiaId', ParseIntPipe) materiaId: number,
    @Query('unidadId') unidadId?: string,
  ) {
    return this.asistenciasService.obtenerResumenMateria(
      materiaId,
      req.user,
      unidadId ? parseInt(unidadId, 10) : undefined,
    );
  }

  @Get('alumno/:alumnoId/materia/:materiaId')
  @Roles('DOCENTE')
  asistenciasAlumno(
    @Req() req,
    @Param('alumnoId', ParseIntPipe) alumnoId: number,
    @Param('materiaId', ParseIntPipe) materiaId: number,
  ) {
    return this.asistenciasService.obtenerAsistenciasAlumno(
      alumnoId,
      materiaId,
      req.user,
    );
  }

  @Get('mis-asistencias/:materiaId')
  @Roles('ALUMNO')
  misAsistencias(
    @Req() req,
    @Param('materiaId', ParseIntPipe) materiaId: number,
  ) {
    return this.asistenciasService.obtenerAsistenciasAlumno(
      req.user.id,
      materiaId,
      req.user,
    );
  }

  @Get('mis-resumen')
  @Roles('ALUMNO')
  miResumen(@Req() req) {
    return this.asistenciasService.obtenerResumenAlumnoPorMateria(req.user.id);
  }

  /** El alumno manda su justificante; la falta cuenta hasta que el docente lo acepte. */
  @Post(':id/justificar')
  @Roles('ALUMNO')
  @UseInterceptors(FileInterceptor('archivo', comprobanteUploadOptions))
  justificar(
    @Param('id', ParseIntPipe) id: number,
    @Req() req,
    @Body() dto: JustificarFaltaDto,
    @UploadedFile() archivo?: Express.Multer.File,
  ) {
    return this.justificantesService.solicitar(
      req.user.id,
      id,
      dto.justificacion,
      archivo,
    );
  }

  @Get('reporte/:materiaId')
  @Roles('DOCENTE')
  datosReporte(
    @Req() req,
    @Param('materiaId', ParseIntPipe) materiaId: number,
    @Query('sesionId') sesionId?: string,
    @Query('grupoId') grupoId?: string,
    @Query('fecha') fecha?: string,
    @Query('semana') semana?: string,
    @Query('mes') mes?: string,
    @Query('unidadId') unidadId?: string,
    @Query('docenteId') docenteId?: string,
  ) {
    return this.asistenciasService.obtenerDatosReporte(req.user, materiaId, {
      sesionId: sesionId ? parseInt(sesionId, 10) : undefined,
      grupoId: grupoId ? parseInt(grupoId, 10) : undefined,
      fecha,
      semana,
      mes,
      unidadId: unidadId ? parseInt(unidadId, 10) : undefined,
      docenteId: docenteId ? parseInt(docenteId, 10) : undefined,
    });
  }

  @Get('historial')
  @Roles('DOCENTE')
  historial(
    @Req() req,
    @Query('materiaId') materiaId?: string,
    @Query('grupoId') grupoId?: string,
    @Query('fecha') fecha?: string,
    @Query('semana') semana?: string,
    @Query('mes') mes?: string,
    @Query('unidadId') unidadId?: string,
    @Query('docenteId') docenteId?: string,
  ) {
    return this.asistenciasService.obtenerHistorial(req.user, {
      materiaId: materiaId ? parseInt(materiaId, 10) : undefined,
      grupoId: grupoId ? parseInt(grupoId, 10) : undefined,
      fecha,
      semana,
      mes,
      unidadId: unidadId ? parseInt(unidadId, 10) : undefined,
      docenteId: docenteId ? parseInt(docenteId, 10) : undefined,
    });
  }

  @Get('filtros-disponibles')
  @Roles('DOCENTE')
  filtrosDisponibles(
    @Req() req,
    @Query('materiaId') materiaId?: string,
    @Query('grupoId') grupoId?: string,
    @Query('docenteId') docenteId?: string,
    @Query('unidadId') unidadId?: string,
    @Query('orden') orden?: string,
  ) {
    return this.asistenciasService.obtenerFiltrosDisponibles(req.user, {
      materiaId: materiaId ? parseInt(materiaId, 10) : undefined,
      grupoId: grupoId ? parseInt(grupoId, 10) : undefined,
      docenteId: docenteId ? parseInt(docenteId, 10) : undefined,
      unidadId: unidadId ? parseInt(unidadId, 10) : undefined,
      orden,
    });
  }

  @Patch(':id')
  @Roles('DOCENTE')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Req() req,
    @Body() dto: ActualizarAsistenciaDto,
  ) {
    return this.asistenciasService.actualizarAsistencia(id, req.user, dto);
  }

  @Get('exportar/:materiaId')
  @Roles('DOCENTE')
  async exportar(
    @Req() req,
    @Param('materiaId', ParseIntPipe) materiaId: number,
    @Query('formato') formato: string = 'excel',
    @Query('sesionId') sesionId: string,
    @Query('grupoId') grupoId: string,
    @Query('fecha') fecha: string,
    @Query('semana') semana: string,
    @Query('mes') mes: string,
    @Query('unidadId') unidadId: string,
    @Query('docenteId') docenteId: string,
    @Res() res,
  ) {
    const datos = await this.asistenciasService.obtenerDatosReporte(
      req.user,
      materiaId,
      {
        formato,
        sesionId: sesionId ? parseInt(sesionId, 10) : undefined,
        grupoId: grupoId ? parseInt(grupoId, 10) : undefined,
        fecha,
        semana,
        mes,
        unidadId: unidadId ? parseInt(unidadId, 10) : undefined,
        docenteId: docenteId ? parseInt(docenteId, 10) : undefined,
      },
    );
    if (formato === 'pdf') {
      const buffer = await this.reportesService.generarPdfAsistencias(datos);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=asistencias.pdf',
      );
      return res.send(buffer);
    }
    const buffer = await this.reportesService.generarExcelAsistencias(datos);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=asistencias.xlsx',
    );
    return res.send(buffer);
  }
}
