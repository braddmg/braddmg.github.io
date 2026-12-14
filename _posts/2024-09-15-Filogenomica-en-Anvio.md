---
title: "Filogenómica"
emoji: "🌳"
permalink: "/Filogenomica-en-Anvio/"
tags: [filogenómica, anvio]
description: "Árbol filogenómico de Vibrio con ANI como heatmap en iTOL."
---

En esta práctica vamos a construir un **árbol filogenómico** con los mismos 10 genomas de *Vibrio* de la práctica de [pangenómica]({{ "/Pangenomica/" | relative_url }}) (5 de *V. harveyi* y 5 de *V. campbellii*), y le vamos a agregar el ANI como un **heatmap** en iTOL.


> **Antes de empezar:** esta práctica usa lo que hicimos en la práctica de [pangenómica]({{ "/Pangenomica/" | relative_url }}): el ambiente `anvio-9`, la carpeta `~/pangenomica` con los genomas en `CONTIGS-DBs/` y el archivo `external-genomes.txt`.

Todos los comandos se ejecutan desde `~/pangenomica`:

```bash
cd ~/tutorial/pangenomica
conda activate anvio-9
```

# 1. Agregar un grupo externo
Para saber dónde está la raíz del árbol necesitamos un **grupo externo** (*outgroup*): un genoma relacionado, pero más lejano que todos los demás. Usaremos *Aliivibrio fischeri* ES114, que es de la misma familia que *Vibrio* (Vibrionaceae) pero de otro género.


```bash
cp -r /home/bradd.mendoza/tutorial/pangenomica/GRUPO-EXTERNO GRUPO-EXTERNO
```

Y le hacemos su base de datos de contigs. Para el árbol solo necesitamos los genes marcadores (`anvi-run-hmms`), no las anotaciones de funciones:

```bash
conda activate anvio-9
anvi-script-reformat-fasta GRUPO-EXTERNO/Af_ES114.fa --simplify-names --prefix Af_ES114 --overwrite-input
anvi-gen-contigs-database -f GRUPO-EXTERNO/Af_ES114.fa -o GRUPO-EXTERNO/Af_ES114.db -n Af_ES114 -T 6
anvi-run-hmms -c GRUPO-EXTERNO/Af_ES114.db -T 6
```

Hacemos un nuevo archivo de genomas con los 10 *Vibrio* más el grupo externo. Copiamos `external-genomes.txt` y le agregamos una línea al final:

```bash
cp external-genomes.txt external-genomes-filo.txt
echo -e "Af_ES114\tGRUPO-EXTERNO/Af_ES114.db" >> external-genomes-filo.txt
cat external-genomes-filo.txt
```
`echo -e` permite escribir un tabulador con `\t`, y `>>` agrega la línea al final del archivo sin borrar lo que ya tenía.

# 2. Taxonomía de cada genoma (OPCIONAL)
anvi'o puede asignar una taxonomía a cada genoma a partir de sus genes ribosomales, usando la base de datos [GTDB](https://gtdb.ecogenomic.org/). Primero descargamos la base de datos (solo se hace una vez):

```bash
anvi-setup-scg-taxonomy
```

Luego, para cada genoma, buscamos sus genes ribosomales en GTDB y estimamos su taxonomía. Esta vez el loop recorre directamente los archivos `.db`:

```bash
mkdir -p TAXONOMIA
for db in CONTIGS-DBs/*.db GRUPO-EXTERNO/Af_ES114.db; do
  anvi-run-scg-taxonomy -c ${db} -T 6
  anvi-estimate-scg-taxonomy -c ${db} -o TAXONOMIA/$(basename ${db} .db).txt
done
cat TAXONOMIA/*.txt
```
`basename ${db} .db` le quita la carpeta y la extensión al nombre del archivo, por ejemplo `CONTIGS-DBs/Vh_VH2.db` queda como `Vh_VH2`.

¿Coincide la especie de cada genoma con la que dice el NCBI?

# 3. Árbol de genes de copia única
Vamos a usar los 71 genes bacterianos de copia única que anvi'o busca con `anvi-run-hmms` (la colección `Bacteria_71`). La mayoría son proteínas ribosomales: están en casi todas las bacterias, una sola vez por genoma, y cambian lentamente, por eso son buenos para hacer árboles.

- `--hmm-source Bacteria_71`: la colección de genes que vamos a usar.
- `--min-num-bins-gene-occurs 11`: solo usa los genes que aparecen en los 11 genomas.
- `--return-best-hit`: si un gen aparece más de una vez en un genoma, se queda con la mejor copia.
- `--get-aa-sequences`: usa las secuencias de proteínas.
- `--concatenate`: alinea cada gen y luego los pega uno detrás del otro en una sola secuencia por genoma.

```bash
anvi-get-sequences-for-hmm-hits --external-genomes external-genomes-filo.txt \
                                --hmm-source Bacteria_71 \
                                --min-num-bins-gene-occurs 11 \
                                --return-best-hit \
                                --get-aa-sequences \
                                --concatenate \
                                -o scg.fa
grep ">" -c scg.fa
```

Limpiamos el alineamiento con trimAl y hacemos el árbol con IQ-TREE:
- `-gt 0.5`: elimina las columnas del alineamiento que tienen huecos en más de la mitad de los genomas.
- `-o Af_ES114`: le dice a IQ-TREE cuál es el grupo externo, para que lo use como raíz.
- `--prefix arbol_scg`: el nombre de los archivos de salida.

```bash
trimal -in scg.fa -out scg.trim.fa -gt 0.5
iqtree3 -s scg.trim.fa -m MFP -B 1000 -T AUTO -o Af_ES114 --prefix arbol_scg
```
Si aparece `iqtree3: command not found`, tienen instalada la versión 2: usen `iqtree2` con las mismas opciones.

