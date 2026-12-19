# Google Calendar Clock — `parm.clock`

Виджет часов для панели [Omarchy](https://omarchy.org/) с отображением **событий Google Календаря и задач Google Tasks** (включая поддержку нескольких аккаунтов Google): точки на сетке месяца, список дел на день, счётчик задач на панели и создание/редактирование/удаление событий и задач прямо из всплывающего окна.

Основан на встроенном плагине `omarchy.clock` (сохранены формат времени, переключатель начала недели и шкалы прогресса года/жизни). Это русифицированный и доработанный форк [iamparmjeet/omarchy-google-calendar-clock](https://github.com/iamparmjeet/omarchy-google-calendar-clock).

> **Репозиторий форка:** https://github.com/4upaCabra/omarchy-google-calendar-clock  
> **Оригинал (upstream):** https://github.com/iamparmjeet/omarchy-google-calendar-clock  
> **Plugin ID:** `parm.clock` · **Категория:** Time · **Тип:** `bar-widget`

---

## Что изменено в этом форке

### Добавлено
- **Полная русификация интерфейса**: переведены все заголовки, вкладки, формы, настройки, статусы синхронизации и форматирование дат/времени на русском языке (`Model.formatRu`).
- **Редактирование задач**: добавлена команда `task-update` в `sync/mutate.py` (включая очистку срока через `--due ""`) и кнопка редактирования (`󰏫`) в строках задач и в карточке дня.
- **Сортировка и подсветка просроченных задач**: во вкладке `ЗАДАЧИ` добавлен переключатель сортировки (`Дата ↑`, `Дата ↓`, `А–Я`, сохраняется в `taskSort` в `shell.json`), просроченные сроки подсвечиваются цветом `Commons.Color.urgent`.
- **Управление видимостью списков задач**: в настройках (`⚙`) добавлен блок `СПИСКИ ЗАДАЧ` (`hiddenTasklists` в `shell.json`); скрытые списки исключаются из вкладки задач, счётчика на баре, точек месяца и карточки дня.
- **Мультивыбор списков во вкладке `ЗАДАЧИ`**: можно одновременно включать несколько списков (`selectedTasklists` в `shell.json`); при показе больше одного списка в строках отображается тег списка, а при создании задачи можно выбрать целевой список (по умолчанию подставляется первый из выбранных).
- **Выбор срока календарём в задаче**: в `ClockTaskForm.qml` ручной ввод `YYYY-MM-DD` заменён на `ClockDateField` с кнопкой очистки срока.
- **Очередь мутаций и индикация статуса**: последовательные клики по задачам и формам ставятся в `mutateQueue` вместо блокировки; в футере отображается `Сохранение…` / `Синхронизация…`.
- **Подтверждение удаления события в 2 клика** (`ClockEventDetail.qml`) и горячая клавиша `k` для быстрого перехода во вкладку `ЗАДАЧИ`.
- **Поддержка нескольких аккаунтов Google**: профили `profiles` в `~/.config/parm.clock/config.json`, скрипт `scripts/add-account.sh` (изолированные каталоги `~/.config/gws/profiles/<id>` с файловым keyring), префиксная маршрутизация `p:<id>:` в `sync.py` и `mutate.py`, суффикс `(<label>)` к названиям календарей и списков.

### Изменено
- **Единый `ClockStateFile`**: файл состояния `state.json` читается и отслеживается одним экземпляром в `BarWidget.qml` и передаётся в `Panel.qml` через `sharedStateFile` (вместо двойного чтения).
- **Интерактивные задачи в карточке дня** (`ClockEventsCard.qml`): вместо статичной галки отображается кликабельный пустой кружок (`󰄰`) для отметки выполнения и кнопка редактирования (`󰏫`).
- **Ручная синхронизация**: переведена на отдельный `Process` (`/usr/bin/python3`) с блокировкой повторных нажатий и без сброса выбранного месяца/дня (`refresh()` обновляет текущую дату без `goToToday()`).
- **Ссылки в событиях**: `openUrlSafely` допускает любые валидные `https://` ссылки (например, сторонние видеоконференции), а не только `*.google.com`.
- **Адаптивная вёрстка строк**: `ClockTaskRow.qml`, `ClockEventRow.qml` и строки событий в `ClockWeekView.qml` переведены на `RowLayout`.

### Исправлено
- **Совместимость с API `omarchy-shell`**: добавлен `import qs.Commons as Commons` и квалификация `Commons.Color.*` во всех QML-файлах (устранены ошибки `Unable to assign [undefined] to QColor`).
- **Ошибки в формах**: формы событий и задач больше не закрываются до завершения `mutate.py`, блокируются на время сохранения и отображают текст ошибки внутри формы; добавлена проверка пустого названия.
- **Обрезание даты и кнопки удаления** в строках задач (`ClockTaskRow.qml`).
- **Статус синхронизации**: `syncLabel` и `syncStale` привязаны к реактивному `clock.date`, порог протухания вычисляется как `Math.max(30, syncIntervalMin * 2)` вместо захардкоженных 30 минут.
- **Горячие клавиши**: перехват клавиш панели (`keyCatcher`) блокируется при открытых формах создания/редактирования.
- **Предупреждения Qt 6**: устранены deprecated-обработчики с неявными параметрами сигналов во всех QML-компонентах.
- **Синхронизация задач без срока и выполненных задач**: убран `dueMax` из запроса `tasks.list` (иначе Google Tasks API отбрасывает задачи без даты) и добавлен `showHidden=true`, чтобы отображались закрытые задачи с флагом `hidden: true` за последние 30 дней.

### Убрано
- Дублирующая нижняя карточка задач при открытой вкладке `ЗАДАЧИ`.
- Дублирующие текстовые маркеры `[ ]` / `[x]` в строках задач, заголовке вкладки, подсказках и настройках.
- Нерабочий переключатель `MEET` из формы создания события.
- Неиспользуемый код (`newEventQuick()` в `Panel.qml` и мёртвые функции в `Model.js`).

---

## Превью

| Месяц — точки на днях с событиями и задачами | Неделя — 7-дневный список | Предстоящие — следующие 14 дней |
|---|---|---|
| ![Месяц](docs/screenshots/01-month.png) | ![Неделя](docs/screenshots/02-week.png) | ![Предстоящие](docs/screenshots/03-upcoming.png) |

| Задачи — фильтры и сортировка | Новое событие | Новая задача | Настройки — календари, списки и счётчик |
|---|---|---|---|
| ![Задачи](docs/screenshots/04-tasks.png) | ![Новое событие](docs/screenshots/05-new-event.png) | ![Новая задача](docs/screenshots/06-new-task.png) | ![Настройки](docs/screenshots/07-settings.png) |

**Основные возможности:**

- **Месяц** (`МЕСЯЦ`): сетка из 6 недель с номерами недель ISO (`W`), переключением начала недели, перелистыванием месяцев (`‹ ›`) и цветными точками (до 4 точек событий по цвету календаря + акцентная точка при наличии задач). Нижняя карточка показывает события и задачи выбранного дня (с возможностью сразу отметить задачу выполненной или отредактировать).
- **Неделя** (`НЕДЕЛЯ`): заголовок `W##` с диапазоном дат и переключением недель; для каждого дня отображается до 3 карточек событий.
- **Предстоящие** (`ПРЕДСТОЯЩИЕ`): сгруппированные по дням события на ближайшие 14 дней + краткая сводка внизу.
- **Задачи** (`ЗАДАЧИ`): мультивыбор видимых списков, сортировка (`Дата ↑`, `Дата ↓`, `А–Я`), переключатель `закрытые`, отметка выполнения/возврата, редактирование и удаление в 2 клика.
- **Новое событие** (`+`): название, выбор дат/времени (`Весь день` или слоты по 30 мин), место.
- **Новая задача** (`✓`): название, выбор списка (если видимых списков > 1) и выбор срока через календарь.
- **Настройки** (`⚙`): счётчик задач на панели, режим подсчёта (`На сегодня` / `Просроченные + сегодня` / `Все невыполненные`), интервал синхронизации, показ закрытых задач, видимость отдельных календарей и списков задач.

---

## Как это работает

Без `khal`, `vdirsyncer` и CalDAV. Для работы с Google API используется [`gws`](https://github.com/StreakingJellyfish/gws) (Google Workspace CLI), который хранит OAuth-токены и предоставляет JSON API для Calendar и Tasks.

```
Google (Calendar + Tasks)  ← OAuth (токены хранит gws)
        │
        ▼
     gws CLI
        │ JSON
        ▼
  sync/sync.py  (нормализация / часовые пояса / повторения / атомарная запись)
        │
        ▼
  ~/.local/state/parm.clock/state.json   ← единый источник данных
        │                                   (каталог 0700, файл 0600;
        ▼                                    config.json аналогично)
  Model.js + BarWidget.qml + Panel.qml + Clock*.qml  (QML читает только state.json)
```

QML-слой не обращается к Google напрямую: он читает локальный `state.json`, а все изменения отправляются через `sync/mutate.py` → `gws` с последующей пересинхронизацией. Пользовательский таймер `systemd` запускает синхронизацию каждые 15 минут (настраивается), поэтому виджет работает и офлайн по кэшу.

---

## Требования

- Omarchy 4 (Quickshell)
- `gcloud` (Google Cloud SDK) и `gws` в `PATH` *(скрипт установки ставит их на Omarchy/Arch при отсутствии: `google-cloud-cli` через `yay` AUR и `gws` через `npm` `@googleworkspace/cli@0.22.5`)*
- `python3` с `zoneinfo`/`tzdata` (Python 3.9+) — предустановлен в Omarchy
- Проект в GCP для OAuth-клиента (`setup.sh` создаёт/настраивает его автоматически)

---

## Установка

### Вариант A — Через `omarchy plugin` (рекомендуется)

```bash
# 1. Добавить и включить плагин (заменит встроенные часы omarchy.clock)
omarchy plugin add https://github.com/4upaCabra/omarchy-google-calendar-clock.git --enable

# Если на панели всё ещё стандартные часы, поместите виджет в центр:
omarchy plugin enable parm.clock center

# 2. Первичная настройка Google (потребуется подтвердить доступ в браузере)
~/.config/omarchy/plugins/parm.clock/scripts/setup.sh

# Дополнительно — свой GCP-проект или часовой пояс:
# ~/.config/omarchy/plugins/parm.clock/scripts/setup.sh --project my-gcp-project --timezone Europe/Moscow
# ~/.config/omarchy/plugins/parm.clock/scripts/setup.sh --dry-run    # предпросмотр без изменений
# ~/.config/omarchy/plugins/parm.clock/scripts/setup.sh --allow-aur  # разрешить автосборку из AUR
```

Что делает `setup.sh`:

1. Проверяет наличие `gcloud` и `gws` (автосборка из AUR отключена по умолчанию без `--allow-aur`; npm-установка проверяет SHA-512 тарбола `@googleworkspace/cli@0.22.5`).
2. Запускает `gws auth setup --project omarchy-clock` (включает Calendar и Tasks API и создаёт OAuth-клиент).
3. Запускает `gws auth login --services calendar,tasks` — откроет браузер для авторизации.
4. Проверяет авторизацию (`gws auth status`).
5. Записывает `~/.config/parm.clock/config.json` (часовой пояс определяется автоматически из `/etc/timezone` / `/etc/localtime`, путь и SHA-256 бинарника `gws`).
6. Выполняет первую синхронизацию (`sync/sync.py`).
7. Устанавливает и включает пользовательский таймер `parm.clock-sync.timer`.

> **Примечание для OAuth в режиме Testing:** если OAuth-клиент в GCP находится в статусе *Testing*, добавьте свой аккаунт в *Test users* (GCP → APIs & Services → OAuth consent screen → Test users), иначе авторизация будет отклонена.
>
> **Примечание при первом входе:** поскольку `setup.sh` создаёт проект в *вашем* аккаунте Google Cloud, Google покажет экран «непроверенное приложение» — нажмите **Дополнительно → Перейти на страницу omarchy-clock (небезопасно) → Продолжить**. Токены хранятся локально в системном keyring.

### Вариант B — Вручную через `git clone`

```bash
git clone https://github.com/4upaCabra/omarchy-google-calendar-clock.git ~/.config/omarchy/plugins/parm.clock
omarchy plugin enable parm.clock center
~/.config/omarchy/plugins/parm.clock/scripts/setup.sh

# Проверка:
omarchy plugin validate ~/.config/omarchy/plugins/parm.clock
systemctl --user status parm.clock-sync.timer
```

Обновление форка через `omarchy`:

```bash
omarchy plugin update parm.clock
```

---

## Несколько аккаунтов Google

Плагин поддерживает одновременную синхронизацию основного и дополнительных аккаунтов Google (как событий, так и задач). Скрипт `scripts/add-account.sh` переиспользует `client_secret.json` вашего основного GCP-проекта, создаёт изолированный каталог `~/.config/gws/profiles/<id>` с файловым keyring (`GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file`) и запрашивает явные OAuth-скоупы без лишнего `cloud-platform`. Каталог `~/.config/gws/profiles/*` уже покрыт `ReadWritePaths` в systemd-юните `parm.clock-sync.service`.

```bash
# Подключить задачи и события со второго аккаунта:
~/.config/omarchy/plugins/parm.clock/scripts/add-account.sh work --label "Работа"

# Только задачи (если календарь уже расшарен в основной аккаунт):
~/.config/omarchy/plugins/parm.clock/scripts/add-account.sh work --label "Работа" --tasks-only

# Только события:
~/.config/omarchy/plugins/parm.clock/scripts/add-account.sh work --label "Работа" --events-only

# Посмотреть подключённые профили / отключить профиль:
~/.config/omarchy/plugins/parm.clock/scripts/add-account.sh --list
~/.config/omarchy/plugins/parm.clock/scripts/add-account.sh --remove work
```

Как это работает в виджете:

- К названиям календарей и списков задач дополнительного профиля добавляется суффикс `(<label>)`, а их ID получают префикс `p:<id>:` для изоляции.
- В настройках (`⚙`) каждый календарь и список дополнительного аккаунта управляется отдельным тумблером; при совпадении событий в нескольких аккаунтах приоритет остаётся за основным аккаунтом.
- Создавать, редактировать, отмечать и удалять задачи, а также редактировать/удалять события дополнительных профилей можно прямо из виджета — `sync/mutate.py` автоматически маршрутизирует запрос в нужный профиль. Кнопка `+` (новое событие) по-прежнему создаёт события в `primary`-календаре основного аккаунта.
- Для повторной авторизации профиля достаточно снова запустить `add-account.sh <id> ...` с теми же флагами.
- Если OAuth-приложение в GCP находится в режиме *Testing*, добавьте второй аккаунт в *Test users* (либо переведите приложение в *In production* — см. раздел «Устранение неполадок»).

---

## Часовые пояса

Плагин полностью учитывает локальный часовой пояс (без зашитых смещений):

- `scripts/setup.sh` и `sync/config.py` определяют системную IANA-зону (`/etc/timezone` или `/etc/localtime`).
- `sync/sync.py` и `sync/schema.py` строят окно синхронизации и преобразуют события в локальный `dateKey` (`YYYY-MM-DD`) через `zoneinfo`.
- При смене часового пояса перезапустите `scripts/setup.sh --timezone <IANA-зона>` или `scripts/setup.sh`.

---

## Настройки

Ключи UI (хранятся в секции `parm.clock` файла `~/.config/omarchy/shell.json`):

- `showTaskBadge` (bool, по умолчанию `true`) — показывать счётчик `󰄳 N` рядом с часами.
- `badgeCount` (`dueToday` | `overdue` | `all`, по умолчанию `dueToday`) — какие задачи считать в бейдже.
- `showCompletedTasks` (bool, по умолчанию `false`) — показывать выполненные задачи.
- `taskSort` (`dateAsc` | `dateDesc` | `title`, по умолчанию `dateAsc`) — порядок сортировки задач.
- `hiddenTasklists` (массив id списков задач) — скрыть выбранные списки задач везде (вкладка задач, бейдж, точки месяца, карточка дня).
- `selectedTasklists` (массив id видимых списков задач) — фильтр по одному или нескольким спискам во вкладке `ЗАДАЧИ` (пустой массив = `Все`).
- `hiddenCalendars` (массив id календарей) — скрыть выбранные календари.
- `panelView` (`month` | `week` | `upcoming` | `tasks`, по умолчанию `month`) — активная вкладка.
- `weekStartDay` (`monday` | `sunday`), `format` / `formatAlt`, `birthYear`, `lifeExpectancy` — стандартные настройки часов.

Ключи синхронизации (`~/.config/parm.clock/config.json`):

- `timezone` — IANA часовой пояс (например, `Europe/Moscow`).
- `pastDays` / `futureDays` — окно синхронизации в днях (по умолчанию `7` / `60`).
- `gwsPath` и `gwsSha256` — абсолютный путь и SHA-256 бинарника `gws`, проверяются перед каждым запуском.
- `syncIntervalMin` — интервал таймера в минутах (`5`, `15`, `30`, `60`, `120` или `240`).
- `tasklistIds` — опциональный фильтр списков на этапе синхронизации (пусто = все списки).
- `profiles` — дополнительные профили `gws` (массив объектов `{id, label, configDir, keyringBackend, syncEvents, syncTasks}`). ID календарей и списков задач таких профилей получают префикс `p:<id>:` для изоляции и маршрутизации мутаций, а к отображаемым именам добавляется суффикс `(<label>)`. Подробнее см. раздел [Несколько аккаунтов Google](#несколько-аккаунтов-google).

---

## Безопасность и надёжность

- Неудавшаяся синхронизация сохраняет последний рабочий кэш и записывает статус ошибки в `syncStatus`, чтобы в футере отображалась причина сбоя.
- Запись `config.json`, `state.json` и unit-файлов выполняется атомарно с правами `0700`/`0600`.
- Строки из Google отображаются как `Text.PlainText` (без интерпретации HTML/rich-text), расширение многодневных событий ограничено 90 днями, размер `state.json` ограничен 4 МиБ.

---

## Удаление и полный сброс

Удалить systemd-юниты, конфиг и кэш (данные на сервере Google не затрагиваются):

```bash
~/.config/omarchy/plugins/parm.clock/scripts/uninstall.sh
```

Доступные флаги:

```bash
uninstall.sh --purge-data         # также удалить ~/.local/state/parm.clock (state.json)
uninstall.sh --purge-plugin       # также выполнить omarchy plugin remove parm.clock
uninstall.sh --purge-config       # также удалить запись parm.clock из shell.json
uninstall.sh --purge-credentials  # также удалить локальный OAuth (~/.config/gws + logout)
uninstall.sh --purge-packages     # также удалить пакеты (google-cloud-cli, gws)
uninstall.sh --purge-all          # полный сброс (все флаги --purge-*)
uninstall.sh --dry-run            # предпросмотр без удаления
uninstall.sh --yes                # без подтверждений [Y/n]
```

Полная переустановка с нуля:

```bash
~/.config/omarchy/plugins/parm.clock/scripts/uninstall.sh --purge-all
# При необходимости отзовите доступ на https://myaccount.google.com/permissions
omarchy plugin add https://github.com/4upaCabra/omarchy-google-calendar-clock.git --enable
~/.config/omarchy/plugins/parm.clock/scripts/setup.sh
```

---

## Устранение неполадок

**Часы отображаются, но панель пустая / «Авторизация истекла».**

Запустите синхронизацию вручную и посмотрите вывод:

```bash
python3 ~/.config/omarchy/plugins/parm.clock/sync/sync.py
```

- `gws not installed` → установите `gws` и перезапустите `scripts/setup.sh`.
- `not authenticated` → выполните `gws auth login --services calendar,tasks`.
- `sync failed (error): …` → проверьте `gws auth status` и доступ в сеть.

**В футере предупреждение об истёкшей авторизации, но старые события видны.** Это штатное поведение: кэш сохраняется до следующей успешной синхронизации. Повторно авторизуйтесь и запустите сервис:

```bash
gws auth login --services calendar,tasks
systemctl --user start parm.clock-sync.service
```

Ошибка `invalid_grant: Token has been expired or revoked` означает, что токен отозван или истёк (в режиме OAuth *Testing* для `External`-приложений Google отзывает refresh-токены через 7 дней) — помогает повторный `gws auth login`. Чтобы убрать 7-дневное истечение, в Google Cloud Console заполните ссылки на странице **Google Auth Platform → Branding**, затем в **Audience** нажмите **Publish app → In production** (проходить App Verification для личного использования не нужно) и один раз заново авторизуйтесь. Если в сообщении об ошибке указан префикс `[<profile-id>]`, переавторизуйте соответствующий профиль повторным запуском `scripts/add-account.sh <profile-id> ...`.

**Новые события попадают не в тот календарь.** Панель создаёт события в календаре с флагом `primary`. Проверить можно командой `gws calendar calendarList list --params '{}'`.

**Счётчик или список задач устарели.** Таймер синхронизирует данные по расписанию; принудительный запуск — кнопка `↻` в панели или:

```bash
systemctl --user start parm.clock-sync.service
systemctl --user list-timers parm.clock-sync.timer
```

**Ручной запуск из терминала работает, а systemd-таймер падает.** Перезапустите `scripts/setup.sh` для обновления абсолютных путей и проверьте журнал:

```bash
systemctl --user status parm.clock-sync.service
journalctl --user -u parm.clock-sync.service -n 30
```

Если в журнале есть `mise ERROR Read-only file system`, значит unit был сгенерирован с shim-путём `mise` для `python3`/`node` — повторный запуск `scripts/setup.sh` выберет системный `/usr/bin/python3` и реальный `node`.

**Ошибка OAuth `401: invalid_client / The OAuth client was not found`.** Проверьте `~/.config/gws/client_secret.json` на лишние пробелы в `client_id`, `client_secret`, `project_id` и совпадение `project_id` с проектом, в котором создан OAuth-клиент (`gcloud projects describe <project-id> --format="json(projectId,projectNumber)"`), затем повторите `gws auth login --services calendar,tasks`.

**OAuth-вход отклонён.** Клиент GCP находится в режиме *Testing*, а ваш аккаунт не добавлен в *Test users* в настройках OAuth consent screen.

**Ошибка keyring/dbus при записи через `gws`.** Убедитесь, что в сессии запущен демон связки ключей (например, `gnome-keyring-daemon`).

**События отображаются не на том дне.** Проверьте `timezone` в `~/.config/parm.clock/config.json` и `~/.local/state/parm.clock/state.json` — она должна совпадать с `timedatectl show -p Timezone` / `readlink -f /etc/localtime`.

---

## Запуск тестов

```bash
python3 -m unittest discover -s tests   # движок синхронизации, схема, адаптер, mutate.py
node tests/test_model.js                # логика модели QML (Model.js)
```

---

## Лицензия

MIT — см. `LICENSE`. `BarWidget.qml`, `Panel.qml` и `Model.js` основаны на стандартном плагине `omarchy.clock` (Omarchy, MIT) и оригинальном проекте [iamparmjeet/omarchy-google-calendar-clock](https://github.com/iamparmjeet/omarchy-google-calendar-clock).
