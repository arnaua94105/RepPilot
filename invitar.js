// Las invitaciones tienen su propia página para que, al compartirlas, se vea su imagen. Aquí se pasa a la app con el código.
const code = (location.pathname.split('/')[2] || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8);
location.replace(code ? '/?unirse=' + code : '/');
