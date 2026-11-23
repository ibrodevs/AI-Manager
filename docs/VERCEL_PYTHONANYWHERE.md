# Frontend на Vercel, backend на PythonAnywhere

Проект Vercel: `ibroits-projects/all-manager`, адрес `https://all-manager.vercel.app`.
Backend: `https://aimanagerbackend.pythonanywhere.com`.

Root Directory проекта Vercel: `apps/web`, с доступом к workspace-файлам за его
пределами. Install/Build команды находятся в `apps/web/vercel.json`.

Переменные Production и Preview — из [образца](../apps/web/.env.vercel.example):

```dotenv
DATA_SOURCE=django
DJANGO_API_URL=https://aimanagerbackend.pythonanywhere.com/api/v1
APP_URL=https://all-manager.vercel.app
DEMO_ENVIRONMENT=0
ALLOW_MOCK_AUTH=0
```

`DJANGO_API_URL` доступен только серверу. Браузер пользуется httpOnly cookie
Next.js; секреты БД и `DJANGO_SECRET_KEY` на Vercel не нужны.

Backend использует бесплатный PythonAnywhere: SQLite, без Redis и постоянных фоновых задач.

Сначала разверните backend по `AI-Manager-backend/docs/PYTHONANYWHERE.md` и
проверьте `/health/` (200) и `/api/v1/contacts/` без токена (401). После этого
выполните Redeploy Vercel: ранее созданные deployments не подхватывают новые env.
Проверьте вход с TOTP, создание заявки и сохранение после перезагрузки страницы.

Для прямых сторонних клиентов Django разрешает CORS для любого origin на `/api/`,
включая заголовки `Authorization` и `X-Company-ID`. Доступ к данным требует
действующего токена и членства в компании. Admin остаётся защищён CSRF и MFA.

Эта конфигурация размещает существующее приложение. Она не подключает телефонию,
Telegram или голосовые AI-провайдеры автоматически.
