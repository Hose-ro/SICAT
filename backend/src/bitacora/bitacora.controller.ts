import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  BitacoraService,
  excelHistorialCambios,
  pdfHistorialCambios,
} from './bitacora.service';

const entero = new ParseIntPipe({ optional: true });

@ApiTags('Bitácora de cambios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('DOCENTE', 'JEFE_CARRERA', 'ADMIN')
@Controller('bitacora/alumnos/:alumnoId')
export class BitacoraController {
  constructor(private bitacora: BitacoraService) {}

  @Get()
  @ApiOperation({
    summary:
      'Historial de cambios de calificaciones y asistencias de un alumno (docente: de una materia que imparte)',
  })
  historial(
    @Req() req: AuthenticatedRequest,
    @Param('alumnoId', ParseIntPipe) alumnoId: number,
    @Query('materiaId', entero) materiaId?: number,
    @Query('grupoId', entero) grupoId?: number,
  ) {
    return this.bitacora.historialAlumno(req.user, alumnoId, {
      materiaId,
      grupoId,
    });
  }

  @Get(':formato')
  @ApiOperation({
    summary: 'Historial de cambios en PDF o Excel (formato institucional)',
  })
  async exportar(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Param('alumnoId', ParseIntPipe) alumnoId: number,
    @Param('formato') formato: string,
    @Query('materiaId', entero) materiaId?: number,
    @Query('grupoId', entero) grupoId?: number,
  ) {
    const excel = formato === 'xlsx';
    if (!excel && formato !== 'pdf') return res.status(404).send();
    const historial = await this.bitacora.historialAlumno(req.user, alumnoId, {
      materiaId,
      grupoId,
    });
    const nombre =
      `historial-cambios-${historial.alumno.numeroControl ?? alumnoId}`
        .replace(/[^\w-]+/g, '-')
        .toLowerCase();
    res.setHeader(
      'Content-Type',
      excel
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/pdf',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=${nombre}.${formato}`,
    );
    return res.send(
      await (excel ? excelHistorialCambios : pdfHistorialCambios)(historial),
    );
  }
}
