CREATE TABLE `permisos_especiales` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ministerio_id` INTEGER NOT NULL,
    `modulo_id` INTEGER NOT NULL,
    `permiso_id` INTEGER NOT NULL,

    INDEX `permisos_especiales_ministerio_id_idx`(`ministerio_id`),
    INDEX `permisos_especiales_modulo_id_idx`(`modulo_id`),
    INDEX `permisos_especiales_permiso_id_idx`(`permiso_id`),
    UNIQUE INDEX `permisos_especiales_ministerio_id_modulo_id_permiso_id_key`(`ministerio_id`, `modulo_id`, `permiso_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `permisos_especiales`
    ADD CONSTRAINT `permisos_especiales_ministerio_id_fkey` FOREIGN KEY (`ministerio_id`) REFERENCES `ministerios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `permisos_especiales_modulo_id_fkey` FOREIGN KEY (`modulo_id`) REFERENCES `modulos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `permisos_especiales_permiso_id_fkey` FOREIGN KEY (`permiso_id`) REFERENCES `permisos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
