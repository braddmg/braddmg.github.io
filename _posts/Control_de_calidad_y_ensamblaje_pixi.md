---
title: "Control de calidad y ensamblaje con Pixi"
emoji: "📦"
tags: [ensamblaje, calidad, pixi]
description: "Control de calidad de lecturas y ensamblaje de genomas bacterianos usando Pixi para instalar los programas."
---

En esta práctica vamos a procesar **5 genomas bacterianos** secuenciados con Illumina (reads pareados): evaluaremos la calidad de los reads, los limpiaremos, ensamblaremos cada genoma, revisaremos la calidad del ensamblaje y lo anotaremos.

Para instalar los programas usaremos **Pixi** en lugar de Conda. Pixi usa los mismos canales (conda-forge y bioconda), pero es mucho más rápido, no necesita Miniconda y guarda todos los programas **dentro de la carpeta del proyecto**. La lista de programas queda escrita en el archivo `pixi.toml` y sus versiones exactas en `pixi.lock`, así cualquier persona puede recrear el mismo ambiente con un solo comando.

Todos los pasos se hacen con un **loop** `for`, que repite el mismo comando para cada muestra. Así, el mismo código sirve para 5 genomas o para 500.

Las carpetas quedarán así:

```bash
clase/
├── pixi.toml      # lista de programas (la crea pixi)
├── pixi.lock      # versiones exactas (la crea pixi)
├── .pixi/         # programas instalados (carpeta oculta)
├── 01.Data        # reads crudos
├── 02.fastqc      # calidad de los reads crudos
├── 03.fastp       # reads limpios
├── 04.spades      # ensamblajes
├── 05.genomas     # un fasta por genoma
├── 06.quast       # métricas del ensamblaje
├── 07.checkm2     # completitud y contaminación
├── 08.bakta       # anotación
└── 09.amrfinder   # genes de resistencia
```

# 0. Acceder al cluster e instalar Pixi
Accedan con sus credenciales e instalen Pixi (solo se hace una vez):

```bash
curl -fsSL https://pixi.sh/install.sh | sh
# Recargar la terminal para que reconozca el comando pixi
source ~/.bashrc
# Comprobar la instalación
pixi --version
```
Si el comando `pixi` no se reconoce, salgan y vuelvan a loguear.

Luego ejecuten el siguiente comando:

```bash
srun -n1 -c5 -p shared --account=c6temp02 --reservation=c6temp02-2 --qos=sm --time=10:00:00 --pty /bin/bash -l
```

# 1. Crear el proyecto y los ambientes
En Pixi no se crean ambientes con nombre como en Conda: se crea un **proyecto** (una carpeta) y los ambientes viven dentro de ella. Nuestro proyecto será la carpeta `clase`, donde haremos toda la práctica.

```bash
# Crear el proyecto con los canales conda-forge y bioconda, y entrar en él
pixi init ~/clase -c conda-forge -c bioconda
cd ~/clase
```

## Para MAC
En MAC con procesador M1/M2/M3/M4 (Apple Silicon) muchos programas de bioconda no existen para ese procesador. Antes de instalar los programas, cambien la plataforma del proyecto a la versión Intel (`osx-64`), que funciona mediante Rosetta:

```bash
softwareupdate --install-rosetta --agree-to-license
pixi workspace platform add osx-64
pixi workspace platform remove osx-arm64
```

Si su MAC tiene procesador Intel, usen los comandos de abajo sin cambios.

## Instalar los programas
Igual que con Conda, usaremos un ambiente por programa para evitar conflictos entre ellos. En Pixi esto se hace en dos pasos: `pixi add --feature` agrega el programa a un grupo con nombre, y `pixi workspace environment add` crea el ambiente a partir de ese grupo.

