# Marca Codestudio — guía corta

**Idea:** una «C» de Codestudio que es también una estación de metro: el anillo es la estación, el punto es la parada y la barra es la línea que sale hacia la derecha (la Red de Metro DAM).

## Archivos
| Archivo | Uso |
|---|---|
| `simbolo.svg` | Símbolo en negro, tamaños grandes (estación hueca) |
| `simbolo-pequeno.svg` | Corte para tamaños pequeños, por debajo de 48 px (estación llena) |
| `simbolo-tinta.svg`, `simbolo-blanco.svg`, `simbolo-amarillo.svg` | Una tinta: sobre claro, sobre oscuro, sobre la tinta del metro |
| `baldosa.svg`, `baldosa-1024.png` | Amarillo sobre baldosa azul marino (avatar, redes, portada) |
| `favicon.svg`, `favicon-16/32/48.png` | Favicon (igual que `web/logo.svg`) |

Los iconos de la app instalada están en `web/` (`icono-192.png`, `icono-512.png`, `icono-512-mascara.png`, `apple-touch-icon.png`).

## Colores
- Tinta: `#18233A` (RGB 24 35 58)
- Amarillo señal: `#F5B700` (RGB 245 183 0)
- En una sola tinta: negro, blanco o tinta. No mezclar con las otras líneas del metro.

## Logotipo
Símbolo + «Codestudio» en Overpass 600, como texto vivo en la web. Horizontal: el símbolo mide la altura de la mayúscula × 1,6 y el espacio hasta el nombre es el grosor del anillo. Apilado: símbolo centrado arriba, mismo espacio.

## Reglas
- Espacio libre alrededor: el grosor del anillo (30/256 del símbolo) por cada lado.
- Tamaño mínimo: 16 px con `simbolo-pequeno.svg`; 48 px o más con `simbolo.svg`.
- No girar, no estirar, no poner degradados, sombras ni brillos, no cambiar la barra de lado.
- Sobre fondos de foto, usar la baldosa.
