# RF Reception Planner — Інструмент планування позицій прийому радіосигналу

## Огляд проекту

Веб-додаток для тактичного планування позицій радіоприйому. Користувач ставить на карті приймальну антену (логоперіодичну або іншу направлену), задає азимут і параметри — і бачить градієнтну карту покриття: звідки і з якою якістю буде прийнято сигнал з урахуванням реального рельєфу місцевості.

**Ключова відмінність від RF planning tools:** це інструмент прийому, не передачі. Центр — приймач. Візуалізація показує "що бачить антена", а не "куди дістає передавач".

---

## Технічний стек

### Backend
- **Python 3.11+, FastAPI** — основний сервер
- **SRTM / Copernicus DEM** — дані висот (GeoTIFF, 30м роздільна здатність)
- **rasterio** — читання GeoTIFF тайлів DEM
- **NumPy / SciPy** — розрахунки поширення, профілі висот, інтерполяція
- **PyJWT** — якщо потрібна авторизація (опціонально на першому етапі)
- **uvicorn** — ASGI сервер

### Frontend
- **React 18 + TypeScript**
- **Leaflet** або **MapLibre GL JS** — базова карта (OpenStreetMap тайли)
- **Canvas overlay** — рендеринг градієнтної карти покриття поверх карти
- **Tailwind CSS** — стилізація UI

### Структура проекту

```
rf-reception-planner/
├── backend/
│   ├── main.py                  # FastAPI app, CORS, роути
│   ├── api/
│   │   ├── coverage.py          # POST /api/coverage — розрахунок зони покриття
│   │   ├── point_detail.py      # POST /api/point-detail — деталі конкретної точки
│   │   └── elevation.py         # GET /api/elevation-profile — профіль висот між двома точками
│   ├── core/
│   │   ├── dem.py               # Менеджер DEM тайлів (завантаження, кешування, інтерполяція)
│   │   ├── propagation.py       # Моделі поширення (FSPL, Fresnel, дифракція)
│   │   ├── antenna.py           # Бібліотека діаграм спрямованості антен
│   │   ├── los.py               # Line-of-Sight аналіз по профілю висот
│   │   └── reception.py         # Головний engine: збирає все разом
│   ├── data/
│   │   └── srtm_cache/          # Кешовані SRTM тайли (gitignore)
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── Map.tsx                 # Leaflet/MapLibre карта
│   │   │   ├── AntennaMarker.tsx       # Маркер антени з азимутом
│   │   │   ├── CoverageOverlay.tsx     # Canvas overlay градієнтного покриття
│   │   │   ├── AntennaConfigPanel.tsx  # Popup з параметрами антени
│   │   │   ├── PointDetailPanel.tsx    # Панель деталей при кліку на точку
│   │   │   ├── AntennaList.tsx         # Список встановлених антен (sidebar)
│   │   │   └── ElevationProfile.tsx    # Міні-графік профілю висот
│   │   ├── hooks/
│   │   │   ├── useAntennaPlacement.ts  # Логіка click+drag для розміщення
│   │   │   ├── useCoverage.ts          # Запит і кешування coverage data
│   │   │   └── usePointDetail.ts       # Запит деталей точки
│   │   ├── types/
│   │   │   └── index.ts               # TypeScript типи
│   │   ├── utils/
│   │   │   ├── colors.ts              # Колірна шкала для градієнту
│   │   │   └── rf.ts                  # Клієнтські RF утиліти
│   │   └── api/
│   │       └── client.ts              # Axios/fetch обгортки для API
│   ├── package.json
│   └── vite.config.ts
├── docker-compose.yml
└── README.md
```

---

## Дані висот (DEM)

### Джерело: SRTM 30m (NASA/USGS)

- Формат: GeoTIFF, 1°×1° тайли
- Роздільна здатність: ~30м (1 arc-second)
- Назва файлів: `N48E036.hgt` або `N48E036.tif` (широта/довгота лівого нижнього кута)
- Завантаження: https://e4ftl01.cr.usgs.gov/MEASURES/SRTMGL1.003/2000.02.11/ (потребує NASA Earthdata акаунт) або OpenTopography API

### Менеджер DEM (`backend/core/dem.py`)

