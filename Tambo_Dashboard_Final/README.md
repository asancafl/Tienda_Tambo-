# Tambo+ BI Dashboard

Dashboard de inteligencia comercial con autenticación, filtros, visualizaciones y exportación de reportes a Excel.

## Estructura

```text
.
├── app.py
├── data/
│   └── tambo_datamart.db       # Base de datos local (no se publica en Git)
├── scripts/
│   └── ETL_Google_Colab_Tambo.py
├── static/
│   ├── css/
│   ├── js/
│   └── favicon.svg
├── templates/
├── tests/
├── .env.example
└── requirements.txt
```

## Ejecutar localmente

Requiere Python 3.9 o posterior.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edita `.env` y reemplaza `SECRET_KEY`, `DASHBOARD_USERNAME` y `DASHBOARD_PASSWORD` por valores privados. La contraseña debe ser única; no uses las credenciales de ejemplo.

En el primer inicio, la aplicación crea la tabla `dashboard_users` en `data/tambo_datamart.db` y registra el usuario configurado en `.env`. La contraseña se guarda como hash, no en texto plano. Si la tabla ya tiene usuarios, no se sobrescribe ni se reemplaza su contraseña al reiniciar.

```powershell
python app.py
```

Abre <http://127.0.0.1:5000> e inicia sesión con el usuario y la contraseña definidos en tu `.env`. El proyecto de origen conserva su `.env` local al copiarlo a esta carpeta, pero el archivo está excluido de Git.

Si no existe un Data Mart, la aplicación crea una base de demostración para que el dashboard pueda cargar. Para usar los datos reales, coloca `tambo_datamart.db` en `data/`.

## Pruebas

```powershell
python -m unittest discover -s tests
```

## Publicar en GitHub

`.env`, las bases `*.db` y `*.sqlite` están excluidas de Git para no publicar credenciales ni datos de ventas accidentalmente. La app inicializa una base local al arrancar; al clonar el repositorio, crea una cuenta con las variables de entorno configuradas.

Antes de publicar una base de datos, confirma que tienes permiso para compartir todos sus datos. Solo inclúyela deliberadamente si es pública y segura. En hosting, configura `APP_ENV=production`, un `SECRET_KEY` aleatorio de al menos 32 caracteres, `DASHBOARD_USERNAME` y `DASHBOARD_PASSWORD` (mínimo 12 caracteres) como variables privadas del servicio.

## ETL

`scripts/ETL_Google_Colab_Tambo.py` contiene el flujo de ETL para Google Colab. Al generar el Data Mart, descarga o copia `tambo_datamart.db` a la carpeta `data/` del proyecto.
