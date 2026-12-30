# Noctis Codex — Seguidor de Campaña para Vampiro: la Mascarada (V5 / V20 / Edad Oscura V20)

Aplicación web local pensada para **Narradores (Storytellers)** de *Vampiro: la Mascarada* y *Vampiro: Edad Oscura*, compatible con **5.ª Edición (V5)**, **20.º Aniversario (V20)** y **Edad Oscura 20.º Aniversario (VDA20)** seleccionable por crónica.

Funciona completamente en local con **Python 3 (solo librería estándar)** y almacenamiento automático en **SQLite**, sin instalaciones adicionales ni conexión a internet.

## Cómo iniciar la aplicación

1. **En Linux (terminal):**
   ```bash
   chmod +x iniciar.sh
   ./iniciar.sh
   ```
   O directamente:
   ```bash
   python3 app.py
   ```
   *(En servidores sin entorno gráfico o sesiones SSH, la app omite automáticamente la apertura del navegador; también puedes pasar `--no-browser` o `--host 0.0.0.0` si deseas acceder en red local.)*
2. **En Windows (doble clic):** ejecuta `iniciar.bat`.
3. **Por terminal en Windows:**
   ```powershell
   py app.py
   ```
   Opciones útiles:
   - `--port 8765` (cambia el puerto)
   - `--host 127.0.0.1` (cambia la dirección de escucha)
   - `--no-browser` (no abre el navegador automáticamente)
   - `--db ruta/a/tu_base.db` (usa un archivo SQLite concreto)

## Control de versiones con Git

El proyecto incluye `.gitignore` y `.gitattributes` (con saltos `LF` para Linux/macOS y `CRLF` para `iniciar.bat`). Tus archivos de campaña locales en `data/*.db` están ignorados por Git para que puedas hacer `git pull`/`push` sin sobrescribir tus partidas. Para respaldar una crónica usa el botón **Exportar** en la barra superior.

Al arrancar por primera vez se crea una crónica de ejemplo en español (*«Madrid Nocturno: Sangre en el Retiro»*, V5) para explorar todas las secciones. Puedes editarla, crear nuevas crónicas en **V5** o **V20**, o borrarla cuando quieras.

## Funciones principales