```python
class DEMManager:
    """
    Відповідає за:
    1. Завантаження SRTM тайлів по запиту (lazy loading)
    2. Кешування в пам'яті та на диску (data/srtm_cache/)
    3. Отримання висоти для довільної точки (біленійна інтерполяція)
    4. Побудова профілю висот між двома точками
    """
    
    def get_elevation(self, lat: float, lon: float) -> float:
        """Повертає висоту в метрах для точки"""
        
    def get_elevation_profile(
        self, 
        lat1: float, lon1: float, 
        lat2: float, lon2: float, 
        num_points: int = 200
    ) -> list[tuple[float, float]]:
        """
        Повертає профіль висот [(distance_m, elevation_m), ...]
        між двома точками. num_points — кількість семплів.
        """
    
    def get_elevations_batch(
        self, 
        points: list[tuple[float, float]]
    ) -> np.ndarray:
        """Батчеве отримання висот для масиву точок"""
```

### Стратегія для масштабування

- Початково: Східна Україна (~15 тайлів: N47-N51, E033-E040)
- Легке розширення: DEMManager автоматично завантажує потрібний тайл при першому запиті до нового регіону
- Глобально: та сама логіка, SRTM покриває весь світ від 60°S до 60°N

### Альтернативне джерело (без реєстрації NASA)

Використати **Open-Elevation API** як fallback:
```
GET https://api.open-elevation.com/api/v1/lookup?locations=48.7234,36.1456
```
Повільний для масових запитів, але працює без ключа. Для MVP можна почати з нього, а потім перейти на локальні тайли.

**Рекомендація:** Почати з OpenTopography API (SRTM, без реєстрації для малих запитів), потім перейти на локальний кеш GeoTIFF.

---

## Моделі поширення радіосигналу

### Файл: `backend/core/propagation.py`

#### 1. Free-Space Path Loss (FSPL)

Базове затухання у вільному просторі:

```
FSPL(dB) = 20·log10(d) + 20·log10(f) + 32.45
```
де `d` — відстань у км, `f` — частота у МГц.

Для діапазону 100-500 МГц на дистанції 10 км:
- 100 МГц: 92.4 дБ
- 300 МГц: 102.0 дБ
- 500 МГц: 106.4 дБ

#### 2. Line-of-Sight (LoS) аналіз

```python
def check_los(
    profile: list[tuple[float, float]],  # [(dist_m, elev_m), ...]
    tx_height: float,  # висота передавача над землею (м)
    rx_height: float,  # висота приймальної антени (м)
    frequency_mhz: float,
    earth_radius_factor: float = 1.333  # 4/3 Earth для рефракції
) -> LOSResult:
    """
    Перевіряє видимість з урахуванням:
    - Кривизни Землі (effective Earth radius = k × R, k=4/3)
    - Зони Френеля (60% clearance = мінімум для робочого лінку)
    - Повертає: is_clear, worst_clearance_ratio, obstruction_loss_dB
    """
```

#### 3. Зона Френеля

Радіус першої зони Френеля:

```
F1(m) = 17.32 × sqrt(d1 × d2 / (f × d))
```
де `d1`, `d2` — відстані від перешкоди до кінців лінку (км), `f` — частота (ГГц), `d` — загальна відстань (км).

Для 300 МГц на 10 км, перешкода посередині: F1 ≈ 50 м.
Це великий радіус — VHF/UHF дуже чутливий до рельєфу.

#### 4. Дифракційні втрати (Knife-edge diffraction)

Коли LoS заблокований, сигнал частково огинає перешкоду. Модель ITU-R P.526:

```python
def knife_edge_loss(v: float) -> float:
    """
    Параметр дифракції v = h × sqrt(2/(λ × d1 × d2 / d))
    де h — висота перешкоди над лінією LoS
    
    Втрати:
    v < -0.7: 0 дБ (вільний простір)
    v = 0:    6 дБ
    v = 1:    12 дБ  
    v = 2:    17 дБ
    v > 2.4:  J(v) = 6.9 + 20·log10(sqrt((v-0.1)² + 1) + v - 0.1)
    """
```

