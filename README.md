# Device Claims sample app

A learning project with a modular Flask REST API, React + TypeScript frontend, PostgreSQL inventory, JWT authentication, an admin area, and interactive OpenAPI docs.

## Run locally with Docker

1. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell) and change the database password and JWT secret.
2. Start the application:

   ```sh
   docker compose up --build -d
   ```

3. Open the frontend at [http://localhost:5173](http://localhost:5173). API documentation is at [http://localhost:5000/api/docs](http://localhost:5000/api/docs), and the OpenAPI JSON is at [http://localhost:5000/api/openapi.json](http://localhost:5000/api/openapi.json).
4. Sign in with the admin account already provisioned in the current development database. The admin creates employee accounts and device entries from the Admin page; employees cannot self-register.

Database tables are initialized when the backend starts. The current development database retains its admin, employee, and device data. A fresh empty database needs its first admin provisioned out of band; account and inventory management after that is available in the admin UI and REST API. This is a sample project; use HTTPS, managed secrets, migrations, and a production server before deploying it beyond local learning.

## Features

- Admin-created employee accounts, login, logout, and profile editing.
- One shared login for admins and employees; role-based permissions control admin access.
- JWT access tokens in HttpOnly cookies with CSRF protection and server-side revocation on logout.
- Device inventory with total, claimed, and available counts.
- Multi-device claim confirmation with device names and quantities shown before submission.
- Atomic inventory checks and per-employee claim limits (`max_per_user = 1` means one item; `0` means no per-user cap).
- Admin-only employee and asset creation.
- OpenAPI 3 specification and Swagger UI.

## API outline

All routes use `/api`:

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/login` | Sign in with username and set JWT cookies |
| POST | `/auth/logout` | Revoke the current token and clear cookies |
| GET | `/auth/me` | Read the signed-in profile |
| PATCH | `/profile/me` | Update profile fields (no password field) |
| GET | `/devices` | List inventory and availability |
| POST | `/claims` | Claim one or more device types |
| GET | `/claims/me` | List the current employee's claims |
| GET/POST | `/admin/users` | List or create employees (admin only) |
| POST | `/admin/devices` | Create an inventory item (admin only) |

Swagger UI includes request schemas and endpoint descriptions. Authenticated browser requests use the JWT cookie; state-changing requests also send the CSRF header.

## Project layout

```text
backend/
  app/             Flask app factory, models, schemas, and route blueprints
frontend/
  src/             React pages, API client, and styling
compose.yaml       Local PostgreSQL + API + frontend
```
