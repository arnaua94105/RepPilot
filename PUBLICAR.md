# Publicar REP PILOT, paso a paso

Los pasos 1 a 3 crean la dirección, el 4 la conecta con Hevy y el 6 envía la app al concurso.

## 1. Sube el código a GitHub

1. Crea en GitHub un repositorio vacío llamado `rep-pilot`.
2. En la web de GitHub, en Settings > Emails, activa la opción de mantener tu correo privado y copia la dirección `noreply` que te da. Así tu correo no queda público en cada cambio.
3. Abre una terminal en la carpeta del proyecto y ejecuta, con tus datos:

```
git init -b main
git config user.name "Arnau Garcia Lluch"
git config user.email "TU-DIRECCION-NOREPLY"
git add .
git status
```

Comprueba que en la lista **no** aparecen `.env`, `insignias-hevy` ni `prototipo`. Después:

```
git commit -m "REP PILOT"
git remote add origin https://github.com/TU-USUARIO/rep-pilot.git
git push -u origin main
```

## 2. Crea el alojamiento

1. Entra en https://render.com y conecta tu cuenta de GitHub.
2. Elige New > Blueprint y selecciona el repositorio. Render leerá `render.yaml`.
3. Te pedirá tres valores. En `CONTACTO` pon un correo que no te importe hacer público: sale en la página de privacidad. En `HEVY_CLIENT_ID` y `HEVY_CLIENT_SECRET` escribe `pendiente` por ahora.
4. Revisa el precio antes de aceptar. El plan de pago hace falta porque el gratuito no guarda la base de datos.

## 3. Apunta tu dirección

Será parecida a `https://rep-pilot.onrender.com`. Abre `/demo` y `/privacy` para ver que funciona.

Si usas un dominio propio, añade la variable `URL_PUBLICA` con esa dirección, empezando por `https://`.

## 4. Conecta Hevy

1. En https://developers.hevy.com/apps crea una app:
   - Permisos: `read-workout`, `modify-routine` y `read-exercise`.
   - Redirect URL: `TU-DIRECCION/oauth/callback`
   - Webhook: `TU-DIRECCION/hevy-webhook`
2. Copia el ID y el secreto en Render, en Environment. No los pongas en el código, en GitHub ni en el formulario.

## 5. Pruébala con tu cuenta

Es lo único que no se ha podido probar sin tus claves, así que no te lo saltes.

1. En Hevy, duplica una rutina para usarla de prueba.
2. Entra en la app, guarda un cambio en esa rutina y mira en Hevy que el peso es correcto y que el resto sigue igual: notas, superseries, descansos y carpeta.
3. Deshaz el cambio y vuelve a mirarlo.
4. Registra un entreno y comprueba que aparece.
5. Ábrela en un móvil de verdad y prueba a compartir el rango.
6. Borra tus datos y vuelve a entrar.

## 6. Envíala

1. Pide la revisión a Hevy en cuanto funcione. Sin ella solo entran 10 cuentas. El texto está en `CONCURSO.md`.
2. Rellena el formulario de https://developers.hevy.com/labs con los textos y las tres capturas.
3. Plazo: 16 de enero de 2027, 23:59 PST (las 8:59 del 17 de enero en España).

El premio Community Choice cuenta las cuentas conectadas hasta el 19 de enero a las 23:59 PST, así que la aprobación de Hevy es lo que más urge.

## Después de publicar

- No cambies `CLAVE_DATOS`: todo el mundo tendría que volver a conectarse.
- Cada vez que subas cambios a GitHub, Render pasa las pruebas y publica la versión nueva si van bien.
- Las insignias con el logo de Hevy están en `insignias-hevy` y no se suben. Para usarlas necesitas el permiso escrito de Hevy; entonces quita esa carpeta de `.gitignore` y añade `INSIGNIAS=hevy`.