Для множинних перешкод — метод Deygout або Epstein-Peterson (послідовне застосування knife-edge для кожного гребеня).

#### 5. Комбінована модель прийому

```python
def calculate_received_power(
    source_power_dbm: float,       # потужність джерела (типово 37 дБм = 5 Вт)
    distance_km: float,
    frequency_mhz: float,
    elevation_profile: list,        # профіль висот
    rx_antenna_gain_dbi: float,     # підсилення приймальної антени
    rx_antenna_angle_deg: float,    # кут від осі антени (для діаграми спрямованості)
    rx_height_m: float,             # висота антени приймача
    tx_height_m: float = 1.5,      # висота джерела (людина з рацією)
) -> ReceptionResult:
    """
    received_power = source_power 
                     - FSPL(distance, frequency)
                     - terrain_loss(profile, frequency)  
                     + antenna_gain(angle)
    
    Повертає:
    - received_power_dbm: рівень сигналу на вході приймача
    - fspl_db: втрати вільного простору
    - terrain_loss_db: додаткові втрати від рельєфу
    - antenna_gain_db: підсилення антени в цьому напрямку
    - fresnel_clearance: відсоток вільної зони Френеля
    - los_status: "clear" | "partial" | "blocked"
    - signal_quality: "strong" | "usable" | "marginal" | "none"
    """
```

---

## Антенні моделі

### Файл: `backend/core/antenna.py`

#### Типи антен (початкова бібліотека)

```python
class AntennaType(Enum):
    LOG_PERIODIC_100_500 = "log_periodic_100_500"   # Логоперіод 100-500 МГц (default)
    LOG_PERIODIC_100_200 = "log_periodic_100_200"   # Логоперіод 100-200 МГц
    LOG_PERIODIC_200_500 = "log_periodic_200_500"   # Логоперіод 200-500 МГц
    YAGI_VHF = "yagi_vhf"                           # Yagi VHF
    DIPOLE_OMNI = "dipole_omni"                     # Диполь (omni, для порівняння)

class AntennaModel:
    """
    Характеристики антени:
    - gain_dbi: максимальне підсилення (дБі)
    - beamwidth_h: ширина діаграми по горизонталі (градуси, -3дБ)
    - beamwidth_v: ширина діаграми по вертикалі (градуси, -3дБ)  
    - front_to_back: відношення вперед/назад (дБ)
    - pattern: функція gain(azimuth_deg, elevation_deg) -> dBi
    """

# Логоперіодична антена 100-500 МГц (типові параметри)
LOG_PERIODIC_100_500 = AntennaModel(
    gain_dbi=7.0,
    beamwidth_h=65,      # ±32.5° від осі
    beamwidth_v=50,
    front_to_back=15,    # 15 дБ придушення ззаду
    # Спрощена модель діаграми (аналітична апроксимація):
    # Основна пелюстка: cos^n pattern
    # Бічні пелюстки: -15...-20 дБ
    # Задня пелюстка: -front_to_back дБ
)
```

#### Функція діаграми спрямованості

```python
def get_antenna_gain(
    antenna: AntennaModel,
    angle_from_boresight: float,  # кут від осі антени (градуси, 0-360)
    frequency_mhz: float          # частота (впливає на ширину пелюстки)
) -> float:
    """
    Повертає підсилення антени (дБі) для заданого кута.
    
    Апроксимація діаграми для логоперіода:
    - |angle| < beamwidth/2: основна пелюстка, cos^n зменшення
    - beamwidth/2 < |angle| < 90°: бічні пелюстки, ~-15 дБі
    - 90° < |angle| < 270°: задня півсфера, ~-8 дБі (gain - front_to_back)
    - |angle| > 270°: знову бічні, симетрично
    
    Частота впливає: на нижніх частотах пелюстка ширша,
    на верхніх — вужча (природна властивість логоперіода).
    """
```

---

## API Endpoints

### 1. POST `/api/coverage` — Розрахунок зони покриття

**Request:**
```json
{
    "antenna": {
        "lat": 48.7234,
        "lon": 36.1456,
        "azimuth_deg": 45,
        "height_m": 3.0,
        "type": "log_periodic_100_500",
        "frequency_mhz": 300
    },
    "calculation": {
        "radius_km": 20,
        "resolution_deg": 1,
        "radial_step_m": 100,
        "source_power_w": 5,
        "source_height_m": 1.5
    }
}
```

