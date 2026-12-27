# Gravle (antes Physle)

Juego diario de física, en inglés. Hay **10 experimentos**: Balance, Where will it land?, Which finishes first?, Bank shot, Will it stand?, Loop the loop, Laser, Bridge, Float or sink? y Gears. Cada día salen 5 en el primer intento y los otros 5 en el segundo. Cuentas con Google o email y rankings diario, semanal y por países.

## Cómo funciona

- **Dos retos por día.** El intento 1 es el reto común (A) con 5 experimentos; el intento 2 (B) trae los otros 5. En el ranking cuenta tu mejor intento del día.
- **Rotación semanal** (`scripts/generate.mjs`): cada experimento sale 3 o 4 veces por semana en el reto A, como mucho 2 del mismo tipo de respuesta por día (tocar un punto, deslizar o elegir), y de un día a otro se repiten entre 1 y 3.
- **Física de los experimentos:** los cinco primeros en `scripts/rounds.mjs`, los cinco nuevos en `scripts/rounds2.mjs`.
- **Laboratorio:** `/?lab` (o `/?demo`) deja jugar todos los experimentos (los 14 de la rotación y los 4 retirados), en cualquier nivel y tantas veces como quieras, y probar todas las canicas y estelas de la tienda. No cuenta para ranking, racha ni monedas. `node scripts/lab.mjs` regenera `public/lab/1.json`, `2.json` y `3.json` (semillas propias, sin relación con los retos diarios).
- **Retos entre amigos:** al terminar, «Challenge a friend» comparte `gravle.app/?vs=<código>` con tu intento del reto común (A). Quien lo abre juega los mismos 5 experimentos, ve ronda a ronda lo que sacaste y al final quién gana.
- **Jugadores de relleno: apagados** desde el 27 dic 2026 (`BOTS = "0"` en `wrangler.jsonc`). El ranking solo enseña gente real.
- **Gus en el ranking** (`src/gus.js`): la mascota saca cada día entre 90 y 249 puntos. Va marcado como «mascot», no cuenta como jugador ni ocupa puesto. Con `GUS = "0"` en `wrangler.jsonc` se apaga. Su cara (`public/gus.png`) sale de `promo/marca.py`.
- **Gus asomado** (`public/gus-web.js`, dibujo en `public/gus.js`): se asoma por el borde del tablero, sigue el puntero o el último toque con el ojo y suelta frases (lista `SAY`). Nunca da pistas de la respuesta. El juego le avisa con `GusWeb.on(...)`; si se quitan sus dos `<script>` de `index.html`, todo sigue igual.
- **Vídeo de tu tirada:** «Share your fail» (`public/clip.js`) repite una ronda con `PhysleGame.theater()` y la graba en el navegador (720×1280). No se sube nada.
- **Retos de los vídeos:** `public/videos.json` (se genera con `node scripts/videos.mjs`) guarda las rondas que quedan sin respuesta en los Shorts. `/?v=N` abre la del vídeo N.
- **Pulso diario:** `/api/pulse?days=14` devuelve totales por día (jugadores, nuevos, que vuelven, partidas por red, retos de vídeo jugados, clips). Solo sumas, sin datos personales. Lo usa la retrospectiva diaria.
- **Vídeos y perfiles de promoción:** `promo/` (guiones, montador, voz e imágenes de los canales). `bash promo/setup.sh`, `npx wrangler dev --port 8787`, `python3 promo/render.py full 1` y `python3 promo/marca.py`.
- **Primera ronda fácil:** `scripts/generate.mjs` pone siempre primero un experimento que se entiende de un vistazo.
- **Protector de racha:** con cuenta, la racha se calcula en el servidor (vale en cualquier dispositivo). En la tienda se compran protectores (200 monedas, máximo 2) que se gastan solos si faltas un día. Necesita `migrations/0004_freezes.sql`; sin ella todo funciona igual, solo que sin protectores.
- **Canicas de racha:** Ember (3 días), Aurora (10) y Supernova (30) no se compran: el servidor las regala al llegar a la racha (solo con cuenta) y la web lo celebra.
- **Primera visita:** bienvenida + calentamiento de 2 rondas guiadas (`public/warmup.json`, se regenera con `node scripts/warmup.mjs`) y de ahí al reto del día. El registro se ofrece al terminar la primera partida, no antes.
- **Recordatorios y app instalable:** `manifest.webmanifest` + `sw.js` (sin caché) hacen que Gravle se pueda instalar. Al terminar una partida se ofrecen avisos: uno cuando salen los experimentos (cron `*/5 16 * * *`, UTC) y otro si tu racha se acaba esa noche (`*/5 20 * * *`). Las claves VAPID se crean solas en D1; los avisos van vacíos y el service worker pide el texto a `/api/push/msg`. Cada pasada manda unos 40 avisos (límite del plan gratuito), así que en una hora llegan a unos 480 por tanda. En iPhone solo funcionan con Gravle añadido a la pantalla de inicio (iOS 16.4+).
- **Estadísticas personales:** `/api/stats` (con cuenta o, sin ella, las de este dispositivo): partidas, media, mejor, rachas, rondas perfectas, media por experimento («ADN de físico»), calendario y mejor partida, con tarjeta para compartir. Los experimentos de cada día salen de `public/days/index.json`, que `scripts/generate.mjs` rehace cada vez.
- **Experimentos nuevos (solo en el laboratorio de momento):** «Stopwatch» (`clock`: ¿cuánto tarda la canica en llegar a la meta? Se responde con un cronómetro semicircular; hielo y arena cambian el ritmo) y «Bounce» (`bounce`: ¿a qué altura llega tras el bote N?). Generadores en `scripts/rounds5.mjs`. Para meterlos en el reto diario, añádelos a `GAMES` y `GROUP` en `scripts/generate.mjs` (y a `buildSet`).
- **El servidor puntúa.** Los retos con sus respuestas están en `public/days/`, pero el servidor bloquea su descarga. El navegador solo recibe la escena; envía su predicción y recibe el resultado y la animación.
- **Sin cuenta se puede jugar**, pero esas partidas no entran en el ranking. Los intentos se cuentan por cuenta **y** por dispositivo, para que nadie practique sin cuenta y luego juegue con ventaja.
- **Ranking:** diario (mejor intento del día), semanal (suma de lunes a domingo) y por países (media de sus jugadores). Se puede filtrar por país.
- **Dificultad:** lunes y martes fácil, de miércoles a viernes media, sábado y domingo difícil.

