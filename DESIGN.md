---
name: Crédito Negocios — Design System V1.0
version: 1.0.0
status: approved
mode: light-only
colors:
  background: '#edf2f7'
  on-background: '#12243a'
  surface: '#f8fafc'
  surface-dim: '#edf0f3'
  surface-bright: '#ffffff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f7f9'
  surface-container: '#edf2f7'
  surface-container-high: '#ebf4ff'
  surface-container-highest: '#d6e6ff'
  surface-variant: '#f1f5f9'
  on-surface: '#12243a'
  on-surface-variant: '#4d5f73'
  inverse-surface: '#1f476b'
  inverse-on-surface: '#ffffff'
  outline: '#8193a8'
  outline-variant: '#c8d4e1'
  surface-tint: '#05478a'
  brand-institutional: '#1f476b'
  brand-institutional-dark: '#173653'
  primary: '#05478a'
  on-primary: '#ffffff'
  primary-dark: '#04386c'
  primary-container: '#ebf4ff'
  on-primary-container: '#1e3a5f'
  commercial-accent: '#007f68'
  commercial-accent-dark: '#006653'
  on-commercial-accent: '#ffffff'
  commercial-accent-container: '#e5f4ef'
  on-commercial-accent-container: '#005747'
  commercial-mint-on-dark: '#80e5cd'
  secondary: '#1f476b'
  on-secondary: '#ffffff'
  secondary-container: '#eaf1f5'
  on-secondary-container: '#18354b'
  accent: '#e6f0fb'
  on-accent: '#05478a'
  success: '#007f68'
  on-success: '#ffffff'
  success-container: '#e5f4ef'
  on-success-container: '#065f46'
  warning: '#b45309'
  on-warning: '#ffffff'
  warning-container: '#fef3c7'
  on-warning-container: '#78350f'
  error: '#c81e1e'
  on-error: '#ffffff'
  error-container: '#fef2f2'
  on-error-container: '#991b1b'
  info: '#05478a'
  on-info: '#ffffff'
  info-container: '#ebf4ff'
  on-info-container: '#1e3a5f'
typography:
  display-public:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 55px
    letterSpacing: -0.035em
  headline-page:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: -0.025em
  headline-section:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.015em
  headline-card:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 22px
    letterSpacing: -0.01em
  body-public:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 26px
    letterSpacing: '0'
  body-app:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: '0'
  label-ui:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
    letterSpacing: '0'
  caption-dense:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: '0'
  eyebrow-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.08em
  stat-kpi:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: -0.02em
    fontVariantNumeric: tabular-nums
rounded:
  xs: 0.25rem
  sm: 0.375rem
  md: 0.5rem
  lg: 0.75rem
  xl: 0.75rem
  2xl: 1rem
  public-button: 0.625rem
  public-card: 1rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 16px
  margin-mobile: 12px
  margin-tablet: 24px
  margin-desktop: 32px
  max-workspace-width: 1480px
---

# Design System Oficial: Crédito Negocios (`DESIGN.md V1.0`)

**Estado:** Contrato normativo oficial aprobado.  
**Política de tema:** **Exclusivamente modo claro (`light-only`)**. No implementar modo oscuro ni eliminar masivamente utilidades `.dark` heredadas fuera de alcance.

---

## 1. Visual Theme & Atmosphere

Crédito Negocios proyecta una identidad **fintech institucional B2B: sobria, precisa y orientada a confianza operativa**, pensada para empresarios en México y la red de Brokers, Master Brokers y Administración.

- **Sitio público y formularios externos (`.cn-public`):** Lienzo claro, encabezados firmes en **Azul Institucional (`#1f476b`)**, CTAs en **Verde Comercial (`#007f68`)** y generoso espacio negativo que transmite seriedad al compartir información financiera o firmar autorizaciones OTP.
- **Plataforma autenticada (`.cn-workspace`):** Lienzo pizarra frío (`#edf2f7`) que separa tarjetas blancas (`#ffffff`) con bordes definidos (`#c8d4e1`), **Azul Operativo (`#05478a`)** para acciones principales y navegación activa, y **Verde Comercial (`#007f68`)** controlado para aprobaciones, dispersiones y confirmaciones positivas.

---

## 2. Color Palette & Roles (WCAG 2.1 AA)

### Pilares de Marca e Interacción
- **Institutional Navy (`#1f476b` / hover `#173653`):** Logotipo, cabeceras y pies públicos, barra de marca del sidebar, headers de formularios públicos/OTP (`9.67:1` con `#ffffff`).
- **Operational Royal Navy (`#05478a` / hover `#04386c`):** Botón primario operativo (`--primary`), ítem activo de navegación, enlaces de acción y foco (`--ring`) (`9.23:1` con `#ffffff`).
- **Controlled Commercial Green (`#007f68` / hover `#006653`):** CTA principal público y autorización OTP, confirmaciones de éxito y dispersiones (`4.96:1` con `#ffffff` y sobre `#ffffff`).
- **Soft Interactive Tint (`#e6f0fb` con texto `#05478a`):** Hover accesible de botones `outline`/`ghost` y selecciones ligeras (`7.71:1`).

