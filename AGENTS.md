# Crédito Negocios — instrucciones operativas
Metodología común: AI Team OS 4.1.0-rc.2 (adopción GO condicionada, no certificación estable). Fuente oficial: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/AGENTS.md
Esta entrada sustituye las reglas generales v2/v3 de la copia histórica ai-team-os/. Mantener las decisiones, memoria, arquitectura y controles específicos de Crédito Negocios; no copiar toda la biblioteca central.

## Trabajar sin interferencias
- Confirmar repositorio, rama, cambios existentes, PR abiertos y alcance antes de editar. No alterar ramas de otro trabajo, ni rebase, merge o despliegue sin autorización explícita. Agrupar cambios relacionados para evitar commits y CI innecesarios.
- Consulta/revisión: sólo lectura. Implementación autorizada: rama aislada y pruebas focalizadas según riesgo. No crear tareas, informes, archivos de memoria o commits por rutina.
- Cargar únicamente la perspectiva o Skill pertinente; no simular agentes independientes. Consultar fuentes oficiales actuales y el estado real cuando aporte valor. Si no se puede acceder al maestro, usar estas restricciones conservadoras e indicar el límite.
- Validar cambios de texto de forma focalizada; funciones según impacto; auth, permisos, datos, APIs críticas y dinero requieren controles reforzados y evidencia. No dar por aprobadas pruebas no ejecutadas.
- Mantener separación de ambientes: staging Railway PostgreSQL; producción Supabase PostgreSQL; aplicación Railway. Producción es fuente de verdad. No cambiar arquitectura ni crear infraestructura adicional sin autorización. Preservar aislamiento por tenant/broker, reglas comerciales, legales y datos existentes.
- Requieren autorización específica: producción (incluido rollback), datos reales, migraciones de producción, borrados, credenciales, permisos, cambios de stack, gastos, pagos, envíos externos, merge y promoción de conocimiento. No usar datos reales para pruebas; no exponer secretos.
- Las decisiones y diseños aprobados no se modifican fuera del alcance. Leer DESIGN.md si existe y si afecta UI; no exigir crearlo ni instalar herramientas para tareas ajenas.
- Registrar sólo decisiones y aprendizajes relevantes, con autorización para compartirlos y sin datos privados. Mantener documentación específica del proyecto, sin sustituirla por la del maestro.

## Referencias bajo demanda (revisión fijada)
- Permisos: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/autonomy.md
- Calidad: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/quality.md
- Evidencia: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/gates/evidence.md
- Skills: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/docs/adoption/SKILLS_INDEX.md
- Memoria: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/memory.md

No se presume acceso automático al repositorio maestro ni sincronización de herramientas. Si una referencia no está disponible, no inventar su contenido. Las reglas heredadas de ai-team-os/docs/ son material histórico y no autorizan acciones ni sustituyen esta entrada.