- **Panel de Crónica:** sinopsis, principios/leyes de la ciudad, estado rápido de la coterie (PJs), escena en foco, relojes de amenaza e intriga, últimos puntos clave y últimas tiradas.
- **Personajes (PJs):** fichas con Salud, Voluntad, **Ansia** (V5) o **Reserva de Sangre** (V20), Humanidad/Manchas, disciplinas, Piedras de Toque y notas secretas del Narrador. Todos los marcadores se actualizan con un clic y se guardan al instante.
- **Hojas de atributos y habilidades completas (V5 / V20):** pulsa **📋 Hoja** en cualquier personaje para editar en 3 columnas sus 9 Atributos, Habilidades completas (27 en V5 / 30 en V20), Virtudes (V20), Especialidades y Ventajas/Defectos. Además incluye un **Combinador de Tirada** que suma dos rasgos (ej. *Destreza + Pelea* o *Carisma + Dominación*) y lanza directamente los dados.
- **Referencia de Tiradas y Disciplinas:** pestaña **📖 Referencia y Disciplinas** (accesible también desde el botón **Reglas** arriba y desde el cajón de dados) para consultar al instante qué se tira al pelear, perseguir, mentir, cazar, etc., un resumen breve de cada Disciplina con qué se tira en cada poder y una pestaña de **Rituales (niveles 1–3) y Auras/Virtudes de Caminos**. Si eliges un personaje, calcula su reserva automáticamente y permite tirar en un clic.
- **Combate y Turnos:** gestor de iniciativa (`1d10 + Destreza + Astucia − heridas` en V20/VDA20 o conflicto de 3 turnos en V5), acciones extra de Celeridad, alertas de deterioro/heridas y marcadores en vivo.
- **Diario de Sesiones y PX:** historial de noches jugadas con resumen *«En la noche anterior…»*, decisiones clave, ganchos, PX acumulados y exportación a **Markdown** / vista imprimible.
- **Dominios, Feudos y Rebaños:** gestión de distritos/feudos con dificultad de caza, estado de Mascarada / Silencio de la Sangre y subida de **mapa local**.
- **Generador rápido de PNJs:** plantilla en 1 clic adaptada a V5, V20 o Edad Oscura V20.
- **Retratos locales y navegación cruzada:** sube retratos de personajes (guardados en `data/uploads/`, ignorados por Git), visibles también en los nodos del Mapa de Relaciones y en `/mesa`. Pulsa etiquetas de personajes en Escenas, Puntos Clave o Dominios para abrir su Hoja Completa.
- **Vista de Mesa para jugadores (`/mesa`):** pantalla pública de solo lectura (sin secretos) con refresco automático cada 3 s. Ideal para una TV/proyector o en red local (`python3 app.py --host 0.0.0.0`).
- **Backups automáticos de SQLite:** cada vez que arranca el servidor se guarda una copia rotativa (últimas 5) en `data/backups/`.
- **Cronómetro de la Noche / Alba:** píldora en la barra superior (y en `/mesa`) con avances `+15 min`, `+30 min`, `+1 h`, `+2 h`, *Siguiente noche* y alerta parpadeante cuando falta ≤ 1 h para el alba.
- **Generador de improvisación (`🎲 Improvisar` / tecla `G`):** nombres + rasgos, presas con resonancia, complicaciones de caza, rumores del Elíseo/Corte y ganchos nocturnos, guardables como Puntos Clave en un clic.
- **Libro de Prestaciones (Boons):** tabla filtrable por tipo (*Trivial, Menor, Mayor, de Vida*), deudor/acreedor y estado (*Pendiente, Saldada, En disputa, Anulada*).
- **Equipo, Refugios/Ghouls y Calculadora de PX:** dentro de la Hoja Completa de cada personaje, con registro de gastos y costes oficiales de V5, V20 y VDA20.
- **Pines interactivos sobre el mapa:** coloca chinchetas con coordenadas sobre el mapa local de *Dominios*, enlázalas a personajes y compártelas (o mantenlas secretas) en `/mesa`.
- **Plantillas propias de PNJ:** botón **★ Plantilla** para guardar cualquier ficha y reutilizarla entre crónicas dentro de *Masillas / PNJ rápido*.
- **Soporte PWA y móvil/tablet:** incluye `manifest.json`, `icon.svg` y Service Worker (`sw.js`) instalable desde el navegador.
- **Tiempo real (SSE), Tirador, Susurros y Handouts en `/mesa`:** los jugadores reciben actualizaciones instantáneas vía Server-Sent Events, pueden elegir su PJ para ver **susurros privados**, leer **cartas/handouts proyectados** y tirar dados públicos desde su móvil.
- **Códice / Wiki con `[[enlaces]]` y `#etiquetas`:** guarda lore, facciones, profecías y cartas proyectables en `/mesa`, enlazadas a fichas de personajes.
- **Asistente guiado de creación de PJ (`✨ Asistente PJ`):** wizard de 4 pasos adaptado a V5, V20 y VDA20 con control de puntos y cálculo automático de Salud, Voluntad, Humanidad/Camino y Sangre.
- **Vínculos de Sangre (1–3) y Organigrama de la Corte:** nuevas pestañas en *Mapa de Relaciones* para linajes Sire→Chiquillo, vínculos de sangre y cargos políticos.
- **Mesa de sonido ambiental (`🎵 Audio` / tecla `M`):** 4 ambientes procedimentales Web Audio (*Lluvia, Cripta, Tensión, Antorchas*), 3 SFX (*Campana, Trueno, Latido*) y reproductor/subida de archivos locales en `data/audio/`.
- **Bestiario ampliado (28 arquetipos por edición):** incluye **9 animales** (*Perro guardián, Sabueso Ghoul, Lobo, Enjambre de ratas, Cuervo, Murciélagos, Oso, Caballo, Serpiente*) además de guardias, vampiros jóvenes/veteranos/antiguos, hombres lobo, Szlachta, espectros y demonios.
- **Semillas listas para jugar:** al crear una crónica puedes elegir empezar vacía o cargar **`Toledo 1242` (VDA20)** o **`Sevilla 1998` (V20)**.
- **Despliegue en Linux / Docker:** incluye `instalar_linux.sh` (crea acceso directo `.desktop`), `Dockerfile` y `docker-compose.yml` (`docker compose up -d`).
- **Atajos de teclado:** `Ctrl+K` (buscar), `D` (dados), `G` (improvisar), `M` (audio), `R` (reglas/referencia), `C` (combate), `S` (Modo Pantalla / ocultar secretos) y `?` (ayuda).
- **Antagonistas y PNJs:** filtros por rol, secta, nivel de amenaza y estado; reserva rápida de dados, dificultad general (V5), motivaciones y secretos.
- **Escenas y Sesiones:** organizadas por sesión, con ambiente sensorial, objetivos, complicaciones, resumen, resolución y etiquetas de personajes implicados.
- **Puntos Clave, Pistas y Relojes:** categorización (Pista, Secreto, Ruptura de Mascarada, Prestación, Profecía, Objeto), control de visibilidad (`Oculto`, `Sospechado`, `Revelado`) y **relojes circulares clicables**.
- **Mapa de Relaciones interactivo (SVG):** arrastra nodos libremente (su posición se guarda en la base de datos), crea o edita vínculos (Sire/Chiquillo, Vínculo de Sangre, Prestación, Aliado, Rival, Enemigo, etc.) y distribúyelos en círculo automáticamente.
- **Modo Pantalla (Ocultar Secretos):** botón en la barra superior que oculta notas secretas del Narrador, escenas/nodos/vínculos marcados como ocultos y pistas aún no descubiertas.
- **Exportar / Importar JSON:** haz copias de seguridad íntegras de cualquier crónica y restáuralas o compártelas en otro equipo.
- **Buscador global:** encuentra al instante PJs, PNJs, antagonistas, escenas y puntos clave.