**Алгоритм:**
1. Від позиції антени — промені в 360 напрямках (або з кроком `resolution_deg`)
2. По кожному променю — точки з кроком `radial_step_m` до `radius_km`
3. Для кожної точки:
   - Отримати профіль висот (DEMManager)
   - Розрахувати received_power (propagation engine)
   - Врахувати діаграму спрямованості (кут від азимуту антени)
4. Зібрати результат як полярну сітку

**Response:**
```json
{
    "center": {"lat": 48.7234, "lon": 36.1456},
    "azimuth_deg": 45,
    "coverage": [
        {
            "bearing_deg": 0,
            "points": [
                {
                    "distance_m": 100,
                    "lat": 48.7243,
                    "lon": 36.1456,
                    "received_power_dbm": -62.3,
                    "signal_quality": "strong",
                    "los_status": "clear"
                },
                {
                    "distance_m": 200,
                    "lat": 48.7252,
                    "lon": 36.1456,
                    "received_power_dbm": -68.1,
                    "signal_quality": "strong",
                    "los_status": "clear"
                }
            ]
        }
    ],
    "calculation_time_ms": 1234,
    "dem_tiles_used": ["N48E036"]
}
```

### 2. POST `/api/point-detail` — Деталі прийому в конкретній точці

**Request:**
```json
{
    "antenna": {
        "lat": 48.7234,
        "lon": 36.1456,
        "azimuth_deg": 45,
        "height_m": 3.0,
        "type": "log_periodic_100_500"
    },
    "target": {
        "lat": 48.7890,
        "lon": 36.2100
    },
    "frequencies_mhz": [150, 300, 450]
}
```

**Response:**
```json
{
    "target": {"lat": 48.7890, "lon": 36.2100},
    "distance_km": 8.34,
    "bearing_deg": 47.2,
    "angle_from_boresight_deg": 2.2,
    "target_elevation_m": 187,
    "antenna_elevation_m": 203,
    "elevation_profile": [
        {"distance_m": 0, "elevation_m": 203},
        {"distance_m": 100, "elevation_m": 205},
        {"distance_m": 200, "elevation_m": 201}
    ],
    "los_analysis": {
        "status": "partial",
        "worst_clearance_m": -4.2,
        "obstruction_distance_km": 3.7,
        "obstruction_elevation_m": 221,
        "fresnel_zone_radius_m": 42.3,
        "fresnel_clearance_pct": 38
    },
    "reception_by_frequency": [
        {
            "frequency_mhz": 150,
            "fspl_db": 89.9,
            "terrain_loss_db": 8.2,
            "antenna_gain_dbi": 6.8,
            "fresnel_radius_m": 54.8,
            "reception_table": [
                {"source_power_w": 1, "source_power_dbm": 30, "received_dbm": -101.3, "quality": "none"},
                {"source_power_w": 5, "source_power_dbm": 37, "received_dbm": -94.3, "quality": "marginal"},
                {"source_power_w": 10, "source_power_dbm": 40, "received_dbm": -91.3, "quality": "usable"},
                {"source_power_w": 25, "source_power_dbm": 44, "received_dbm": -87.3, "quality": "usable"},
                {"source_power_w": 50, "source_power_dbm": 47, "received_dbm": -84.3, "quality": "strong"}
            ]
        },
        {
            "frequency_mhz": 300,
            "fspl_db": 95.9,
            "terrain_loss_db": 12.1,
            "antenna_gain_dbi": 7.0,
            "fresnel_radius_m": 38.7,
            "reception_table": [
                {"source_power_w": 1, "source_power_dbm": 30, "received_dbm": -108.0, "quality": "none"},
                {"source_power_w": 5, "source_power_dbm": 37, "received_dbm": -101.0, "quality": "none"},
                {"source_power_w": 10, "source_power_dbm": 40, "received_dbm": -98.0, "quality": "marginal"},
                {"source_power_w": 25, "source_power_dbm": 44, "received_dbm": -94.0, "quality": "marginal"},
                {"source_power_w": 50, "source_power_dbm": 47, "received_dbm": -91.0, "quality": "usable"}
            ]
        }
    ]
}
```

