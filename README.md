# BR Atelier Essence - Tienda de Perfumes

Tienda web simple y funcional con:
- Catálogo público de perfumes
- Carrito y creación de pedidos
- Control de stock (se descuenta al hacer pedido)
- Panel de administración (login admin)
- Gestión de productos (crear/editar/ocultar/eliminar)
- Gestión de pedidos y estados

## Requisitos

- [Node.js](https://nodejs.org/) 18 o superior (incluye npm)

## Instalación

```bash
cd C:\Users\prblm\perfumes-app
npm install
```

## Ejecutar

```bash
npm start
```

Luego abre:
- Tienda: http://localhost:3000
- Admin: http://localhost:3000/admin

## Credenciales admin (por defecto)

- Usuario: `admin`
- Contraseña: `admin123`

> Recomendación: cambia la contraseña. Puedes definir variables de entorno antes de iniciar:

PowerShell:
```powershell
$env:ADMIN_USER="admin"
$env:ADMIN_PASS="tu-clave-segura"
$env:SESSION_SECRET="un-secreto-largo"
npm start
```

## Datos

- Los datos se guardan en `data/db.json` (se crea automáticamente al iniciar).
- Productos de ejemplo incluidos para que puedas editar desde el panel.

## Estructura

- `server.js` - servidor y API
- `db.js` - persistencia en JSON
- `public/index.html` - tienda
- `public/admin.html` - panel admin
- `public/styles.css` / `public/app.js` - frontend tienda
- `public/admin.css` / `public/admin.js` - frontend admin

## Personalización rápida

- Nombre/marca: editar textos en `public/index.html` y `public/admin.html`.
- Colores: variables CSS en `public/styles.css` y `public/admin.css`.
- Productos: se gestionan desde el panel admin.
- Instagram: enlace en la sección de contacto y en la pantalla de pedido confirmado.
