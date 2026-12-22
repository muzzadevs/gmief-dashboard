ALTER TABLE `solicitudes_credencial`
  ADD COLUMN `motivo_denegacion` VARCHAR(500) NULL;

ALTER TABLE `solicitud_credencial_items`
  ADD COLUMN `caduca_en` DATETIME(3) NULL,
  ADD COLUMN `eliminada_en` DATETIME(3) NULL,
  ADD INDEX `credenciales_vigencia_idx` (`ministerio_id`, `expedida`, `eliminada_en`, `caduca_en`);

-- La credencial es válida hasta el último día del mes impreso, inclusive.
UPDATE `solicitud_credencial_items`
SET `caduca_en` = DATE_ADD(LAST_DAY(DATE_ADD(`fecha_expedicion`, INTERVAL 5 YEAR)), INTERVAL 1 DAY)
WHERE `expedida` = TRUE AND `fecha_expedicion` IS NOT NULL;