```bash
# gdown (para descargar de Google Drive) va en el ambiente principal
pixi add gdown
# Un ambiente por programa
pixi add --feature fastqc fastqc multiqc
pixi workspace environment add fastqc --feature fastqc
pixi add --feature fastp fastp
pixi workspace environment add fastp --feature fastp
pixi add --feature spades spades
pixi workspace environment add spades --feature spades
pixi add --feature quast quast setuptools
pixi workspace environment add quast --feature quast
pixi add --feature checkm2 checkm2
pixi workspace environment add checkm2 --feature checkm2
pixi add --feature bakta bakta
pixi workspace environment add bakta --feature bakta
pixi add --feature amrfinder ncbi-amrfinderplus
pixi workspace environment add amrfinder --feature amrfinder
# Instalar todos los ambientes
pixi install --all
```
Revisen el archivo `pixi.toml` con `cat pixi.toml`: ahí quedó anotado cada programa y su ambiente.

## ¿Cómo se usan los programas?
No hace falta activar nada. Se antepone `pixi run -e AMBIENTE` al comando:

```bash
pixi run -e fastp fastp --version
pixi run -e spades spades.py --version
```

También pueden entrar a un ambiente, igual que con `conda activate`, y salir con `exit` (equivalente a `conda deactivate`):

```bash
pixi shell -e fastp
fastp --version
exit
```

> **Importante:** `pixi` busca el archivo `pixi.toml` en la carpeta donde están, así que todos los comandos se ejecutan desde `~/clase`. Si se pierden, escriban `cd ~/clase`.

# 2. Descargar las bases de datos (NO LO CORRAN)
Esto puede tardar un rato. Todas quedarán en la carpeta `~/databases`.

```bash
mkdir -p ~/databases
# CheckM2
pixi run -e checkm2 checkm2 database --download --path ~/databases
# Bakta (versión light)
pixi run -e bakta bakta_db download --output ~/databases/bakta_db --type light
# AMRFinderPlus
pixi run -e amrfinder amrfinder -u
```

# 3. Descargar los datos

```bash
cd ~/clase
# Descarguen los reads de Google Drive
pixi run gdown --folder "https://drive.google.com/drive/folders/1X9q3HVAtjcBvugk99WMOOgy083ZLeoJm?usp=sharing" -O 01.Data
# Cada genoma viene en su propia subcarpeta; movemos todos los reads a 01.Data
mv 01.Data/*/*.fastq.gz 01.Data/
ls 01.Data
```
Si tienen problemas con gdown, descárguenlos manualmente de [Google Drive](https://drive.google.com/drive/folders/1X9q3HVAtjcBvugk99WMOOgy083ZLeoJm?usp=sharing) y pónganlos en `~/clase/01.Data`.

## ¿Cómo funciona el loop?
Primero sacamos el nombre de cada muestra a partir de sus reads `_1`:

```bash
ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'
```
- `ls 01.Data` muestra todos los archivos de la carpeta.
- `grep "_1.fastq.gz"` se queda solo con los reads `_1` (uno por muestra).
- `sed 's/_1.fastq.gz//'` le quita esa terminación y deja solo el nombre de la muestra.

Deben ver estos 5 nombres:
```bash
SRR30782601
SRR30782604
SRR30782608
SRR30782611
SRR30782616
```

# 4. Evaluación de la calidad de los reads con FastQC (OPCIONAL)
FastQC evalúa la calidad de las secuencias. Al final, MultiQC junta los reportes de todas las muestras en uno solo.

```bash
mkdir -p 02.fastqc
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  pixi run -e fastqc fastqc 01.Data/${i}_1.fastq.gz 01.Data/${i}_2.fastq.gz --o 02.fastqc
done
pixi run -e fastqc multiqc 02.fastqc -o 02.fastqc
```
Abran el archivo `02.fastqc/multiqc_report.html`.

# 5. Control de calidad con fastp
- `--detect_adapter_for_pe`: detecta y elimina restos de los adaptadores de secuenciación.
- `-e 30`: descarta los reads cuya calidad **promedio** sea menor a 30.
- `-w 4`: usa 4 hilos de procesador.

```bash
mkdir -p 03.fastp
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  pixi run -e fastp fastp -i 01.Data/${i}_1.fastq.gz -I 01.Data/${i}_2.fastq.gz \
        -o 03.fastp/${i}_1.fq.gz -O 03.fastp/${i}_2.fq.gz \
        -h 03.fastp/${i}.html -j 03.fastp/${i}.json \
        --detect_adapter_for_pe -e 30 -w 4
done
```
Revisen los reads nuevos con `ls 03.fastp` y abran los reportes `.html`.

# 6. Ensamblaje de novo con SPAdes
- `--isolate`: modo recomendado para genomas de aislamientos bacterianos.
- `--only-assembler`: no corrige errores en los reads (ya los limpiamos con fastp) y ahorra tiempo.
- `-k 33,55`: solo ensambla con esos dos valores de kmer.
- `-t 5`: número de hilos.
- `-m 50`: memoria RAM máxima en GB.

```bash
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  pixi run -e spades spades.py --isolate --only-assembler \
            -1 03.fastp/${i}_1.fq.gz -2 03.fastp/${i}_2.fq.gz \
            -k 33,55 -t 5 -m 50 -o 04.spades/${i}
done
```

Cada ensamblaje queda en `04.spades/MUESTRA/contigs.fasta`. Copiamos todos a una sola carpeta y les ponemos el nombre de su muestra:

```bash
mkdir -p 05.genomas
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  cp 04.spades/${i}/contigs.fasta 05.genomas/${i}.fasta
done
ls 05.genomas
```

# 7. Métricas del ensamblaje con QUAST
De aquí en adelante trabajamos con los genomas, así que el loop toma los nombres de la carpeta `05.genomas`: `ls 05.genomas | sed 's/.fasta//'` le quita la extensión `.fasta` a cada archivo.

```bash
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  pixi run -e quast quast.py 05.genomas/${i}.fasta -o 06.quast/${i}
done
```
Revisen el archivo `06.quast/MUESTRA/report.txt` de cada muestra (por ejemplo, con `cat 06.quast/SRR30782601/report.txt`) o abran el `report.html`. Comparen el número de contigs, el N50 y el tamaño total entre los 5 genomas.

Si han llegado hasta acá, estoy muy orgulloso :)

