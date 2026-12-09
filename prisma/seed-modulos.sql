-- Insertar módulos iniciales
INSERT INTO modulos (nombre, descripcion, icono, href, activo, orden) VALUES
('Mapa', 'Visualización del mapa de zonas e iglesias', 'mapa', '/modulos/mapa', 1, 1),
('Gestión de Ministerios', 'Gestión de zonas, subzonas, iglesias, ministerios y candidatos', 'ministerios', '/modulos/gestion-ministerios', 1, 2),
('Gestor de Credenciales', 'Solicitud y expedición de credenciales de Ministro de Culto', 'credenciales', '/modulos/gestor-credenciales', 1, 3),
('Asistente IA', 'Consulta datos de GMIEF en lenguaje natural', 'asistente', '/modulos/asistente-ia', 1, 4);
