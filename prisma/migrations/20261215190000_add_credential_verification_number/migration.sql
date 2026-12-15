ALTER TABLE `solicitud_credencial_items`
    ADD COLUMN `numero_credencial` VARCHAR(20) NULL,
    ADD COLUMN `token_verificacion` CHAR(32) NULL;

UPDATE `solicitud_credencial_items`
SET `numero_credencial` = CONCAT('IEF-', UPPER(HEX(RANDOM_BYTES(8)))),
    `token_verificacion` = UPPER(HEX(RANDOM_BYTES(16)));

ALTER TABLE `solicitud_credencial_items`
    MODIFY COLUMN `numero_credencial` VARCHAR(20) NOT NULL,
    MODIFY COLUMN `token_verificacion` CHAR(32) NOT NULL,
    ADD UNIQUE INDEX `solicitud_credencial_items_numero_credencial_key` (`numero_credencial`),
    ADD UNIQUE INDEX `solicitud_credencial_items_token_verificacion_key` (`token_verificacion`);