## Reglas de Dados implementadas

### V5 (5.ª Edición)
- **Reserva + Ansia:** sustituye `min(reserva, ansia)` dados normales por dados de Ansia. Cada `6–9` = 1 éxito; cada pareja de `10s` = +2 éxitos extra (4 por pareja).
  - **Crítico Sangriento:** pareja de `10s` donde al menos uno es dado de Ansia.
  - **Fallo Bestial:** tirada fallida con al menos un `1` en dado de Ansia.
- **Repetición con Voluntad:** selecciona hasta **3 dados normales** (nunca de Ansia) y relánzalos recalculando el resultado.
- **Enardecimiento (Rouse Check):** `1d10` (o `2d10` tomando el mayor si repites). Con `≥6` el Ansia se mantiene; con `≤5` ofrece un botón directo para sumar `+1 Ansia` al personaje.
- **Remordimiento:** mínimo `1d10`; con al menos un `6+` se limpian las Manchas.
- **Frenesí:** tirada sin dados de Ansia.

### V20 / Edad Oscura V20 (20.º Aniversario)
- **Tirada clásica:** dificultad variable (`2–10`). Cada `1` resta 1 éxito.
  - **Fracaso (Botch):** sin éxitos brutos ni éxitos automáticos y al menos un `1` (muestra severidad `×N`).
  - **Especialidad:** cada `10` vale 2 éxitos (o activa la regla opcional de **10s explosivos**).
  - **Éxitos automáticos:** útil al gastar Fuerza de Voluntad.
  - Clasificación clásica de éxito: *Marginal, Moderado, Completo, Excepcional, Fenomenal*.
- **Edad Oscura V20 (`VDA20`):** incluye los 14 Altos y Bajos Clanes + líneas de sangre medievales, facciones/cortes medievales, los **12 Caminos**, hoja completa con las **30 habilidades medievales** (*Arquería, Montar, Comercio, Senescal, Teología, Sabiduría Popular…*), acciones medievales y resumen breve de **20 Disciplinas** (incluyendo *Mortis*, *Valeren*, *Koldunismo* y *Daimoinon*).
- **Tirada de Virtud / Camino / Frenesí / Rötschreck.**

## Ejecutar las pruebas automatizadas

```powershell
py -m unittest discover -s tests -v
```
