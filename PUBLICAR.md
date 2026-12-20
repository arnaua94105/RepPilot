# Publicar REP PILOT, paso a paso

El código está en https://github.com/arnaua94105/RepPilot y la web se publica en Netlify.

## 1. Crea la web en Netlify

1. Entra en https://app.netlify.com con tu cuenta de GitHub y elige el plan Free.
2. Elige Add new project > Import an existing project > GitHub y selecciona `RepPilot`.
3. No cambies nada de la configuración: Netlify lee `netlify.toml`. Publica.

La base de datos se crea sola al publicar. Si no aparece, créala en Data & Storage > Database y vuelve a publicar.

## 2. Apunta tu dirección

Será parecida a `https://nombre.netlify.app`. Si quieres otro nombre, cámbialo ahora, antes de conectar Hevy. Abre `/demo` y `/privacy` para ver que funciona. Hasta terminar el paso 3, «Entrar con Hevy» avisa de que aún no está activo.

## 3. Conecta Hevy

1. En https://developers.hevy.com/apps crea una app:
   - Permisos: `read-workout`, `modify-routine` y `read-exercise`.
   - Redirect URL: `TU-DIRECCION/oauth/callback`
   - Webhook: `TU-DIRECCION/hevy-webhook`
2. En Netlify, en Project configuration > Environment variables, añade tres variables:
   - `HEVY_CLIENT_ID` y `HEVY_CLIENT_SECRET`: los que te da Hevy. Marca el secreto como secreto.
   - `CONTACTO`: un correo que no te importe hacer público, porque sale en la página de privacidad.
3. En Deploys, elige Trigger deploy. Sin volver a publicar, las variables no se aplican.

No pongas el secreto en el código, en GitHub ni en el formulario.

## 4. Pruébala con tu cuenta

Es lo único que no se ha podido probar sin tus claves, así que no te lo saltes.

1. En Hevy, duplica una rutina para usarla de prueba.
2. Entra en la app, guarda un cambio en esa rutina y mira en Hevy que el peso es correcto y que el resto sigue igual: notas, superseries, descansos y carpeta.
3. Deshaz el cambio y vuelve a mirarlo.
4. Registra un entreno y comprueba que aparece.
5. Ábrela en un móvil de verdad y prueba a compartir el rango.
6. Borra tus datos y vuelve a entrar.

## 5. Envíala

1. Pide la revisión a Hevy en cuanto funcione. Sin ella solo entran 10 cuentas. El texto está en `CONCURSO.md`.
2. Rellena el formulario de https://developers.hevy.com/labs con los textos y las tres capturas.
3. Plazo: 16 de enero de 2027, 23:59 PST (las 8:59 del 17 de enero en España).

El premio Community Choice cuenta las cuentas conectadas hasta el 19 de enero a las 23:59 PST, así que la aprobación de Hevy es lo que más urge.

## Vigila los créditos

El plan gratuito da 300 créditos al mes. Si se acaban, la web se para hasta el mes siguiente.

- Publicar gasta 15 créditos, y cada cambio que se sube a GitHub publica solo. Junta los cambios.
- Una visita suelta de alguien conectado gasta alrededor de 1 crédito. La demo no usa la base de datos y gasta mucho menos.
- Míralos en Netlify, en Usage & billing. Si bajan mucho en enero, pasa al plan Personal (9 $ al mes, 1.000 créditos).

## Después de publicar

- Si cambias el secreto de Hevy, todo el mundo tendrá que volver a conectarse.
- Si las pruebas fallan, Netlify no publica y se queda la versión anterior.
- No edites `netlify/database/migrations/0001_inicio.sql` después de publicar. Los cambios van en un archivo nuevo.
- Las insignias con el logo de Hevy están en `insignias-hevy` y no se suben. Para usarlas necesitas el permiso escrito de Hevy.
