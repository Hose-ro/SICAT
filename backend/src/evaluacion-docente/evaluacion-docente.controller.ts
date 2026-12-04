import {
  Body,
  Controller,
  Get,
  ParseIntPipe,
  Post,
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
import { ResponderEvaluacionDto } from './responder-evaluacion.dto';
import {
  EvaluacionDocenteService,
  pdfEvaluacionDocente,
} from './evaluacion-docente.service';

@ApiTags('Evaluación docente')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('evaluacion-docente')
export class EvaluacionDocenteController {
  constructor(private evaluacion: EvaluacionDocenteService) {}

  @Get('pendientes')
  @Roles('ALUMNO')
  @ApiOperation({
    summary: 'Materias del alumno por evaluar y si está abierta',
  })
  pendientes(@Req() req: AuthenticatedRequest) {
    return this.evaluacion.pendientes(req.user.id);
  }

  @Post()
  @Roles('ALUMNO')
  @ApiOperation({ summary: 'Evaluar al docente de una materia (anónimo)' })
  responder(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ResponderEvaluacionDto,
  ) {
    return this.evaluacion.responder(
      req.user.id,
      dto.materiaId,
      dto.respuestas,
    );
  }

  @Get('resultados')
  @Roles('JEFE_CARRERA')
  @ApiOperation({ summary: 'Promedios por docente de la carrera (jefatura)' })
  resultados(
    @Req() req: AuthenticatedRequest,
    @Query('carreraId', ParseIntPipe) carreraId: number,
    @Query('periodo') periodo?: string,
  ) {
    return this.evaluacion.resultados(req.user.id, carreraId, periodo);
  }

  @Get('resultados/pdf')
  @Roles('JEFE_CARRERA')
  @ApiOperation({ summary: 'Resultados en PDF con el formato institucional' })
  async pdf(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Query('carreraId', ParseIntPipe) carreraId: number,
    @Query('periodo') periodo?: string,
  ) {
    const r = await this.evaluacion.resultados(req.user.id, carreraId, periodo);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=evaluacion-docente-${r.periodo.replace(/[^\w-]+/g, '-')}.pdf`,
    );
    return res.send(await pdfEvaluacionDocente(r));
  }
}