### 3. GET `/api/elevation-profile` — Профіль висот

```
GET /api/elevation-profile?lat1=48.7234&lon1=36.1456&lat2=48.7890&lon2=36.2100&points=200
```

Повертає масив `[{distance_m, elevation_m, lat, lon}, ...]` для побудови графіка.

---

## Frontend: User Interaction Flow

### Крок 1: Розміщення антени (click + drag)

```
Hook: useAntennaPlacement.ts

1. Користувач НАТИСКАЄ ліву кнопку миші на карті → фіксується позиція антени
2. ТРИМАЮЧИ кнопку, рухає мишу → лінія від точки до курсора показує азимут
   - Кут рахується: atan2(dx, dy) → bearing в градусах від Півночі
   - Промінь малюється в реальному часі (SVG line overlay)
   - Поруч з курсором показується поточний азимут: "Az: 47°"
3. ВІДПУСКАЄ кнопку → азимут зафіксовано → відкривається AntennaConfigPanel
```

### Крок 2: Налаштування параметрів (AntennaConfigPanel)

```
Popup панель з полями:

┌─────────────────────────────────────┐
│  📡 Нова антена                     │
│                                     │
│  Позиція: 48.7234°N, 36.1456°E     │
│  Висота: 203 м (SRTM)              │
│  Азимут: 47°  [повзунок 0-360]     │
│                                     │
│  Тип антени: [▾ Логоперіод 100-500] │
│    ○ Логоперіод 100-500 МГц         │
│    ○ Логоперіод 100-200 МГц         │
│    ○ Логоперіод 200-500 МГц         │
│    ○ Yagi VHF                       │
│    ○ Диполь (omni)                  │
│                                     │
│  Частота розрахунку: [300] МГц      │
│  Висота щогли: [3.0] м             │
│  Радіус аналізу: [20] км           │
│                                     │
│  Потужність джерела: [5] Вт         │
│  (еквівалент для візуалізації)      │
│                                     │
│  [Скасувати]  [✓ Розрахувати]       │
└─────────────────────────────────────┘
```

### Крок 3: Візуалізація покриття (CoverageOverlay)

Після натискання "Розрахувати":
1. Запит на `POST /api/coverage`
2. Під час розрахунку — спінер / прогрес-бар ("Аналіз рельєфу... Розрахунок покриття...")
3. Результат рендериться як **canvas overlay** поверх карти:

```
Градієнтна шкала (легенда):

  ■ Зелений:  > -80 дБм  — впевнений прийом (5 Вт джерело)
  ■ Жовтий:   -80...-95 дБм — робочий прийом
  ■ Оранжевий: -95...-105 дБм — на межі (тільки сильні джерела)
  ■ Червоний:  -105...-115 дБм — практично глухо
  ■ Прозорий:  < -115 дБм — сліпа зона (рельєф блокує)
```

**Форма покриття:** НЕ коло. Має характерну пелюсткову форму:
- Максимальне покриття по азимуту антени (основна пелюстка)
- Звуження по боках (діаграма спрямованості)
- Майже відсутнє покриття ззаду (front-to-back ratio)
- Нерівні краї обумовлені рельєфом — горби створюють "тіні"

**Canvas рендеринг:**
- Дані з API приходять як полярна сітка (bearing × distance)
- Frontend конвертує в pixel coordinates відносно карти
- Кожна комірка малюється як напівпрозорий полігон з кольором відповідно до шкали
- Alpha: 0.4-0.6 щоб базова карта залишалась видимою

### Крок 4: Деталі точки (PointDetailPanel)

При кліку на будь-яку точку в зоні покриття:

