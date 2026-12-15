CREATE TABLE `solicitud_credencial_adjuntos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `solicitud_id` INTEGER NOT NULL,
    `tipo` VARCHAR(20) NOT NULL,
    `contenido` LONGBLOB NOT NULL,
    INDEX `solicitud_credencial_adjuntos_solicitud_id_idx` (`solicitud_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `solicitud_credencial_adjuntos_solicitud_id_fkey`
        FOREIGN KEY (`solicitud_id`) REFERENCES `solicitudes_credencial` (`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
