---
title: "Creación de árboles filogenéticos"
emoji: "🌿"
tags: [filogenia]
description: "Construir y visualizar árboles filogenéticos."
---

En esta práctica vamos a construir un árbol filogenético con secuencias del gen 16S rRNA de 9 bacterias y una arquea (*Halobacterium*): las alinearemos, limpiaremos el alineamiento, elegiremos un modelo de evolución y construiremos el árbol.

# Configuración preliminar
Le decimos a conda en qué canales buscar los programas. Esto solo se hace una vez.

```bash
conda config --add channels bioconda
conda config --add channels conda-forge
conda config --set channel_priority strict
```

# Descarguen los datos e instalen el ambiente

```bash
# gdown sirve para descargar carpetas de Google Drive
pip install gdown
cd
gdown --folder "https://drive.google.com/drive/folders/16He3-s3Vc3WQZ6dLmRU12Dm_aTe0Irpg?usp=sharing"
cd clase_arboles
ls
# Crea un ambiente usando la información del archivo descargado
conda env create -f env-bayes.yml
conda activate bayes-tree
```
Si tienen problemas con gdown, descarguen los archivos manualmente de [Google Drive](https://drive.google.com/drive/folders/16He3-s3Vc3WQZ6dLmRU12Dm_aTe0Irpg?usp=sharing) y pónganlos en una carpeta llamada `clase_arboles`.

Revisen los nombres de las secuencias que vamos a usar:
```bash
grep ">" secuencias2.fasta
```

# Alinear las secuencias con MAFFT
- `--auto`: MAFFT elige solo la mejor estrategia de alineamiento según el tamaño de los datos.
- `--thread 8`: número de hilos. Ajústenlo a su computadora (el comando `nproc` les dice cuántos tiene).

```bash
mafft --auto --thread 8 secuencias2.fasta > secuencias.aln.fasta
ls -lh
```

# Cortar el alineamiento con trimAl
`-automated1` elige automáticamente cuánto recortar y `-terminalonly` solo recorta los extremos del alineamiento, que es donde suele haber más huecos.

```bash
trimal -automated1 -terminalonly -in secuencias.aln.fasta -out secuencias.trim.fasta
```

# Una opción para seleccionar el modelo
ModelTest-NG prueba varios modelos de evolución y nos dice cuál se ajusta mejor a los datos.

```bash
modeltest-ng --help
modeltest-ng -i secuencias.trim.fasta -d nt -p 8 -T mrbayes -o secuencias.modeltest
```
Noten que ModelTest-NG no tiene una opción para IQ-TREE (`-T` acepta raxml, phyml, mrbayes y paup), pero el mejor modelo que encuentre se puede usar en cualquier otro programa.

# Usar IQ-TREE para generar el árbol
IQ-TREE también puede seleccionar el modelo automáticamente:
- `-m MFP`: busca el mejor modelo (ModelFinder) y luego construye el árbol con él.
- `-B 1000`: calcula 1000 réplicas de *ultrafast bootstrap* para medir el soporte de cada rama.
- `-T AUTO`: elige solo el número de hilos.

```bash
iqtree3 -s secuencias.trim.fasta -m MFP -B 1000 -T AUTO
```
Si aparece `iqtree3: command not found`, tienen instalada la versión 2: usen `iqtree2` con las mismas opciones.

El árbol queda en el archivo `secuencias.trim.fasta.treefile`. En `secuencias.trim.fasta.iqtree` pueden ver qué modelo eligió IQ-TREE.

# Visualicen el árbol en [iTOL](https://itol.embl.de)
Suban el archivo `.treefile` a iTOL.

![Árbol filogenético visualizado en iTOL](https://raw.githubusercontent.com/braddmg/images/main/tree_clase.png)