```
Запит: POST /api/point-detail

Відображення — бічна панель або popup:

┌─────────────────────────────────────────────────┐
│  📍 Деталі прийому                              │
│                                                 │
│  Координати: 48.7890°N, 36.2100°E               │
│  Дистанція: 8.34 км                             │
│  Напрямок: 47.2° (кут від осі антени: 2.2°)     │
│  Висота точки: 187 м | Висота антени: 206 м     │
│                                                 │
│  ─── Видимість ───                              │
│  Статус: ⚠️ Часткова (гребінь на 3.7 км)        │
│  Перешкода: +4.2 м над лінією LoS               │
│  Зона Френеля: 38% вільна (потрібно >60%)       │
│                                                 │
│  ─── Профіль висот ───                          │
│  [════════╱╲══════════════════]  ← міні-графік  │
│   0 km         3.7 km        8.3 km             │
│                                                 │
│  ─── Прийом по частотах ───                     │
│                                                 │
│  150 МГц:                                       │
│  ┌──────────┬─────────┬──────────┬─────────┐    │
│  │ Джерело  │ Потужн.  │ Прийом   │ Якість  │    │
│  ├──────────┼─────────┼──────────┼─────────┤    │
│  │ Рація    │   5 Вт  │ -94 дБм  │ ⚠️ межа │    │
│  │ Баз.ст.  │  25 Вт  │ -87 дБм  │ ✅ ОК   │    │
│  │ Ретрансл. │  50 Вт  │ -84 дБм  │ ✅ добре│    │
│  └──────────┴─────────┴──────────┴─────────┘    │
│                                                 │
│  300 МГц:                                       │
│  ┌──────────┬─────────┬──────────┬─────────┐    │
│  │ Джерело  │ Потужн.  │ Прийом   │ Якість  │    │
│  ├──────────┼─────────┼──────────┼─────────┤    │
│  │ Рація    │   5 Вт  │ -101 дБм │ ❌ ні   │    │
│  │ Баз.ст.  │  25 Вт  │ -94 дБм  │ ⚠️ межа │    │
│  │ Ретрансл. │  50 Вт  │ -91 дБм  │ ⚠️ межа │    │
│  └──────────┴─────────┴──────────┴─────────┘    │
│                                                 │
│  ─── Розшифровка втрат ───                      │
│  FSPL (300 МГц, 8.34 км): -95.9 дБ             │
│  Рельєф (дифракція):       -12.1 дБ            │
│  Gain антени (2.2° off-axis): +7.0 дБі         │
│  Σ path loss:              -101.0 дБ            │
│                                                 │
└─────────────────────────────────────────────────┘
```

### Кілька антен одночасно

**Sidebar: AntennaList**
```
┌─────────────────────────┐
│  📡 Антени (3)          │
│                         │
│  1. ● Ant-1  Az:47°     │
│     48.723°N 36.146°E   │
│     LP 100-500, h=3m    │
│     [👁️] [⚙️] [🗑️]      │
│                         │
│  2. ● Ant-2  Az:225°    │
│     48.718°N 36.139°E   │
│     LP 100-500, h=5m    │
│     [👁️] [⚙️] [🗑️]      │
│                         │
│  3. ● Ant-3  Az:310°    │
│     48.730°N 36.155°E   │
│     Yagi VHF, h=3m      │
│     [👁️] [⚙️] [🗑️]      │
│                         │
│  [+ Додати антену]      │
│                         │
│  □ Комбіноване покриття │
└─────────────────────────┘
```

- Кожна антена має свій колір покриття
- Кнопка 👁️ — показати/сховати покриття
- Кнопка ⚙️ — редагувати параметри (перерахувати)
- Кнопка 🗑️ — видалити
- "Комбіноване покриття" — показує об'єднання всіх зон (максимум з усіх антен для кожної точки)

---

## Пороги якості прийому

```python
class SignalQuality(Enum):
    STRONG = "strong"      # > -80 дБм — чистий прийом, розбірливе мовлення
    USABLE = "usable"      # -80...-95 дБм — робочий прийом з шумами
    MARGINAL = "marginal"  # -95...-105 дБм — на межі, уривки
    WEAK = "weak"          # -105...-115 дБм — тільки несуча, без розбору
    NONE = "none"          # < -115 дБм — нижче шуму приймача

# Типові пороги чутливості приймачів:
# Хороший сканер/SDR: -120 дБм
# Стандартна рація (Baofeng тощо): -112 дБм  
# Якісний приймач (Icom, Yaesu): -125 дБм
# Порогом "розбірливого мовлення" зазвичай вважається SNR > 12 дБ
# При шумовій підлозі -120 дБм це означає сигнал > -108 дБм
```

