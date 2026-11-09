import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RevisarJustificanteDto } from './dto/revisar-justificante.dto';
import { JustificantesService } from './justificantes.service';

/** Revisión de los justificantes que mandan los alumnos por sus faltas. */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('justificantes')
export class JustificantesController {
  constructor(private readonly justificantes: JustificantesService) {}

  @Get()
  @Roles('DOCENTE', 'ADMIN')
  listar(
    @Req() req: AuthenticatedRequest,
    @Query('revisados') revisados?: string,
  ) {
    return this.justificantes.listar(req.user, revisados === 'true');
  }

  @Patch(':id')
  @Roles('DOCENTE', 'ADMIN')
  revisar(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RevisarJustificanteDto,
  ) {
    return this.justificantes.revisar(req.user, id, dto.aceptar, dto.respuesta);
  }

  @Get(':id/archivo')
  @Roles('DOCENTE', 'ADMIN', 'ALUMNO')
  async archivo(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const archivo = await this.justificantes.archivo(req.user, id);
    res.setHeader('Content-Type', archivo.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(archivo.nombre)}`,
    );
    return res.send(archivo.contenido);
  }
}