### Superficies y Texto
- **Cool Slate Canvas (`#edf2f7`):** Fondo base de `.cn-workspace`.
- **Crisp Porcelain White (`#ffffff`):** Tarjetas, tablas, modales, header sticky e **inputs editables**.
- **Glacier Sidebar Tint (`#ebf4ff`, hover `#d6e6ff`, borde `#c8dcff`):** Fondo del menú lateral (`bg-sidebar`).
- **Subtle Surface (`#f1f5f9`):** Cabeceras de tabla, inputs `disabled`/`readOnly` y contenedores secundarios.
- **Deep Maritime Ink (`#12243a`):** Texto principal y cifras (`15.68:1` sobre blanco).
- **Accessible Muted Slate (`#4d5f73`):** Texto secundario y etiquetas (`6.66:1` sobre blanco, `5.91:1` sobre `#edf2f7`).
- **Input Stroke (`#8193a8`):** Borde de controles editables (`3.15:1` no-texto).

### Estados Semánticos (AA)
- **Éxito:** suave `#e5f4ef` / `#065f46` · sólido `#007f68` / `#ffffff`.
- **Advertencia:** suave `#fef3c7` / `#78350f` · sólido `#b45309` / `#ffffff` (`5.02:1`).
- **Error / Destructivo:** suave `#fef2f2` / `#991b1b` · sólido `#c81e1e` / `#ffffff` (`5.90:1`).
- **Informativo:** suave `#ebf4ff` / `#1e3a5f` · sólido `#05478a` / `#ffffff`.
- **Neutral:** suave `#f1f5f9` / `#334155`.

---

## 3. Typography & Financial Numerals

- **Familia única:** `Inter` (variable local `woff2`, sin dependencias externas).
- **Cifras financieras:** `font-variant-numeric: tabular-nums` (`tabular-nums`) obligatorio en montos MXN, tasas, plazos, KPIs y contadores. Siempre formatear `Number(value)` en locale `es-MX`.
- **Semántica HTML:** Exactamente **un `<h1>`** por pantalla (`Header.tsx`), `<h2>` para secciones/tarjetas, `<h3>` para subbloques.
- **Piso legible:** `≥ 12px` para datos y metadatos (`11px` solo en eyebrows uppercase con `tracking-wider`). Evitar `10px`.

---

## 4. Component Specifications

- **Botones:** Radio `8px` (`rounded-md`) en workspace (`10px` en `.cn-public`), altura `36–40px` desktop / `≥ 44px` móvil. Icono `+` reservado exclusivamente a acciones de creación.
- **Formularios e Inputs:** Radio `8px`, fondo `#ffffff` editable (`bg-card`), `#f1f5f9` deshabilitado/solo lectura, borde `#8193a8`, `16px` (`text-base sm:text-sm`) y `h-11 sm:h-10` en móvil. Prohibido anidar `<label>`.
- **Tarjetas:** Radio `12px` (`rounded-lg` con `--radius: 0.75rem`) en workspace (`16px` en `.cn-public`), borde `#c8d4e1`, sombra sutil `0 1px 3px rgb(18 36 58 / 0.08)`.
- **Tablas (Adaptación Selectiva):**
  - *Patrón A (Card-Table `@container ≤ 960px`):* `ClientList`, `CreditList`, tabla operativa principal de `Commissions`, `Documents`.
  - *Patrón B (Tabla Compacta + `overflow-x-auto` aislado):* tablas administrativas densas (`UserManagement`, `Financieras`, `BrokerNetwork`, `ProductSystem`, `Reports`, `BulkImport`).
  - *Patrón C (Matriz en Modal):* tablas auxiliares dentro de diálogos con `overflow-auto` interno.
- **Sidebar y Navegación:** `bg-sidebar` (`#ebf4ff`), cabecera de marca `#1f476b`, ancho `240px` expandido / `64px` colapsado. Expandido por defecto en `≥ 1280px` (preferencia manual guardada en `localStorage`), rail `64px` en `1024–1279px` con indicadores visibles de pendientes, drawer `role="dialog"` con `Escape` en `< 1024px`. Scroll discreto visible en `<nav>` para no ocultar `ADMINISTRACIÓN`.
- **Iconografía:** `lucide-react` estándar para todo componente nuevo o actualizado; prohibidos emojis crudos en badges/botones operativos.
- **Estados:** Éxito, Error (con `role="alert"` y botón reintentar), Advertencia, Carga (`Skeleton`), Vacío (con CTA o limpiar filtros) y Acceso Restringido (sin jerga técnica).

---

## 5. Layout & Responsive (`@container cn-content`)

- El workspace responde al ancho disponible de `.cn-workspace-content` (`container: cn-content / inline-size`), con `max-w-[1480px] mx-auto` en monitores grandes (`1920px+`).
- `overflowX === 0` obligatorio en `320, 360, 375, 390, 768, 1024, 1280, 1366, 1440 y 1920 px`.
- Dashboard 2:1 (`cn-dashboard-flow`) activo desde `1020px` útiles (funciona en laptops `1280px` con sidebar expandido `240px`).

---

## 6. Gobernanza CSS Público y Reglas para Stitch / IA

- **Fuente única de verdad CSS público:** `landing/brand.css`. Toda copia derivada (`client/public/brand.css`, `public/brand.css`, `landing/public/brand.css`) debe mantenerse sincronizada y validada mediante `tests/unit/brand-css-sync.test.ts` (SHA-256 idéntico y cero `.cn-card` sin `.cn-public`).
- **Blindaje comercial público:** Nunca exponer nombres de financieras, tasas, sobretasas ni condiciones internas al prospecto en formularios o resultados preliminares.
- **Guía Stitch/IA:** Describir como *"clean light-mode Mexican B2B commercial lending workspace; Cool Slate Canvas (#edf2f7), white 12px cards (#ffffff) with #c8d4e1 borders, Institutional Navy (#1f476b) headers, Operational Navy (#05478a) primary actions, Controlled Commercial Green (#007f68) public CTAs/confirmations, Inter typography with tabular numerals, Lucide icons."*
