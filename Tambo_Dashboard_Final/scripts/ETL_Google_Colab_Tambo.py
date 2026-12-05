# ==============================================================================
# CÓDIGO COMPLETO PARA GOOGLE COLAB (COPIAR Y PEGAR EN TUS CELDAS DE COLAB)
# Genera exactamente el archivo `tambo_datamart.db` listo para descargar
# y pegar en tu carpeta del proyecto en Visual Studio Code.
# ==============================================================================

import pandas as pd
import sqlite3
import re

# --- CELDA 1: EXTRACCIÓN DE DATOS ---
excel_olap = 'Base_Datos_Tambo_1000_Ventas.xlsx'
excel_rel = 'Base_Datos_Tambo_Modelo_Relacional.xlsx'

print("--- ETL TAMBO+ | FASE 1: EXTRACCIÓN DE DATOS ---")
print("Cargando hojas de trabajo desde archivos Excel fuente...")

# Carga de hojas desde el libro OLAP (1000 Ventas)
df_fact_olap = pd.read_excel(excel_olap, sheet_name='Fact_Ventas')
df_dim_pago = pd.read_excel(excel_olap, sheet_name='Dim_MetodoPago')

# Carga de hojas desde el libro Relacional
df_fact_rel = pd.read_excel(excel_rel, sheet_name='fact_ventas')
df_dim_producto = pd.read_excel(excel_rel, sheet_name='dim_producto')
df_dim_tienda = pd.read_excel(excel_rel, sheet_name='dim_tienda')
df_dim_cliente = pd.read_excel(excel_rel, sheet_name='dim_cliente')
df_dim_canal = pd.read_excel(excel_rel, sheet_name='dim_canal_venta')
df_dim_tiempo = pd.read_excel(excel_rel, sheet_name='dim_tiempo')

print(f"- Fact_Ventas (Origen Dimensional): {len(df_fact_olap):,} registros cargados.")
print(f"- fact_ventas (Origen Relacional) : {len(df_fact_rel):,} registros cargados.")
print("Estado: Extracción finalizada correctamente.\n")


# --- CELDA 2: TRANSFORMACIÓN Y HOMOLOGACIÓN ---
print("--- ETL TAMBO+ | FASE 2: TRANSFORMACIÓN Y HOMOLOGACIÓN ---")

def limpiar_moneda(val):
    if pd.isna(val):
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).replace('S/.', '').replace('S/', '').replace(',', '').strip()
    try:
        return float(s)
    except:
        return 0.0

def limpiar_prefijo(val):
    if pd.isna(val):
        return ""
    s = str(val).strip()
    # Quita prefijos como "1. Pedido por app" -> "Pedido por app"
    return re.sub(r'^\d+\.\s*', '', s)

# Limpiar campos monetarios en Fact_Ventas OLAP
for col_m in ['PrecioUnitario_Soles', 'Descuento_Soles', 'ImporteTotal_Soles']:
    if col_m in df_fact_olap.columns:
        df_fact_olap[col_m] = df_fact_olap[col_m].apply(limpiar_moneda)

if 'CanalVenta' in df_fact_olap.columns:
    df_fact_olap['CanalVenta'] = df_fact_olap['CanalVenta'].apply(limpiar_prefijo)

# Homologar nombres de llaves para el cruce (merge)
df_full = df_fact_olap.copy()

# Inyectar id_cliente desde fact_ventas relacional si no existe en df_fact_olap
if 'id_cliente' not in df_full.columns and 'id_cliente' in df_fact_rel.columns:
    df_full['id_cliente'] = df_fact_rel['id_cliente'].values

# Cruzar con Dim_Producto
prod_key_col = 'id_producto' if 'id_producto' in df_dim_producto.columns else df_dim_producto.columns[0]
df_full = df_full.merge(
    df_dim_producto,
    left_on='ProductoKey',
    right_on=prod_key_col,
    how='left'
)

# Cruzar con Dim_Tienda
tienda_key_col = 'id_tienda' if 'id_tienda' in df_dim_tienda.columns else df_dim_tienda.columns[0]
df_full = df_full.merge(
    df_dim_tienda,
    left_on='TiendaKey',
    right_on=tienda_key_col,
    how='left'
)

# Cruzar con Dim_MetodoPago
pago_key_col = 'MetodoPagoKey' if 'MetodoPagoKey' in df_dim_pago.columns else df_dim_pago.columns[0]
df_full = df_full.merge(
    df_dim_pago,
    left_on='MetodoPagoKey',
    right_on=pago_key_col,
    how='left'
)

# Cruzar con Dim_Cliente
cliente_key_col = 'id_cliente' if 'id_cliente' in df_dim_cliente.columns else df_dim_cliente.columns[0]
cols_cli = [c for c in ['id_cliente', 'tipo_cliente', 'genero', 'rango_edad', 'zona'] if c in df_dim_cliente.columns]
df_full = df_full.merge(
    df_dim_cliente[cols_cli],
    left_on='id_cliente',
    right_on=cliente_key_col,
    how='left',
    suffixes=('', '_cliente')
)

# Cruzar con Dim_Tiempo para asegurar anio, mes, trimestre
tiempo_key_col = 'id_fecha' if 'id_fecha' in df_dim_tiempo.columns else df_dim_tiempo.columns[0]
cols_t = [c for c in [tiempo_key_col, 'anio', 'mes', 'trimestre', 'dia_semana'] if c in df_dim_tiempo.columns]
df_full = df_full.merge(
    df_dim_tiempo[cols_t],
    left_on='FechaKey',
    right_on=tiempo_key_col,
    how='left'
)

# Resumen de auditoría
total_ingresos = df_full['ImporteTotal_Soles'].sum()
total_unidades = df_full['Cantidad'].sum()
ticket_promedio = df_full['ImporteTotal_Soles'].mean()
total_transacciones = len(df_full)

print("==========================================")
print("RESUMEN DE MÉTRICAS CLAVE (KPIs)")
print("==========================================")
print(f"Ingresos Totales Netos : S/ {total_ingresos:,.2f}")
print(f"Total Unidades Vendidas: {total_unidades:,} unidades")
print(f"Ticket Promedio        : S/ {ticket_promedio:,.2f}")
print(f"Total Transacciones    : {total_transacciones:,} ventas\n")


# --- CELDA 3: CARGA EN BASE DE DATOS SQLITE (tambo_datamart.db) ---
db_filename = 'tambo_datamart.db'
conn = sqlite3.connect(db_filename)

df_fact_olap.to_sql('fact_ventas', conn, if_exists='replace', index=False)
df_dim_producto.to_sql('dim_producto', conn, if_exists='replace', index=False)
df_dim_tienda.to_sql('dim_tienda', conn, if_exists='replace', index=False)
df_dim_cliente.to_sql('dim_cliente', conn, if_exists='replace', index=False)
df_dim_pago.to_sql('dim_metodo_pago', conn, if_exists='replace', index=False)
df_dim_canal.to_sql('dim_canal_venta', conn, if_exists='replace', index=False)
df_dim_tiempo.to_sql('dim_tiempo', conn, if_exists='replace', index=False)
df_full.to_sql('vw_ventas_consolidadas', conn, if_exists='replace', index=False)

conn.close()

print("--- ETL TAMBO+ | FASE 3: CARGA EN BASE DE DATOS SQLITE ---")
print(f"Base de datos analítica '{db_filename}' generada exitosamente.")
print("Tabla 'vw_ventas_consolidadas' lista para consultas de negocio.")

# Descarga automática si estás en Google Colab:
try:
    from google.colab import files
    files.download(db_filename)
except ImportError:
    pass