# 8. Completitud y contaminación con CheckM2
A CheckM2 le damos la carpeta completa con los 5 genomas, así que no necesita loop: los analiza todos juntos y entrega una sola tabla.

```bash
pixi run -e checkm2 checkm2 predict --input 05.genomas --output-directory 07.checkm2 -x fasta --threads 5 \
                --database_path /home/bradd.mendoza/databases/CheckM2_database/uniref100.KO.1.dmnd
cat 07.checkm2/quality_report.tsv
```
Un buen genoma tiene completitud > 95 % y contaminación < 5-10 %.

# 9. Anotación con Bakta

```bash
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  pixi run -e bakta bakta --db /home/bradd.mendoza/databases/bakta_db/db-light --output 08.bakta/${i} --prefix ${i} \
        --threads 5 05.genomas/${i}.fasta
done
```
Cada carpeta `08.bakta/MUESTRA` tiene la anotación en varios formatos (`.gff3`, `.gbff`, `.faa`) y un resumen en `.txt`.

# 10. Genes de resistencia con AMRFinderPlus

```bash
mkdir -p 09.amrfinder
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  pixi run -e amrfinder amrfinder -n 05.genomas/${i}.fasta --plus --threads 8 --name ${i} -o 09.amrfinder/${i}.tsv \
  -d /home/bradd.mendoza/databases/amrfinderplus-db/latest
done
```
Si fueran múltiples genomas y quieren ver todos los resultados en una sola tabla se usaría el siguiente script:
```bash
cat 09.amrfinder/*.tsv | head -1 > 09.amrfinder/todas.tsv
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  tail -n +2 09.amrfinder/${i}.tsv >> 09.amrfinder/todas.tsv
done
cat 09.amrfinder/todas.tsv
```

# 11. Recrear el ambiente en otra computadora (EXTRA)
Para repetir la práctica en otra computadora solo necesitan copiar `pixi.toml` y `pixi.lock` (no la carpeta `.pixi/`, que se regenera sola):

```bash
mkdir -p ~/clase
cd ~/clase
# copien aquí pixi.toml y pixi.lock, luego:
pixi install --all
```
Esto instala exactamente las mismas versiones de todos los programas.

## Comandos útiles
```bash
pixi list -e spades     # programas instalados en un ambiente
pixi info               # ambientes del proyecto
pixi clean              # borrar los programas instalados (.pixi/) para liberar espacio
```
