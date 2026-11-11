-- CreateTable
CREATE TABLE "ArchivoContenido" (
    "id" SERIAL NOT NULL,
    "tareaArchivoId" INTEGER,
    "entregaArchivoId" INTEGER,
    "mime" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "datos" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivoContenido_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchivoContenido_tareaArchivoId_key" ON "ArchivoContenido"("tareaArchivoId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivoContenido_entregaArchivoId_key" ON "ArchivoContenido"("entregaArchivoId");

-- AddForeignKey
ALTER TABLE "ArchivoContenido" ADD CONSTRAINT "ArchivoContenido_tareaArchivoId_fkey" FOREIGN KEY ("tareaArchivoId") REFERENCES "TareaArchivo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivoContenido" ADD CONSTRAINT "ArchivoContenido_entregaArchivoId_fkey" FOREIGN KEY ("entregaArchivoId") REFERENCES "EntregaArchivo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