El árbol queda en el archivo `arbol_scg.treefile`.

# 4. ANI entre los 11 genomas
Calculamos el ANI entre todos los pares de genomas:

```bash
anvi-compute-genome-similarity --external-genomes external-genomes-filo.txt \
                               --program pyANI \
                               --output-dir ANI-FILO \
                               --num-threads 6
ls ANI-FILO
```
Si pyANI da un error relacionado con `matplotlib`, ejecuten `pip install matplotlib==3.5.1` y repitan el comando.

La tabla que nos interesa es `ANI-FILO/ANIb_percentage_identity.txt`: una matriz con un genoma por fila y uno por columna. Revísenla:

```bash
cut -f 1-4 ANI-FILO/ANIb_percentage_identity.txt
```

# 5. Archivos para iTOL
iTOL puede agregar información al árbol a partir de archivos de texto con un formato especial (*datasets*). Vamos a hacer dos: uno con el ANI como heatmap y otro con un color para cada especie.

## Heatmap de ANI
El archivo tiene un encabezado con la configuración y luego los datos. Primero escribimos el encabezado con nano:

```bash
nano itol_ani.txt
```
Copien y peguen estas líneas, guarden con `Ctrl + O` y `Enter`, y salgan con `Ctrl + X`:

```text
DATASET_HEATMAP
SEPARATOR SPACE
DATASET_LABEL ANI
COLOR #08306b
COLOR_MIN #ffffff
COLOR_MAX #08306b
```

Ahora le agregamos los nombres de las columnas y los datos, tomándolos de la matriz de ANI. Como en el encabezado dijimos `SEPARATOR SPACE`, cambiamos los tabuladores por espacios con `tr`:

```bash
echo "FIELD_LABELS $(head -1 ANI-FILO/ANIb_percentage_identity.txt | cut -f 2- | tr '\t' ' ')" >> itol_ani.txt
echo "DATA" >> itol_ani.txt
tail -n +2 ANI-FILO/ANIb_percentage_identity.txt | tr '\t' ' ' >> itol_ani.txt
cat itol_ani.txt
```
- `head -1` toma la primera línea de la matriz (los nombres de los genomas) y `cut -f 2-` le quita la primera columna.
- `tail -n +2` toma todas las líneas menos la primera: los valores de ANI.

## Color por especie
Este archivo lo escribimos completo con nano:

```bash
nano itol_especies.txt
```

```text
DATASET_COLORSTRIP
SEPARATOR SPACE
DATASET_LABEL especie
COLOR #000000
LEGEND_TITLE Especie
LEGEND_SHAPES 1 1 1
LEGEND_COLORS #e41a1c #377eb8 #999999
LEGEND_LABELS V._harveyi V._campbellii A._fischeri
DATA
Vh_DSM19623 #e41a1c harveyi
Vh_ATCC33843 #e41a1c harveyi
Vh_FDAARGOS107 #e41a1c harveyi
Vh_VH2 #e41a1c harveyi
Vh_2011V1164 #e41a1c harveyi
Vc_BW1 #377eb8 campbellii
Vc_LB135 #377eb8 campbellii
Vc_BoB53 #377eb8 campbellii
Vc_LB198 #377eb8 campbellii
Vc_LB3 #377eb8 campbellii
Af_ES114 #999999 grupo_externo
```

# 6. Visualizar el árbol en [iTOL](https://itol.embl.de)
1. Suban el archivo `arbol_scg.treefile` a iTOL (**Upload**).
2. Arrastren el archivo `itol_especies.txt` sobre el árbol: aparecerá una franja de color con la especie de cada genoma.
3. Arrastren el archivo `itol_ani.txt` sobre el árbol: aparecerá el heatmap de ANI al lado de los nombres.
4. En el panel de control, activen los valores de *bootstrap* para ver el soporte de cada rama.

# 7. Árbol del genoma core
Ahora hacemos un árbol con los genes del *core* que guardaron en la interfaz de anvi'o: el bin `Core_all` de la colección `default`.

- `-C default -b Core_all`: usa solo los grupos de genes que están en ese bin.
- `--max-num-genes-from-each-genome 1`: de esos grupos, se queda solo con los de una copia por genoma (genes de copia única). Así cada genoma aporta un solo gen por grupo.
- `--concatenate-gene-clusters`: alinea cada grupo de genes y luego los pega uno detrás del otro en una sola secuencia por genoma.

```bash
cd ~/pangenomica
conda activate anvio-9
anvi-get-sequences-for-gene-clusters -p PAN/Vibrio-PAN.db \
                                     -g Vibrio-GENOMES.db \
                                     -C default \
                                     -bcore_all \
                                     --max-num-genes-from-each-genome 1 \
                                     --concatenate-gene-clusters \
                                     -o core_all.fa
```
Al final, anvi'o les dice cuántos grupos de genes quedaron en el archivo. Como la salida ya está alineada, no hace falta usar MAFFT.

Igual que con los genes de copia única, limpiamos el alineamiento con trimAl y hacemos el árbol con IQ-TREE:

```bash
trimal -in core_all.fa -out core_all.trim.fa -gt 0.5
iqtree3 -s core_all.trim.fa -m MFP -B 1000 -T AUTO --prefix arbol_core_all
```

El árbol queda en `arbol_core_all.treefile`.


# Extraer core genes by command line
```bash
anvi-get-sequences-for-gene-clusters -g genomes-storage-db \ # Reemplazar por su archivo genome storage
                                     -p pan-db \ # reemplazar por su archivo PAN
                                     -o scg.fa \
                                     --max-num-genes-from-each-genome 1 \
                                     --min-num-genomes-gene-cluster-occurs 12 \
                                     --concatenate-gene-clusters
                                     --get-aa-sequences
```