```
config.json                nombre, fecha del reto #1 y zona horaria
wrangler.jsonc             configuración de Cloudflare (base de datos, Firebase)
src/worker.js              servidor: API, puntuación, intentos, cuentas, rankings
migrations/0001_init.sql   tablas de la base de datos
scripts/rounds.mjs         los cinco experimentos: física y filtros de calidad
scripts/generate.mjs       crea los retos A y B de cada día
scripts/validate.mjs       comprueba que los retos estén completos
public/                    la web: index.html, app.js (cuentas y pantallas),
                           game.js (el juego), scoring.js (puntuación),
                           privacy.html, firebase-config.js, days/
.github/workflows/         genera retos nuevos cada noche
```

## Puesta en marcha (una sola vez)

### 1. Firebase: las cuentas

1. Entra en [console.firebase.google.com](https://console.firebase.google.com) y crea un proyecto llamado `physle`. Analytics no hace falta.
2. **Compilación → Authentication → Comenzar**. En *Método de acceso*, activa **Google** y **Correo electrónico/contraseña**.
3. En **Authentication → Configuración → Dominios autorizados**, añade `donde-cae.vmalvarezcamarero.workers.dev` y, más adelante, tu dominio propio.
4. **Configuración del proyecto (rueda) → General → Tus apps → icono web `</>`**. Registra la app como `physle` y copia los valores de `firebaseConfig` en `public/firebase-config.js`.
5. Copia el **ID del proyecto** (por ejemplo `physle-1a2b3`) en `wrangler.jsonc`, en `FIREBASE_PROJECT_ID`.

### 2. Cloudflare D1: la base de datos

1. En el panel de Cloudflare: **Storage & databases → D1 SQL database → Create**. Nómbrala `physle`.
2. Copia el **Database ID** en `wrangler.jsonc`, en `database_id`.
3. Abre la base de datos → pestaña **Console**. Pega el contenido de `migrations/0001_init.sql` y pulsa **Execute**. Después haz lo mismo con `migrations/0002_shop.sql` (monedas y tienda) , con `migrations/0003_trails.sql` (estelas de la canica) , con `migrations/0004_freezes.sql` (protectores de racha) y con `migrations/0005_push.sql` (recordatorios).

### 3. Subir a GitHub

Sube todos los archivos al repositorio y sobrescribe los anteriores. **No subas** `.dev.vars` ni las carpetas `node_modules` y `.wrangler`. Cloudflare despliega solo en cada cambio.

En el proyecto de Cloudflare (**Settings → Build**) los comandos deben ser:
- Build command: vacío
- Deploy command: `npx wrangler deploy`

### 4. Completa la política de privacidad

En `public/privacy.html`, sustituye `[YOUR FULL NAME]` y `[YOUR CONTACT EMAIL]` (aparece dos veces). La edad mínima para crear cuenta es 16 años, la más exigente del RGPD en la UE, para que valga en todos los países.

## Probar en tu ordenador

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run db:local          # crea la base de datos local
npm run dev               # http://localhost:8787
```

En local puedes simular una cuenta sin Firebase: `http://localhost:8787/?testuser=ana`. Para eso crea un archivo `.dev.vars` con la línea `ALLOW_TEST_AUTH=1`. Esto **nunca** funciona en producción.

## Tareas habituales

```bash
node scripts/generate.mjs --days 60                    # generar más días
node scripts/generate.mjs --from 2026-12-01 --days 7   # desde una fecha
npm run validate                                       # comprobar los retos
```

- **Cambiar la fecha del reto #1:** `launch` en `config.json`. Después regenera los días futuros con `--force`.
- **Puntuación:** `public/scoring.js`. La usan el servidor y la web.
- **Monedas y tienda:** `public/shop.js` (cuántas monedas se ganan, precios, canicas, estelas, colores de nombre, rarezas y la oferta del día). Las monedas solo las da y las cobra el servidor.
- **Página de error:** `public/404.html`.
- **Número de intentos:** `MAX_ATTEMPTS` en `src/worker.js`. Ya está preparado para un tercer intento a cambio de ver un vídeo.
- **Nombres prohibidos:** lista `BANNED` en `src/worker.js`.
- **Dominio propio** (por ejemplo `physle.com`): cómpralo, y luego en Cloudflare entra en el proyecto → **Domains → Add Domain**. Añádelo también a los dominios autorizados de Firebase.

## Pendiente

- Tercer intento viendo un anuncio. En la web, la opción habitual es la *Ad Placement API* de Google (AdSense para juegos); requiere aviso de cookies y consentimiento.
- Imagen de vista previa por día para compartir.
- Moderación de nombres más completa.