---

## Оптимізація продуктивності

### Проблема

Для радіуса 20 км при кроці 100 м і 360 напрямках:
- 360 × 200 = 72,000 точок
- Кожна точка потребує профіль висот (200 семплів DEM)
- Разом: ~14.4 млн DEM lookups

### Рішення

1. **Адаптивна роздільна здатність:**
   - Перші 5 км: крок 1° по азимуту, 50 м по дистанції
   - 5-15 км: крок 2°, 150 м
   - 15-20 км: крок 3°, 300 м
   - Зменшує кількість точок з 72k до ~15k

2. **DEM кешування в пам'яті:**
   - Тайл ~3600×3600 float32 ≈ 50 МБ
   - Для робочого регіону тримати 4-6 тайлів в RAM
   - LRU cache для автоматичного витіснення

3. **NumPy vectorization:**
   - Профілі висот через `scipy.ndimage.map_coordinates` (бікубічна інтерполяція)
   - Батчевий LoS через матричні операції
   - Ціль: повний розрахунок < 5 секунд на сучасному CPU

4. **Прогресивний рендеринг (фронтенд):**
   - Backend повертає результати StreamingResponse (по bearing-секціях)
   - Frontend малює покриття поступово — користувач бачить як карта "заповнюється"
   - Або: backend рахує в background task, фронтенд полить статус

5. **Кешування результатів:**
   - Ключ кешу: hash(antenna_params + radius + resolution)
   - При зміні тільки одного параметра (напр. частоти) — перерахунок тільки RF, не DEM

---

## Інтерфейс: загальний layout

```
┌────────────────────────────────────────────────────────────────────┐
│  RF Reception Planner                     [🌍 Регіон ▾] [⚙️]     │
├──────────────┬─────────────────────────────────────────────────────┤
│              │                                                     │
│  📡 Антени   │              КАРТА (Leaflet/MapLibre)               │
│              │                                                     │
│  1. Ant-1    │     ┌──── градієнтне покриття ────┐                │
│     Az:47°   │     │    /  зелений  \             │                │
│     [👁⚙🗑]  │     │   / жовтий      \            │                │
│              │     │  /  оранжевий     \           │                │
│  2. Ant-2    │     │ 📡←── азимут       \          │                │
│     Az:225°  │     │  \                 /          │                │
│     [👁⚙🗑]  │     │   \ червоний     /           │                │
│              │     │    \            /             │                │
│  [+ Додати]  │     └──────────────────┘                            │
│              │                                                     │
│  □ Комбін.   │   ┌── PointDetailPanel (при кліку) ─┐              │
│              │   │ 📍 8.3 км, Az:47°               │              │
│  ──────────  │   │ LoS: ⚠️ частковий                │              │
│  Легенда:    │   │ 5Вт → -94дБм ⚠️                 │              │
│  ■ Сильний   │   │ 50Вт → -84дБм ✅                │              │
│  ■ Робочий   │   │ [Профіль висот ═══╱╲════]       │              │
│  ■ На межі   │   └─────────────────────────────────┘              │
│  ■ Глухо     │                                                     │
│              │                                                     │
├──────────────┴─────────────────────────────────────────────────────┤
│  Lat: 48.7234  Lon: 36.1456  |  Zoom: 12  |  DEM: SRTM 30m      │
└────────────────────────────────────────────────────────────────────┘
```

---

## Docker Compose

```yaml
version: "3.9"
services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    volumes:
      - srtm_cache:/app/data/srtm_cache
    environment:
      - SRTM_CACHE_DIR=/app/data/srtm_cache
      - MAX_DEM_TILES_IN_RAM=6
      - DEFAULT_RADIUS_KM=20
      - CORS_ORIGINS=http://localhost:5173

  frontend:
    build: ./frontend
    ports:
      - "5173:5173"
    environment:
      - VITE_API_URL=http://localhost:8000

volumes:
  srtm_cache:
```

---

## Етапи розробки (рекомендований порядок)

