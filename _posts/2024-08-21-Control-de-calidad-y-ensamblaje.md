---
title: "Control de calidad y ensamblaje"
emoji: "🧬"
tags: [ensamblaje, calidad]
description: "Control de calidad de lecturas y ensamblaje de genomas bacterianos."
---

En esta práctica vamos a procesar **5 genomas bacterianos** secuenciados con Illumina (reads pareados): evaluaremos la calidad de los reads, los limpiaremos, ensamblaremos cada genoma, revisaremos la calidad del ensamblaje y lo anotaremos.

Todos los pasos se hacen con un **loop** `for`, que repite el mismo comando para cada muestra. Así, el mismo código sirve para 5 genomas o para 500.

Las carpetas quedarán así:

```bash
clase/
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

# 0. Acceder al cluster
Accedan con sus credenciales 
Si no les sale (base) en el nombre prueben ejecutando el siguiente comando:

```bash
source ~/bin/conda/etc/profile.d/conda.sh
conda activate
```
Sino, hagan lo siguiente 

```bash
conda init bash
```

Después salgan y vuelvan a loguear.
Luego intente correr 

```bash
conda activate
```
Luego ejecuten el siguiente comando

```bash
srun -n1 -c5 -p shared --account=c6temp02 --reservation=c6temp02-2 --qos=sm --time=10:00:00 --pty /bin/bash -l
```

# 1. Crear los ambientes
Creamos un ambiente de conda por programa. Esto solo se hace una vez.

```bash
conda create -n fastqc   -c conda-forge -c bioconda fastqc multiqc -y
conda create -n fastp    -c conda-forge -c bioconda fastp -y
conda create -n spades   -c conda-forge -c bioconda spades -y
conda create -n quast    -c conda-forge -c bioconda quast -y
conda create -n checkm2  -c conda-forge -c bioconda checkm2 -y
conda create -n bakta    -c conda-forge -c bioconda bakta -y
conda create -n amrfinder -c conda-forge -c bioconda ncbi-amrfinderplus -y
# gdown sirve para descargar carpetas de Google Drive
pip install gdown
```

## Para MAC
En MAC con procesador M1/M2/M3 (Apple Silicon) muchos programas de bioconda no existen para ese procesador. Agreguen `CONDA_SUBDIR=osx-64` antes de cada comando de creación, por ejemplo:

```bash
CONDA_SUBDIR=osx-64 conda create -n fastqc -c conda-forge -c bioconda fastqc multiqc -y
```

Si su MAC tiene procesador Intel, usen los mismos comandos de arriba sin cambios.

# 2. Descargar las bases de datos (NO LO CORRAN)
Esto puede tardar un rato. Todas quedarán en la carpeta `~/databases`.

```bash
mkdir -p ~/databases
# CheckM2
conda activate checkm2
checkm2 database --download --path ~/databases
conda deactivate
# Bakta (versión light)
conda activate bakta
bakta_db download --output ~/databases/bakta_db --type light
conda deactivate
# AMRFinderPlus
conda activate amrfinder
amrfinder -u
conda deactivate
```

# 3. Descargar los datos

```bash
# Creen la carpeta clase, donde ejecutaremos todo, y entren en ella
mkdir -p ~/clase
cd ~/clase
# Descarguen los reads de Google Drive
gdown --folder "https://drive.google.com/drive/folders/1X9q3HVAtjcBvugk99WMOOgy083ZLeoJm?usp=sharing" -O 01.Data
# Cada genoma viene en su propia subcarpeta; movemos todos los reads a 01.Data
mv 01.Data/*/*.fastq.gz 01.Data/
ls 01.Data
```
Si tienen problemas con gdown, descárguenlos manualmente de [Google Drive](https://drive.google.com/drive/folders/1X9q3HVAtjcBvugk99WMOOgy083ZLeoJm?usp=sharing) y pónganlos en `~/clase/01.Data`.

> **Importante:** todos los comandos siguientes se ejecutan desde `~/clase`. Si se pierden, escriban `cd ~/clase`.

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
conda activate fastqc
mkdir -p 02.fastqc
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  fastqc 01.Data/${i}_1.fastq.gz 01.Data/${i}_2.fastq.gz --o 02.fastqc
done
multiqc 02.fastqc -o 02.fastqc
conda deactivate
```
Abran el archivo `02.fastqc/multiqc_report.html`. 

# 5. Control de calidad con fastp
- `--detect_adapter_for_pe`: detecta y elimina restos de los adaptadores de secuenciación.
- `-e 30`: descarta los reads cuya calidad **promedio** sea menor a 30.
- `-w 4`: usa 4 hilos de procesador.

```bash
conda activate fastp
mkdir -p 03.fastp
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  fastp -i 01.Data/${i}_1.fastq.gz -I 01.Data/${i}_2.fastq.gz \
        -o 03.fastp/${i}_1.fq.gz -O 03.fastp/${i}_2.fq.gz \
        -h 03.fastp/${i}.html -j 03.fastp/${i}.json \
        --detect_adapter_for_pe -e 30 -w 4
done
conda deactivate
```
Revisen los reads nuevos con `ls 03.fastp` y abran los reportes `.html`.

# 6. Ensamblaje de novo con SPAdes
- `--isolate`: modo recomendado para genomas de aislamientos bacterianos.
- `--only-assembler`: no corrige errores en los reads (ya los limpiamos con fastp) y ahorra tiempo.
- `-k 33,55`: solo ensambla con esos dos valores de kmer. 
- `-t 5`: número de hilos. 
- `-m 50`: memoria RAM máxima en GB. D

```bash
conda activate spades
for i in $(ls 01.Data | grep "_1.fastq.gz" | sed 's/_1.fastq.gz//'); do
  spades.py --isolate --only-assembler \
            -1 03.fastp/${i}_1.fq.gz -2 03.fastp/${i}_2.fq.gz \
            -k 33,55 -t 5 -m 50 -o 04.spades/${i}
done
conda deactivate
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
conda activate quast
pip install setuptools
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  quast.py 05.genomas/${i}.fasta -o 06.quast/${i}
done
conda deactivate
```
Revisen el archivo `06.quast/MUESTRA/report.txt` de cada muestra (por ejemplo, con `cat 06.quast/SRR30782601/report.txt`) o abran el `report.html`. Comparen el número de contigs, el N50 y el tamaño total entre los 5 genomas.

Si han llegado hasta acá, estoy muy orgullos :)

# 8. Completitud y contaminación con CheckM2
A CheckM2 le damos la carpeta completa con los 5 genomas, así que no necesita loop: los analiza todos juntos y entrega una sola tabla.

```bash
conda activate checkm2
checkm2 predict --input 05.genomas --output-directory 07.checkm2 -x fasta --threads 5 \
                --database_path /home/bradd.mendoza/databases/CheckM2_database/uniref100.KO.1.dmnd
conda deactivate
cat 07.checkm2/quality_report.tsv
```
Un buen genoma tiene completitud > 95 % y contaminación < 5-10 %.

# 9. Anotación con Bakta

```bash
conda activate bakta
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  bakta --db /home/bradd.mendoza/databases/bakta_db/db-light --output 08.bakta/${i} --prefix ${i} \
        --threads 5 05.genomas/${i}.fasta
done
conda deactivate
```
Cada carpeta `08.bakta/MUESTRA` tiene la anotación en varios formatos (`.gff3`, `.gbff`, `.faa`) y un resumen en `.txt`.

# 10. Genes de resistencia con AMRFinderPlus

```bash
conda activate amrfinder
mkdir -p 09.amrfinder
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  amrfinder -n 05.genomas/${i}.fasta --plus --threads 8 --name ${i} -o 09.amrfinder/${i}.tsv \
  -d /home/bradd.mendoza/databases/amrfinderplus-db/latest
done
conda deactivate
```
Si fueran múltiples genomes y quieren ver todos los resultados en una sola tabla se usaría el siguiente script:
```bash
cat 09.amrfinder/*.tsv | head -1 > 09.amrfinder/todas.tsv
for i in $(ls 05.genomas | sed 's/.fasta//'); do
  tail -n +2 09.amrfinder/${i}.tsv >> 09.amrfinder/todas.tsv
done
cat 09.amrfinder/todas.tsv
```

