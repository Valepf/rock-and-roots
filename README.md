# Rock & Roots

Juego arcade web de estética pixel inspirada en las consolas Family de finales de los años 80 y principios de los 90.

Ella quiere llenar cada rincón de plantas. Él intenta recuperar la casa habitación por habitación usando los riffs de su guitarra. En esta rivalidad doméstica nadie ataca a la protagonista: las ondas musicales impactan únicamente sobre las macetas.

![Menú principal de Rock & Roots](docs/capturas/01-menu.jpg)

## El juego

- Tres escenarios conectados: living, cocina y balcón.
- Puntaje y tiempo acumulados durante toda la partida.
- Combos de hasta `x5` al destruir macetas rápidamente.
- Riffs graves, medios y agudos con velocidad, alcance y daño diferentes.
- Solo de guitarra que afecta todas las plantas cuando la barra ROCK llega al 100%.
- Riff aturdidor que frena a la plantadora durante seis segundos.
- Power Perras protagonizado por una galga blanca y negra y una perra negra de orejas triangulares.
- Música ambiental, lluvia y efectos de guitarra con control `SONIDO ON/OFF`.
- Récords locales guardados en el navegador.

## Escenarios

### Nivel 1 · Living

Destruí 18 macetas antes de que la casa llegue al 100% verde.

![Nivel 1: living](docs/capturas/02-living.jpg)

### Nivel 2 · Cocina

Destruí 12 macetas y enfrentá a la Trepadora Mayor. Valeria intentará regarla para que recupere vida.

![Nivel 2: cocina](docs/capturas/03-cocina.jpg)

### Nivel 3 · Balcón

El viento cambia de dirección y desvía los riffs. Algunas macetas cuelgan y se balancean; los vinilos temporales otorgan puntos y recargan los tres poderes.

![Nivel 3: balcón](docs/capturas/04-balcon.jpg)

### Jefa final · Monstera Reina

El último desborde vegetal aparece en el balcón. Para completar la partida hay que derrotar a la Monstera Reina antes del 100% verde.

![Jefa final Monstera Reina](docs/capturas/05-jefa-final.jpg)

## Power Perras

Al completar la barra, las dos perras corren hacia las macetas y ayudan a secarlas. Cada una conserva su aspecto particular: la blanca y negra tiene silueta de galgo; la negra tiene hocico pronunciado y orejas triangulares paradas.

![Power Perras](docs/capturas/06-power-perras.jpg)

## Controles

| Acción | Teclado |
| --- | --- |
| Mover al guitarrista | `WASD` o flechas |
| Riff grave y ancho | `J` |
| Riff rápido | `K` |
| Riff agudo de mayor daño | `L` |
| Solo de guitarra | `ESPACIO` |
| Activar Power Perras | `P` |
| Aturdir a la plantadora | `F` |
| Activar o silenciar el audio | `M` o botón `SONIDO ON/OFF` |

En celulares y tablets aparecen controles táctiles automáticamente.

## Cómo ejecutarlo

No requiere base de datos. Para probarlo localmente, iniciá un servidor desde la carpeta del proyecto.

Con Python:

```bash
python -m http.server 5173
```

Después ingresá a `http://localhost:5173`.

También se incluye un arranque para desarrollo con Node.js:

```bash
npm run dev
```

En ese caso, abrí `http://localhost:4173`.

> Phaser se carga desde una CDN, por lo que la primera apertura necesita conexión a Internet.

## Publicación gratuita en GitHub Pages

1. Subí el contenido completo del proyecto a la rama `main`.
2. Entrá en `Settings` → `Pages`.
3. Elegí `Deploy from a branch`.
4. Seleccioná la rama `main` y la carpeta `/root`.
5. Guardá y esperá a que GitHub muestre el enlace público.

Todas las rutas son relativas, por lo que el juego funciona correctamente dentro de una subcarpeta de GitHub Pages.

## Tecnologías

- HTML5 y CSS3.
- JavaScript.
- Phaser 3 con físicas Arcade.
- Web Audio.
- `localStorage` para nombre, sonido y récords.
- Gráficos pixelados optimizados para escalado sin suavizado.

## Estructura principal

```text
rock-and-roots/
├── index.html
├── game.js
├── assets/
│   ├── personajes y plantas
│   ├── escenarios
│   └── sfx/
├── docs/
│   └── capturas/
├── netlify.toml
└── README.md
```

## Créditos

- Idea, concepto y diseño: **Valepf**.
- Desarrollo y gameplay: **Phaser 3**.
- Proyecto independiente de experimentación creativa y desarrollo de videojuegos web.

---

**Estado:** versión jugable completa con tres niveles, controles para PC y móvil, sonido configurable y enfrentamiento final.
