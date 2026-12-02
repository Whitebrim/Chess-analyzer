# Chess Review / Анализатор шахматных партий

Локальный браузерный разбор шахматных партий на базе **Stockfish 19** (WASM) в стиле Chess.com Game Review: классификация ходов (`!!`, `!`, лучшие, неточности, ошибки, упущения, зевки), точность, примерный рейтинг игры, разбивка по фазам, пошаговый обзор ключевых моментов, визуальная анимация «Показать наказание» / «Показать идею», поддержка RU/EN с автовыбором и распознавание позиций со скриншота прямо в браузере.

## Стек

- **Vue 3** (`<script setup lang="ts">`) + **Pinia** + **Tailwind CSS v4** + **Vite** + **Vitest**
- **chess.js** + **Stockfish 19** (`public/engine/`, GPLv3)
- **CNN `pieces.bin`** (`public/data/pieces.bin`, 2 float16-модели `PCN1`)

## Локальная разработка

```bash
npm install
npm run dev       # запуск dev-сервера
npm test          # юнит-тесты (классификация, Brilliant, линейный PGN, точность)
npm run build     # проверка типов vue-tsc + сборка статики в dist/
```

## Публикация на S3 через GitHub Actions

Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) автоматически запускает `npm test`, собирает `dist/` и синхронизирует его в Garage S3 (`s3://brim-website/chess/`) с помощью `python tools/s3.py deploy --dir dist --delete`.

- Неизменённые файлы (в том числе 104 МБ `.wasm` Stockfish 19) пропускаются по совпадению MD5/ETag.
- Устаревшие JS/CSS-чанки автоматически удаляются после загрузки новых (`index.html` заливается последним).
- Выставляются корректные `Content-Type` (`application/wasm` и др.) и `Cache-Control` (`immutable` для `engine/*` и `assets/*`, `no-cache` для `index.html`).

### Необходимые Secrets в настройках GitHub-репозитория

В **Settings → Secrets and variables → Actions → Secrets** добавьте:
- `S3_ACCESS_KEY_ID` — ключ доступа Garage S3
- `S3_SECRET_ACCESS_KEY` — секретный ключ Garage S3

Опционально в **Variables** можно переопределить (по умолчанию уже заданы значения вашего бакета):
- `S3_ENDPOINT` (`https://s3.brim.su`)
- `S3_REGION` (`garage`)
- `S3_BUCKET` (`brim-website`)
- `S3_PREFIX` (`chess`)

### Локальная проверка S3-деплоя (dry-run)

```bash
python tools/s3.py deploy --dir dist --delete -n
```

## Дообучение нейросети распознавания фигур

Скрипт `tools/finetune_pieces.py` позволяет дообучить веса `public/data/pieces.bin` на новых наборах фигур (сохраняя компактный формат `PCN1` и точность на старых стилях).
