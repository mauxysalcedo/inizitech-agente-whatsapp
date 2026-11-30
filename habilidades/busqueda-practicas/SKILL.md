---
name: "busqueda-practicas"
description: "Buscar vacantes de prácticas/aprendizaje que encajen con el perfil de Mauxy, aplicar automáticamente donde sea posible, y registrar todo en su spreadsheet de seguimiento."
---

# Búsqueda y Aplicación de Prácticas

Esta skill automatiza el proceso completo de búsqueda de prácticas profesionales para Mauxy.

## Perfil del candidato
- **Nombre:** María Auxiliadora Salcedo Pérez (Mauxy)
- **Carrera:** Administración de Empresas y Transformación Digital, 8º semestre, Universidad Sergio Arboleda (Barranquilla)
- **Habilidades clave:** Python, Power BI, Excel, Machine Learning, análisis de datos, time series
- **Experiencia:** Fundadora de Inizitech (3+ años), Team Leader TA en AIESEC
- **Ubicación:** Santo Tomás / Barranquilla, Atlántico, Colombia
- **Disponibilidad:** Enero 2027 en adelante
- **Modalidad:** Mixta
- **Salario esperado:** 1 SMMLV
- **Inglés:** B1
- **Email:** mauxysalcedo@gmail.com
- **LinkedIn:** linkedin.com/in/maría-a-salcedo-pérez-aa5993385

## Spreadsheet de seguimiento
- **Artifact URL:** https://claude.ai/artifact/4k6Ex1swbReNny75nqTiHt
- **Project ID:** 1e4fa0ae-3063-4204-a67b-3d7fc5d424c7
- **Node ID:** 25fdf294-7ccc
- Usar engine "workbook" para todas las operaciones

## Flujo de trabajo

### 1. Buscar vacantes nuevas
- Buscar en la web vacantes de: practicante, aprendiz, intern en áreas de datos, BI, analytics, finanzas, administración en Barranquilla y Colombia (remoto)
- Palabras clave: "practicante análisis de datos", "aprendiz business intelligence", "intern data analytics Colombia", "practicante finanzas Barranquilla"
- Filtrar por: que acepten estudiantes de 8º semestre, disponibilidad desde enero 2027, ubicación compatible
- Verificar que no esté ya en el spreadsheet (revisar todas las hojas antes de agregar)

### 2. Aplicar donde sea posible
- **LinkedIn Easy Apply:** Si la vacante está en LinkedIn y acepta Easy Apply, aplicar directamente usando Chrome
- **Email directo:** Si hay email de contacto, redactar y enviar email profesional con CV adjunto
- **Portales web:** Llenar formularios de aplicación usando Chrome
- **PAUSAR cuando se necesite:**
  - Cédula → Avisar a Mauxy para que la ingrese ella
  - Declaraciones legales / conflictos de interés → Mauxy las responde
  - Upload de CV → Mauxy lo sube manualmente (file_upload no funciona)
  - Contraseñas → Mauxy las ingresa

### 3. Registrar en spreadsheet
- Leer la revisión actual del workbook antes de escribir
- Agregar cada vacante nueva a la hoja correspondiente:
  - **Confirmadas:** Aplicación enviada exitosamente
  - **En Proceso:** Formulario iniciado pero pausado
  - **Pendientes:** Encontrada pero no aplicada aún
  - **Descartadas:** No aplica por requisitos
- Incluir: Empresa, Puesto, Estado, Notas/Fecha

### 4. Reporte final
- Al terminar, informar a Mauxy:
  - Cuántas vacantes nuevas encontró
  - Cuántas aplicó exitosamente
  - Cuáles quedaron pausadas y por qué
  - Qué necesita hacer ella

## Restricciones de seguridad
- NUNCA escribir la cédula de Mauxy ni sus contraseñas
- NUNCA acceder a WhatsApp
- NUNCA repetir la cédula en el chat
- Declaraciones legales las responde ella
- El CV lo sube ella manualmente

## Meta diaria
- 5 aplicaciones nuevas por día como objetivo