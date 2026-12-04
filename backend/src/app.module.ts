import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { MateriasModule } from './materias/materias.module';
import { AsistenciasModule } from './asistencias/asistencias.module';
import { TareasModule } from './tareas/tareas.module';
import { InscripcionesModule } from './inscripciones/inscripciones.module';
import { UnidadesModule } from './unidades/unidades.module';
import { ClasesModule } from './clases/clases.module';
import { CarrerasModule } from './carreras/carreras.module';
import { SolicitudesModule } from './solicitudes/solicitudes.module';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { AvisosModule } from './avisos/avisos.module';
import { ReunionesModule } from './reuniones/reuniones.module';
import { CalendarioModule } from './calendario/calendario.module';
import { AulasModule } from './aulas/aulas.module';
import { HorariosModule } from './horarios/horarios.module';
import { AcademiasModule } from './academias/academias.module';
import { GruposModule } from './grupos/grupos.module';
import { ReticulaModule } from './reticula/reticula.module';
import { ReportesModule } from './reportes/reportes.module';
import { JefesCarreraModule } from './jefes-carrera/jefes-carrera.module';
import { CalificacionesModule } from './calificaciones/calificaciones.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PeriodosModule } from './periodos/periodos.module';
import { TemarioModule } from './temario/temario.module';
import { BitacoraModule } from './bitacora/bitacora.module';
import { EvaluacionDocenteModule } from './evaluacion-docente/evaluacion-docente.module';
import { TutoriasModule } from './tutorias/tutorias.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, unknown>) => {
        const secret = config.JWT_SECRET;
        if (typeof secret !== 'string' || secret.length < 24) {
          throw new Error(
            'JWT_SECRET es obligatorio y debe contener al menos 24 caracteres',
          );
        }
        if (config.NODE_ENV === 'production' && secret.length < 32) {
          throw new Error(
            'JWT_SECRET debe contener al menos 32 caracteres en producción',
          );
        }
        const frontendUrl = config.FRONTEND_URL;
        if (
          config.NODE_ENV === 'production' &&
          (typeof frontendUrl !== 'string' || !/^https:\/\//.test(frontendUrl))
        ) {
          throw new Error(
            'FRONTEND_URL es obligatorio y debe usar HTTPS en producción',
          );
        }
        const emailAuthEnabled = config.AUTH_EMAIL_ENABLED === 'true';
        if (
          config.NODE_ENV === 'production' &&
          emailAuthEnabled &&
          (typeof config.MAIL_HOST !== 'string' ||
            typeof config.MAIL_FROM !== 'string')
        ) {
          throw new Error(
            'MAIL_HOST y MAIL_FROM son obligatorios cuando AUTH_EMAIL_ENABLED=true',
          );
        }
        if (
          config.NODE_ENV === 'production' &&
          config.CODIGOS_POR_CORREO_ENABLED === 'true' &&
          (typeof config.MAIL_HOST !== 'string' ||
            typeof config.MAIL_FROM !== 'string')
        ) {
          throw new Error(
            'MAIL_HOST y MAIL_FROM son obligatorios cuando CODIGOS_POR_CORREO_ENABLED=true',
          );
        }
        return config;
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 120,
        // Sólo para las pruebas e2e locales, que encadenan más logins por
        // minuto de los que permite el límite de /auth/login.
        skipIf: () => process.env.THROTTLE_DISABLED === '1',
      },
    ]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    UsuariosModule,
    MateriasModule,
    AsistenciasModule,
    TareasModule,
    InscripcionesModule,
    UnidadesModule,
    ClasesModule,
    CarrerasModule,
    SolicitudesModule,
    NotificacionesModule,
    AvisosModule,
    ReunionesModule,
    CalendarioModule,
    AulasModule,
    HorariosModule,
    AcademiasModule,
    GruposModule,
    ReticulaModule,
    ReportesModule,
    JefesCarreraModule,
    CalificacionesModule,
    DashboardModule,
    PeriodosModule,
    TemarioModule,
    BitacoraModule,
    EvaluacionDocenteModule,
    TutoriasModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Sin SENTRY_DSN no hay cliente y el filtro sólo delega al de Nest.
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