### Фаза 1: MVP Backend
1. DEMManager — завантаження SRTM тайлів, get_elevation, get_profile
2. Базова модель поширення — FSPL + LoS (без Френеля і дифракції)
3. API endpoint `/api/coverage` — простий варіант
4. API endpoint `/api/point-detail`
5. Тести з відомими координатами

### Фаза 2: MVP Frontend  
1. Leaflet карта з OSM тайлами
2. Click+drag для розміщення антени
3. AntennaConfigPanel popup
4. CoverageOverlay — canvas рендеринг результатів
5. PointDetailPanel при кліку

### Фаза 3: Покращення моделі
1. Зона Френеля — розрахунок і врахування
2. Knife-edge diffraction для заблокованих LoS
3. Діаграми спрямованості антен (не просто cos^n, а реалістичніші)
4. Atmospheric refraction (4/3 Earth model)

### Фаза 4: Multi-antenna + UX
1. Sidebar з списком антен
2. Кілька антен одночасно
3. Комбіноване покриття
4. Профіль висот як окремий графік (ElevationProfile component)
5. Drag-and-drop переміщення антени
6. Збереження сценаріїв (localStorage або backend)

### Фаза 5: Оптимізація + масштабування
1. Адаптивна роздільна здатність розрахунку
2. Прогресивний рендеринг (streaming)
3. Кешування результатів
4. Розширення регіону (авто-завантаження тайлів)
5. Dockerization

---

## Важливі технічні примітки

### DEM дані — як отримати

**Варіант 1 (рекомендований для MVP): OpenTopography API**
```
GET https://portal.opentopography.org/API/globaldem?demtype=SRTMGL1&south=48&north=49&west=36&east=37&outputFormat=GTiff
```
Безкоштовний, без реєстрації для малих запитів. Повертає GeoTIFF.

**Варіант 2: NASA Earthdata (для production)**
Реєстрація на https://urs.earthdata.nasa.gov/, потім пряме завантаження .hgt файлів.
Краще для кешування — файли стабільні, один раз завантажив і працюєш.

**Варіант 3: Elevation API (fallback)**
Open-Elevation або Google Elevation API (платний). Тільки для одиничних точок.

### Координатна математика

```python
import math

def haversine_distance(lat1, lon1, lat2, lon2):
    """Відстань між двома точками на Землі (метри)"""
    R = 6371000
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi/2)**2 + math.cos(phi1)*math.cos(phi2)*math.sin(dlam/2)**2
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1-a))

def bearing(lat1, lon1, lat2, lon2):
    """Азимут від точки 1 до точки 2 (градуси від Півночі)"""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dlam = math.radians(lon2 - lon1)
    x = math.sin(dlam) * math.cos(phi2)
    y = math.cos(phi1)*math.sin(phi2) - math.sin(phi1)*math.cos(phi2)*math.cos(dlam)
    return (math.degrees(math.atan2(x, y)) + 360) % 360

def destination_point(lat, lon, bearing_deg, distance_m):
    """Точка на заданій відстані і азимуті від початкової"""
    R = 6371000
    d = distance_m / R
    brng = math.radians(bearing_deg)
    phi1 = math.radians(lat)
    lam1 = math.radians(lon)
    phi2 = math.asin(math.sin(phi1)*math.cos(d) + math.cos(phi1)*math.sin(d)*math.cos(brng))
    lam2 = lam1 + math.atan2(math.sin(brng)*math.sin(d)*math.cos(phi1), math.cos(d)-math.sin(phi1)*math.sin(phi2))
    return math.degrees(phi2), math.degrees(lam2)
```

### Кривизна Землі

На дистанції 20 км кривизна Землі дає "просідання" рельєфу:
```
earth_curvature_m = d² / (2 × R × k)
де d — дистанція (м), R = 6371000 м, k = 4/3 (рефракція)
```
На 10 км: ~5.9 м, на 20 км: ~23.5 м — це суттєво і ОБОВ'ЯЗКОВО враховується в LoS.

---

## Ліцензії та залежності

Все open-source:
- SRTM дані: Public domain (NASA)
- OpenStreetMap тайли: ODbL
- Leaflet: BSD-2
- FastAPI: MIT
- rasterio: BSD-3
- NumPy/SciPy: BSD-3
- React: MIT
