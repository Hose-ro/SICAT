import './instrument';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import {
  InputValidationPipe,
  validateQueryShape,
} from './common/validation/input-validation.pipe';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());
  app.use(
    '/api/auth',
    (_request: Request, response: Response, next: NextFunction) => {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Pragma', 'no-cache');
      next();
    },
  );

  const frontendUrls = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: frontendUrls.length > 1 ? frontendUrls : frontendUrls[0],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  app.useGlobalPipes(new InputValidationPipe());
  app.use(validateQueryShape);

  app.setGlobalPrefix('api');
  // Los archivos de tareas y entregas viven en la BD (ArchivoContenido) y se
  // sirven sólo desde GET /api/uploads/tareas/:filename, tras sesión y
  // pertenencia.

  // Swagger sólo en desarrollo: en producción no se publica el mapa de la API.
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('SICAT API')
      .setDescription('Sistema de Control de Asistencias y Tareas')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 3000;
  const host = process.env.BIND_HOST;
  await (host ? app.listen(port, host) : app.listen(port));
  console.log(`SICAT Backend running on port ${port}`);
  console.log(
    `Swagger docs: http://localhost:${process.env.PORT ?? 3000}/api/docs`,
  );
}

void bootstrap();
