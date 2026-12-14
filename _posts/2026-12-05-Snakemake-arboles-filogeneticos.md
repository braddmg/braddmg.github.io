---
title: "Árboles filogenéticos con Snakemake"
emoji: "🐍"
tags: [snakemake, filogenia]
description: "Automatizar árboles filogenéticos con un flujo de Snakemake."
---

En la práctica de [árboles filogenéticos]({{ "/Arboles-filogeneticos/" | relative_url }}) corrimos los comandos uno por uno, para un solo archivo. En la vida real casi nunca es así: lo usual es tener muchos genomas, hacer lo mismo con cada uno y al final juntar los resultados.

En esta práctica vamos a hacer un **árbol del gen 16S rRNA** con los 11 genomas de la práctica de [filogenómica]({{ "/Filogenomica-en-Anvio/" | relative_url }}) (5 de *Vibrio harveyi*, 5 de *V. campbellii* y el grupo externo, *Aliivibrio fischeri*), y vamos a automatizar todo con [Snakemake](https://snakemake.readthedocs.io/):
1. **Extraer el 16S** de la base de datos de anvi'o de cada genoma.
2. **Juntar** los 16S de todos los genomas en un solo archivo.
3. **Alinear** con MAFFT, **recortar** con trimAl y hacer el **árbol** con IQ-TREE.

El paso 1 son **trabajos independientes**: sacar el 16S de un genoma no necesita a los demás, así que Snakemake puede correr los 11 **al mismo tiempo**. El paso 2 tiene que **esperar** a que todos terminen. Los pasos 3 trabajan sobre el archivo que juntamos.

Al final podrán comparar el árbol del 16S con el árbol de genes de copia única de la práctica de filogenómica.

> **Antes de empezar:** necesitan la carpeta `~/pangenomica/CONTIGS-DBs-FILO` con las 11 bases de datos, que hicimos en el paso 1 de la práctica de [filogenómica]({{ "/Filogenomica-en-Anvio/" | relative_url }}). No hace falta buscar el 16S: `anvi-run-hmms` ya lo buscó cuando hicimos las bases de datos, porque por defecto corre todos los modelos que trae anvi'o, incluido el del 16S (`Ribosomal_RNA_16S`).

# 1. Cómo piensa Snakemake
Un flujo de Snakemake está hecho de **reglas** (*rules*). Cada regla es un paso y dice:
- `input`: qué archivos necesita.
- `output`: qué archivos produce.
- `shell`: el comando que transforma el input en el output.

Nuestro flujo se ve así:

```text
Vh_DSM19623.db   --extraer_16S--\
Vh_ATCC33843.db  --extraer_16S---\
...                               +--> juntar --> alinear --> recortar --> arbol
Vc_LB3.db        --extraer_16S---/
Af_ES114.db      --extraer_16S--/
```

Ustedes no le dicen a Snakemake en qué orden correr las reglas: le piden el archivo final (el árbol) y Snakemake busca hacia atrás qué necesita para producirlo. Como sabe qué trabajos no dependen entre sí, los reparte entre los núcleos de su computadora.

Ventajas de trabajar así:
- Escriben los pasos **una sola vez**, sin importar si son 11 genomas o 500.
- Si cambia un genoma, **solo se procesa ese genoma** y luego se rehace lo que viene después de juntar.
- Si un trabajo falla, al volver a correr Snakemake **continúa desde donde se quedó**.
- Las opciones y los programas quedan escritos en archivos, así cualquier persona puede repetir el análisis exactamente igual.

# 2. Instalar Snakemake
Creen un ambiente solo para Snakemake. `graphviz` sirve para dibujar el flujo de trabajo (paso 8).

```bash
conda create -n snakemake -c conda-forge -c bioconda snakemake graphviz -y
conda activate snakemake
snakemake --version
```

Para anvi'o vamos a usar el ambiente `anvio-9` que ya tienen: Snakemake lo activa solo en la regla que lo necesita. MAFFT, trimAl e IQ-TREE **no** los instalamos nosotros: Snakemake los instala solo, a partir de un archivo que vamos a escribir en el paso 4.

# 3. Preparar la carpeta

```bash
mkdir -p ~/snakemake_16S/envs
cd ~/snakemake_16S
```

Al final, la carpeta va a quedar así:

```text
snakemake_16S/
├── Snakefile          # las reglas del flujo de trabajo
├── config.yaml        # las opciones del análisis
├── envs/              # los programas que usan las reglas
├── 16S/               # el 16S de cada genoma
├── resultados/        # los 16S juntos, el alineamiento y el árbol
└── logs/              # lo que imprime cada programa
```

# 4. El ambiente para los árboles
Escriban el archivo con nano. Copien y peguen las líneas, guarden con `Ctrl + O` y `Enter`, y salgan con `Ctrl + X`.

```bash
nano envs/arboles.yml
```

```text
channels:
  - conda-forge
  - bioconda
dependencies:
  - mafft
  - trimal
  - iqtree
```

# 5. El archivo de configuración
Aquí van la carpeta donde están las bases de datos y las opciones del árbol. Si quieren usar otras bases de datos o cambiar una opción, solo cambian este archivo.

```bash
nano config.yaml
```

```text
# Carpeta con las bases de datos de anvi'o (una por genoma)
carpeta_dbs: "../pangenomica/CONTIGS-DBs-FILO"

grupo_externo: Af_ES114

# Opciones de trimAl
trimal: "-automated1"

# Opciones de IQ-TREE
iqtree: "iqtree3"
modelo: "MFP"
bootstrap: 1000
```
- `../pangenomica/CONTIGS-DBs-FILO` es la ruta desde `~/snakemake_16S`: `..` sube a su carpeta de usuario y de ahí entra a `pangenomica`.
- Si en la práctica de árboles tuvieron que usar `iqtree2`, cambien `iqtree3` por `iqtree2`.

# 6. El Snakefile

```bash
nano Snakefile
```

```python
configfile: "config.yaml"

DBS = config["carpeta_dbs"]

# Busca todas las bases de datos y guarda sus nombres sin la extensión:
# Vh_DSM19623, Vh_ATCC33843, ..., Af_ES114
GENOMAS = glob_wildcards(DBS + "/{genoma}.db").genoma


# Regla final: lo que queremos al terminar
rule all:
    input:
        "resultados/arbol_16S.treefile"


# 1) Extraer el 16S de cada genoma (un trabajo por genoma)
rule extraer_16S:
    input:
        DBS + "/{genoma}.db"
    output:
        "16S/{genoma}.fasta"
    log:
        "logs/extraer_16S/{genoma}.log"
    conda:
        "anvio-9"
    shell:
        """
        anvi-get-sequences-for-hmm-hits -c {input} \
            --hmm-sources Ribosomal_RNA_16S \
            --gene-names 16S_rRNA_bac \
            --return-best-hit \
            --defline-format "{wildcards.genoma}" \
            -o {output} > {log} 2>&1
        """


# 2) Juntar los 16S de todos los genomas (espera a que terminen todos)
rule juntar:
    input:
        expand("16S/{genoma}.fasta", genoma=GENOMAS)
    output:
        "resultados/16S_todos.fasta"
    shell:
        "cat {input} > {output}"


# 3) Alinear con MAFFT
rule alinear:
    input:
        "resultados/16S_todos.fasta"
    output:
        "resultados/16S.aln.fasta"
    log:
        "logs/mafft.log"
    threads: 4
    conda:
        "envs/arboles.yml"
    shell:
        "mafft --auto --thread {threads} {input} > {output} 2> {log}"


# 4) Recortar con trimAl
rule recortar:
    input:
        "resultados/16S.aln.fasta"
    output:
        "resultados/16S.trim.fasta"
    log:
        "logs/trimal.log"
    params:
        opciones = config["trimal"]
    conda:
        "envs/arboles.yml"
    shell:
        "trimal {params.opciones} -in {input} -out {output} > {log} 2>&1"


# 5) Árbol con IQ-TREE
rule arbol:
    input:
        "resultados/16S.trim.fasta"
    output:
        "resultados/arbol_16S.treefile"
    log:
        "logs/iqtree.log"
    threads: 4
    params:
        programa = config["iqtree"],
        modelo = config["modelo"],
        bootstrap = config["bootstrap"],
        externo = config["grupo_externo"]
    conda:
        "envs/arboles.yml"
    shell:
        "{params.programa} -s {input} -m {params.modelo} -B {params.bootstrap} "
        "-o {params.externo} -T {threads} --prefix resultados/arbol_16S -redo > {log} 2>&1"
```

Qué hace cada parte:
- **`glob_wildcards`** busca todos los archivos `.db` en la carpeta de las bases de datos y guarda sus nombres en `GENOMAS`. Si agregan una base de datos a esa carpeta, entra sola al análisis.
- **`{genoma}` es un comodín** (*wildcard*). Cuando Snakemake necesita `16S/Vc_LB3.fasta`, `{genoma}` vale `Vc_LB3` y lo reemplaza en todos los nombres de archivo de la regla. Así, **una regla escrita una vez se convierte en 11 trabajos**, uno por genoma.
- **`extraer_16S`:**
  - `anvi-get-sequences-for-hmm-hits` saca de la base de datos el 16S bacteriano (`--gene-names 16S_rRNA_bac`).
  - `--return-best-hit` se queda con una sola copia, la del mejor hit. Los *Vibrio* tienen muchas copias del 16S.
  - `--defline-format "{wildcards.genoma}"` pone el nombre del genoma como encabezado de la secuencia, para que el árbol muestre los nombres de los genomas.
- **`expand("16S/{genoma}.fasta", genoma=GENOMAS)`** arma la lista con el 16S de los 11 genomas. Esta es la parte donde se juntan los resultados: la regla `juntar` necesita los 11 archivos, así que **Snakemake espera a que estén todos** antes de correrla.
- **`conda: "anvio-9"`:** cuando en lugar de un archivo `.yml` se pone el nombre de un ambiente que ya existe, Snakemake usa ese ambiente.
- **`rule all`** no corre ningún comando: solo dice qué archivo queremos al final. Snakemake siempre empieza por la primera regla del archivo.
- **`shell` con `"""`** permite escribir un comando en varias líneas.
- **`log`:** lo que imprime cada programa queda en la carpeta `logs`. Si algo falla, ahí buscan el error.
- **`-redo`:** le dice a IQ-TREE que sobrescriba los resultados anteriores. Sin esto, IQ-TREE se detiene si la regla se vuelve a correr.

**Ojo con los espacios:** el Snakefile se escribe en el estilo de Python, así que la sangría (los espacios al inicio de cada línea) importa. Si copian y pegan el bloque completo, no deberían tener problemas.

# 7. Correr el flujo de trabajo
Primero hagan una **prueba en seco** (*dry run*) con `-n`: Snakemake les muestra qué haría, sin correr nada.

```bash
snakemake -n
```
Al final aparece una tabla con cuántos trabajos hay de cada regla: 11 de `extraer_16S` y uno de cada una de las demás. Si en lugar de 11 aparecen 0, revisen la ruta `carpeta_dbs` de `config.yaml`.

Ahora corran el flujo de verdad:
- `--use-conda`: usa los ambientes de conda en cada regla.
- `--cores 4`: el número de núcleos que Snakemake puede usar **en total**. Como `extraer_16S` usa 1 núcleo, Snakemake puede sacar el 16S de 4 genomas al mismo tiempo. Ajústenlo a su computadora (el comando `nproc` les dice cuántos tiene).

```bash
snakemake --use-conda --cores 4
```
La primera vez tarda más, porque Snakemake crea el ambiente de `envs/arboles.yml` (lo guarda en la carpeta oculta `.snakemake/` y lo reutiliza las siguientes veces). Mientras corre, fíjense en los mensajes: van a ver varios trabajos de `extraer_16S` empezando antes de que terminen los anteriores.

Revisen los resultados:

```bash
ls 16S
grep ">" resultados/16S_todos.fasta
ls resultados
```
En `16S_todos.fasta` debe haber 11 secuencias, una por genoma, con el nombre del genoma como encabezado.

Vuelvan a correr el mismo comando:

```bash
snakemake --use-conda --cores 4
```
Snakemake responde `Nothing to be done`: todos los archivos ya existen y están al día.

# 8. Ver el flujo de trabajo
Snakemake puede dibujar los trabajos y cómo se conectan (el **DAG**):

```bash
snakemake --dag | dot -Tpng > flujo_trabajos.png
snakemake --rulegraph | dot -Tpng > flujo_reglas.png
```
- `--dag` dibuja cada trabajo: van a ver 11 ramas (una por genoma) que se juntan en `juntar`.
- `--rulegraph` dibuja solo las reglas, sin repetirlas por genoma.

En WSL encuentran las imágenes en el explorador de Windows en una ruta como `\\wsl.localhost\Ubuntu\home\SU_USUARIO\snakemake_16S\`.

# 9. Por qué vale la pena: tres pruebas
**1. Borrar un resultado intermedio.** Borren el 16S de un genoma:

```bash
rm 16S/Vh_VH2.fasta
snakemake -n
```
Snakemake solo vuelve a sacar el 16S de ese genoma, y rehace `juntar` y lo que viene después. Los otros 10 no se tocan.

**2. Cambiar una base de datos.** Si una base de datos cambia (por ejemplo, porque volvieron a correr `anvi-run-hmms`), Snakemake se da cuenta porque el archivo es más nuevo que su resultado. Simúlenlo con `touch`, que actualiza la fecha de un archivo sin cambiar su contenido:

```bash
touch ../pangenomica/CONTIGS-DBs-FILO/Vc_LB3.db
snakemake -n
```

**3. Cambiar una opción.** Cambien `bootstrap: 1000` por `bootstrap: 2000` en `config.yaml`. Luego:

```bash
snakemake -n
```
Snakemake se da cuenta de que cambió una opción de la regla `arbol` y solo repite esa regla.

Cuando terminen las pruebas, corran el flujo completo otra vez:

```bash
snakemake --use-conda --cores 4
```

# 10. Visualicen el árbol en [iTOL](https://itol.embl.de)
El árbol queda en `resultados/arbol_16S.treefile`, y en `resultados/arbol_16S.iqtree` pueden ver qué modelo eligió IQ-TREE. Pueden arrastrar sobre el árbol el archivo `itol_especies.txt` de la práctica de filogenómica para colorear las especies.

Para discutir:
- ¿Se separan *V. harveyi* y *V. campbellii* en el árbol del 16S? ¿Con qué soporte?
- Compárenlo con el árbol de genes de copia única (`arbol_scg.treefile`) de la práctica de [filogenómica]({{ "/Filogenomica-en-Anvio/" | relative_url }}). ¿Cuál resuelve mejor a estas dos especies? ¿Por qué?
- Los *Vibrio* tienen muchas copias del 16S. Vean cuántas tiene un genoma, sacando todas las copias en lugar de solo la mejor:

```bash
conda activate anvio-9
anvi-get-sequences-for-hmm-hits -c ../pangenomica/CONTIGS-DBs-FILO/Vh_VH2.db \
                                --hmm-sources Ribosomal_RNA_16S \
                                --gene-names 16S_rRNA_bac \
                                -o Vh_VH2_copias_16S.fasta
grep -c ">" Vh_VH2_copias_16S.fasta
conda activate snakemake
```
¿Qué problema puede traer usar solo una copia?

# Retos
1. Agreguen una regla que, para cada genoma, cuente cuántas copias del 16S tiene (con el comando de arriba), y otra que junte los conteos en una sola tabla. Es el mismo esquema: trabajos independientes que luego se juntan.
2. Cambien el flujo para usar una proteína ribosomal en lugar del 16S, por ejemplo `--hmm-sources Bacteria_71 --gene-names Ribosomal_L3 --get-aa-sequences`. Pongan la fuente y el nombre del gen en `config.yaml`, para poder cambiar de gen sin tocar el Snakefile. Con `anvi-get-sequences-for-hmm-hits -c ../pangenomica/CONTIGS-DBs-FILO/Vc_LB3.db --hmm-sources Bacteria_71 --list-available-gene-names` pueden ver qué genes hay. ¿Se parece el árbol de una sola proteína al del 16S?

## ¡Hasta aquí la clase! Muchas gracias
