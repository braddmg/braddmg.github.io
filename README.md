# braddmg.github.io

Sitio personal de Bradd Mendoza Guido: perfil, tutoriales de bioinformática, publicaciones y material del curso Genómica de Procariontes. Publicado con GitHub Pages (Jekyll) en https://braddmg.github.io

## Cómo editar

| Qué | Dónde |
|---|---|
| Texto de inicio (ES/EN) | `index.html` |
| Publicaciones destacadas (máx. 5) | `_data/publicaciones.yml` |
| Imagen de una publicación | subir al repo `braddmg/images` y poner el nombre en `imagen:` de `_data/publicaciones.yml` |
| Foto personal | subir al repo `braddmg/images` y poner el nombre en `foto:` de `_config.yml` |
| Tutoriales | `_posts/AAAA-MM-DD-titulo.md` |
| Clases (PDF) | en el repo GenPro, enlazadas desde `clases.html` |
| Menú, correo y redes | `_config.yml` |
| Colores y diseño | `assets/css/style.css` |

## Nuevo tutorial

```yaml
---
title: "Título del tutorial"
emoji: "🧬"
tags: [genómica, python]
description: "Una línea que resume el tutorial."
---
```

Cada bloque de código recibe automáticamente un botón **Copiar**.

## Texto bilingüe

En las páginas, el texto en cada idioma va en `<span lang="es">…</span><span lang="en">…</span>` (o `<p lang="…">`). El botón ES/EN del encabezado muestra uno u otro y recuerda la elección. Los tutoriales están en español; en modo inglés muestran un enlace a una traducción automática.
