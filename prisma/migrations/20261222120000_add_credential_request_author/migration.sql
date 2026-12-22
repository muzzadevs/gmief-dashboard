ALTER TABLE `solicitudes_credencial`
    ADD COLUMN `solicitante_clave` VARCHAR(32) NULL,
    ADD COLUMN `solicitante_nombre` VARCHAR(150) NULL,
    ADD COLUMN `solicitante_codigo` VARCHAR(50) NULL,
    ADD INDEX `solicitudes_credencial_solicitante_clave_fecha_idx` (`solicitante_clave`, `fecha`);

-- Recuperar solo solicitudes con un autor inequívoco en la auditoría de creación.
UPDATE `solicitudes_credencial` AS s
JOIN (
    SELECT `entidad_id`, MIN(`id`) AS `auditoria_id`
    FROM `auditoria`
    WHERE `entidad` = 'Solicitud de credenciales'
      AND `accion` = 'CREAR'
      AND `metodo` = 'POST'
      AND `ruta` IN ('/api/solicitudes-credencial', '/api/solicitudes-credencial/')
      AND (`actor_id` > 0 OR (`actor_id` IS NULL AND `actor_nombre` = 'Administrador'))
    GROUP BY `entidad_id`
    HAVING COUNT(DISTINCT COALESCE(CONCAT('ministerio:', `actor_id`), 'admin')) = 1
) AS autores ON autores.`entidad_id` = CAST(s.`id` AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci
JOIN `auditoria` AS a ON a.`id` = autores.`auditoria_id`
LEFT JOIN `ministerios` AS m ON m.`id` = a.`actor_id`
SET s.`solicitante_clave` = COALESCE(CONCAT('ministerio:', a.`actor_id`), 'admin'),
    s.`solicitante_nombre` = CASE
        WHEN a.`actor_id` IS NULL THEN 'Administrador Sistema'
        ELSE COALESCE(NULLIF(TRIM(CONCAT_WS(' ', m.`nombre`, m.`apellidos`)), ''), a.`actor_nombre`)
    END,
    s.`solicitante_codigo` = m.`codigo`;
