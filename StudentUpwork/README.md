# StudyWork (Go)

Лёгкий MVP платформы задач для студентов, портированная версия из статичного `studentUpwork.html`.

Запуск:

```powershell
cd D:\OwnProject\Go\StudentUpwork
go build ./...
.
.
# или
go run .
```

Сервер будет доступен на http://localhost:8080 .

Данные сохраняются в `data.json` рядом с исполняемым файлом.

API:
- GET `/api/state` — получить состояние (пользователь по cookie + задачи)
- POST `/api/login` — {name}
- POST `/api/logout`
- GET `/api/tasks`
- POST `/api/tasks` — создать задачу (требуется роль `customer`)
- POST `/api/tasks/{id}/bid` — отклик (роль `executor`)
- POST `/api/tasks/{id}/assign` — назначить отклик (автор задачи)
- POST `/api/tasks/{id}/complete` — отметить как выполненную (executor)
