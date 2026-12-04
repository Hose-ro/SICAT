import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { pdfKardex } from '../reportes/kardex-pdf';
import { CicloPeriodoService } from './ciclo-periodo.service';
import { CerrarPeriodoDto } from './dto/cerrar-periodo.dto';

@ApiTags('Periodos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('periodos')
export class CicloPeriodoController {
  constructor(private ciclo: CicloPeriodoService) {}

  @Get('ciclo')
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Vista previa de cerrar el periodo en curso y abrir el siguiente',
  })
  vistaPrevia() {
    return this.ciclo.vistaPrevia();
  }

  @Post('ciclo/cerrar')
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Cerrar el periodo en curso y abrir el siguiente (archiva grupos y horarios, sube de semestre a los alumnos)',
  })
  cerrar(@Req() req: AuthenticatedRequest, @Body() dto: CerrarPeriodoDto) {
    return this.ciclo.cerrar(req.user, dto);
  }

  @Get('historial')
  @Roles('DOCENTE', 'ADMIN', 'JEFE_CARRERA', 'ALUMNO')
  @ApiOperation({ summary: 'Periodos cerrados que se pueden consultar' })
  historial() {
    return this.ciclo.historialPeriodos();
  }

  @Get('kardex')
  @Roles('ALUMNO')
  @ApiOperation({
    summary:
      'Historial académico del alumno: sus materias de todos los periodos cerrados',
  })
  miKardex(@Req() req: AuthenticatedRequest) {
    return this.ciclo.kardex(req.user, req.user.id);
  }

  @Get('kardex/pdf')
  @Roles('ALUMNO')
  @ApiOperation({
    summary: 'Historial académico del alumno en PDF (formato institucional)',
  })
  async miKardexPdf(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    return this.enviarPdf(res, await this.ciclo.kardex(req.user, req.user.id));
  }

  @Get('kardex/:alumnoId/pdf')
  @Roles('ADMIN', 'JEFE_CARRERA')
  @ApiOperation({
    summary:
      'Historial académico de un alumno en PDF (jefatura: sólo de sus carreras)',
  })
  async kardexPdf(
    @Req() req: AuthenticatedRequest,
    @Param('alumnoId', ParseIntPipe) alumnoId: number,
    @Res() res: Response,
  ) {
    return this.enviarPdf(res, await this.ciclo.kardex(req.user, alumnoId));
  }

  private async enviarPdf(
    res: Response,
    kardex: Awaited<ReturnType<CicloPeriodoService['kardex']>>,
  ) {
    const nombre =
      `historial-academico-${kardex.alumno.numeroControl ?? kardex.alumno.id}`
        .replace(/[^\w-]+/g, '-')
        .toLowerCase();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=${nombre}.pdf`);
    return res.send(await pdfKardex(kardex));
  }

  @Get('kardex/:alumnoId')
  @Roles('ADMIN', 'JEFE_CARRERA')
  @ApiOperation({
    summary:
      'Historial académico de un alumno (jefatura: sólo de sus carreras)',
  })
  kardex(
    @Req() req: AuthenticatedRequest,
    @Param('alumnoId', ParseIntPipe) alumnoId: number,
  ) {
    return this.ciclo.kardex(req.user, alumnoId);
  }

  @Get('historial/:clave')
  @Roles('DOCENTE', 'ADMIN', 'JEFE_CARRERA', 'ALUMNO')
  @ApiOperation({
    summary:
      'Un periodo cerrado en modo lectura: materias del alumno o cursos del docente/jefatura',
  })
  detalle(@Req() req: AuthenticatedRequest, @Param('clave') clave: string) {
    return this.ciclo.detalle(req.user, clave);
  }

  @Get('historial/:clave/acta')
  @Roles('DOCENTE', 'ADMIN', 'JEFE_CARRERA')
  @ApiOperation({ summary: 'Acta de cierre de un curso de un periodo cerrado' })
  acta(
    @Req() req: AuthenticatedRequest,
    @Param('clave') clave: string,
    @Query('materiaId', ParseIntPipe) materiaId: number,
    @Query('grupoId', ParseIntPipe) grupoId: number,
  ) {
    return this.ciclo.acta(req.user, clave, materiaId, grupoId);
  }
}
