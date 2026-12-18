---
title: "Pangenómica"
emoji: "⚭"
permalink: "/Pangenomica/"
tags: [pangenómica, anvio]
description: "Pangenoma de genomas de Vibrio con Anvi'o."
---

En esta práctica vamos a construir el pangenoma de **10 genomas completos de *Vibrio***: 5 de *Vibrio harveyi* y 5 de *Vibrio campbellii*, dos especies cercanas del clado Harveyi, importantes en acuicultura. Usaremos **anvi'o v9** y nos basaremos en los tutoriales de [pangenómica](https://merenlab.org/2016/11/08/pangenomics-v2/) y de [pangenome graphs](https://merenlab.org/tutorials/undatipelagibacter-pangenome-graph/) de anvi'o.

Al final vamos a responder tres preguntas:
1. ¿Qué genes comparten todas las cepas (*core*) y cuáles son exclusivos de cada especie?
2. ¿Qué funciones están enriquecidas en una especie respecto a la otra?
3. ¿Qué vías metabólicas de KEGG están completas en cada genoma?

Las carpetas quedarán así:

```bash
pangenomica/
├── genomas.txt          # lista de genomas (accesión, nombre, especie)
├── GENOMAS/             # un fasta por genoma
├── CONTIGS-DBs/         # una base de datos de anvi'o por genoma
├── PAN/                 # el pangenoma
├── ANI/                 # similitud entre genomas
├── METABOLISMO/         # vías metabólicas de KEGG
└── PAN-SUMMARY/         # resumen final
```

# 1. Instalación de anvi'o v9

## Crear el ambiente

```bash
conda create -y --name anvio-9 python=3.10
conda activate anvio-9
```

## Instalación de dependencias
Este comando puede tardar bastante.

```bash
conda install -y -c conda-forge -c bioconda python=3.10 \
        sqlite=3.46 prodigal idba mcl muscle=3.8.1551 famsa hmmer diamond \
        blast megahit bowtie2 bwa graphviz "samtools>=1.9" \
        trimal iqtree trnascan-se fasttree r-base r-tidyverse \
        r-optparse r-stringi r-magrittr bioconductor-qvalue meme ghostscript \
        nodejs=20.12.2 llvmlite numba
# Programas opcionales: si alguno no se instala, ¡tranquilos!
mamba install -y -c bioconda -c conda-forge fastani vmatch

```
Si conda dice que hay conflictos entre canales (`channel_priority strict`), ejecuten `conda config --set channel_priority flexible` y repitan el comando.

## Descargar e instalar anvi'o

```bash
curl -L https://github.com/merenlab/anvio/releases/download/v9/anvio-9.tar.gz \
        --output anvio-9.tar.gz
pip install anvio-9.tar.gz
```

## Probar la instalación (OPCIONAL)

```bash
anvi-self-test --suite mini --no-interactive
```
Si termina sin errores, ta listo.

# 2. Bases de datos para anotar los genes (no lo deben correr para la clase)
Vamos a anotar los genes con COGs (NCBI) y con KOfams (KEGG). Estas descargas solo se hacen una vez, pero **KEGG pesa varios GB y tarda bastante**
Lo que vamos a hacer es que van a usar los datos que ya descargue antes. 


```bash
conda activate anvio-9
anvi-setup-ncbi-cogs
anvi-setup-kegg-data
```

# 3. Descargar los genomas
Usaremos `ncbi-genome-download`, la misma herramienta del post [Primeros pasos en Unix y Python]({{ "/Primeros-pasos-unix-python/" | relative_url }}), que instalamos en el ambiente `biopython`. Si no hicieron esa práctica, creen el ambiente así:

```bash
conda create -n biopython -c conda-forge biopython -y
conda activate biopython
pip install ncbi-genome-download
conda deactivate
```

Escribimos la lista de genomas en un archivo con tres columnas: la accesión del NCBI, el nombre corto que usaremos y la especie. Los 10 genomas están completos y tienen exactamente dos cromosomas, sin plásmidos.

```bash
conda install -c conda-forge nano
cd tutorial
mkdir pangenomica
cd pangenomica
nano genomas.txt
```
Se abre el editor `nano`. Copien y peguen estas líneas (con clic derecho en la terminal):

```text
GCF_052076115.1 Vh_DSM19623 harveyi
GCF_000770115.1 Vh_ATCC33843 harveyi
GCF_001558435.2 Vh_FDAARGOS107 harveyi
GCF_001262735.2 Vh_VH2 harveyi
GCF_009665315.1 Vh_2011V1164 harveyi
GCF_059683745.1 Vc_BW1 campbellii
GCF_045004315.1 Vc_LB135 campbellii
GCF_002906475.1 Vc_BoB53 campbellii
GCF_045004285.1 Vc_LB198 campbellii
GCF_045004295.1 Vc_LB3 campbellii
```
Para guardar presionen `Ctrl + O` y luego `Enter`; para salir de nano presionen `Ctrl + X`. Revisen que el archivo quedó bien:

```bash
cat genomas.txt
```
Los nombres en anvi'o solo pueden tener letras, números y guiones bajos (`_`), por eso usamos `Vh_` para *V. harveyi* y `Vc_` para *V. campbellii*. `Vh_DSM19623` es la cepa tipo de *V. harveyi*.

Descargamos los genomas. Esta vez no le pedimos un género, sino las accesiones exactas con `--assembly-accessions`:
- `--assembly-accessions accesiones.txt`: un archivo con una accesión por línea (la primera columna de `genomas.txt`).
- `--flat-output`: guarda todos los archivos directamente en la carpeta de salida, sin subcarpetas.
- `--metadata-table`: guarda una tabla con la información de cada genoma (cepa, fecha, nivel de ensamblado, etc.).

```bash
conda activate biopython
# cut -d ' ' -f 1 se queda con la primera columna, usando el espacio como separador
cut -d ' ' -f 1 genomas.txt > accesiones.txt
ncbi-genome-download bacteria \
  --assembly-accessions accesiones.txt \
  --formats fasta \
  --section refseq \
  --flat-output \
  --metadata-table vibrio_metadata.tsv \
  --output-folder vibrio_ncbi/
conda deactivate
ls vibrio_ncbi
```
Si no funciona, use el siguiente comando

```bash
p -r /home/bradd.mendoza/tutorial/pangenomica/vibrio_ncbi/ vibrio_ncbi
```

Cada genoma queda en `vibrio_ncbi/` como `ACCESION_..._genomic.fna.gz`. Los descomprimimos en la carpeta `GENOMAS` con su nombre corto. Para eso usamos un loop `while read`, que lee el archivo `genomas.txt` línea por línea y guarda cada columna en una variable (`acc`, `nombre` y `especie`):

```bash
mkdir -p GENOMAS
while read acc nombre especie; do
  zcat vibrio_ncbi/${acc}_*_genomic.fna.gz > GENOMAS/${nombre}.fa
done < genomas.txt
ls GENOMAS
```

Revisemos que cada genoma tenga dos secuencias (los cromosomas I y II):

```bash
for i in $(ls GENOMAS | sed 's/.fa//'); do
  echo "${i}: $(grep -c '>' GENOMAS/${i}.fa)"
done
```

# 4. Bases de datos de contigs y anotación
Para cada genoma vamos a:
1. Simplificar los nombres de las secuencias para que anvi'o los acepte (`anvi-script-reformat-fasta`).
2. Crear su base de datos de contigs, que identifica los genes (`anvi-gen-contigs-database`).
3. Buscar genes marcadores de copia única y genes ribosomales (`anvi-run-hmms`).
4. Anotar las funciones con COGs (`anvi-run-ncbi-cogs`) y con KOfams de KEGG (`anvi-run-kegg-kofams`).
5. Buscar los ARN de transferencia (`anvi-scan-trnas`).

Este es el paso más largo de la práctica. Deberiamos enviar un slurm para esto! Sin embargo, los vamos a copiar ya hechos

```bash
conda activate anvio-9
mkdir -p CONTIGS-DBs
for i in $(ls GENOMAS | sed 's/.fa//'); do
  anvi-script-reformat-fasta GENOMAS/${i}.fa --simplify-names --prefix ${i} --overwrite-input
  anvi-gen-contigs-database -f GENOMAS/${i}.fa -o CONTIGS-DBs/${i}.db -n ${i} -T 4 
  anvi-run-hmms -c CONTIGS-DBs/${i}.db -T 4 
  anvi-run-ncbi-cogs -c CONTIGS-DBs/${i}.db -T 4 --cog-data-dir /home/bradd.mendoza/databases/COG
  anvi-run-kegg-kofams -c CONTIGS-DBs/${i}.db -T 4 --kegg-data-dir /home/bradd.mendoza/databases/KEGG
  anvi-scan-trnas -c CONTIGS-DBs/${i}.db -T 4
done
```

Mejor los copiamos así:

```bash
cp /home/bradd.mendoza/tutorial/pangenomica/CONTIGS-DBs/ CONTIGS-DBs -r
```

Revisen la información de uno de los genomas:
```bash
anvi-db-info CONTIGS-DBs/Vh_DSM19623.db
```

# 5. Análisis pangenómico
Primero hacemos el archivo `external-genomes.txt`, que le dice a anvi'o el nombre de cada genoma y dónde está su base de datos.

```bash
anvi-script-gen-genomes-file --input-dir CONTIGS-DBs/ \
                             -o external-genomes.txt
cat external-genomes.txt
```

Luego juntamos todos los genomas en una sola base de datos (*genomes storage*) y calculamos el pangenoma.
- `--mcl-inflation 10`: valores más altos separan los genes en grupos más finos. El tutorial recomienda 10 para genomas cercanos.
- `--num-threads 6`: ajústenlo a su computadora.

```bash
anvi-gen-genomes-storage -e external-genomes.txt \
                         -o Vibrio-GENOMES.db
anvi-pan-genome -g Vibrio-GENOMES.db \
                --project-name "Vibrio" \
                --output-dir PAN \
                --mcl-inflation 10 \
                --num-threads 6
```

Ahora le decimos a anvi'o a qué especie pertenece cada genoma. Hacemos el archivo a partir de `genomas.txt`: la primera línea es el encabezado y luego van el nombre y la especie de cada genoma.

```bash
echo -e "item\tespecie" > especies.txt
awk '{print $2"\t"$3}' genomas.txt >> especies.txt
cat especies.txt
anvi-import-misc-data especies.txt \
                      -p PAN/Vibrio-PAN.db \
                      --target-data-table layers
```

## Configurar firefox

Antes de ejecutar el siguiente comando descarguen firefox. Y salgan del servidor (cierren la terminal)




# 6. Visualización del pangenoma

```bash
anvi-display-pan -g Vibrio-GENOMES.db -p PAN/Vibrio-PAN.db -I 0.0.0.0 -P 8080
```
Luego vayan a su navegador de confianza y abran la dirección http://172.16.24.2:8080. Para cerrar la interfaz, vuelvan a la terminal y presionen `Ctrl + C`.

En la interfaz:
1. Ubiquen el *core* (los grupos de genes presentes en los 10 genomas) y los grupos de genes que solo aparecen en una de las dos especies.
2. En la pestaña **Search**, busquen los grupos de genes que aparecen en los 10 genomas, agréguenlos a un bin y llámenlo `Core`.
3. Vayan a la pestaña **Bins** y guarden la colección con el nombre `default`.

# 7. Similitud entre genomas (ANI)
Calculamos el ANI entre todos los pares de genomas y lo guardamos dentro del pangenoma para verlo en la interfaz.

```bash
anvi-compute-genome-similarity --external-genomes external-genomes.txt \
                               --program pyANI \
                               --output-dir ANI \
                               --num-threads 6 \
                               --pan-db PAN/Vibrio-PAN.db
```
Si pyANI da un error relacionado con `matplotlib`, ejecuten `pip install matplotlib==3.5.1` y repitan el comando. Si sigue fallando y tienen instalado fastANI, cambien `--program pyANI` por `--program fastANI`.

Vuelvan a abrir la interfaz con el comando `anvi-display-pan` de arriba. En la pestaña **Layers** podrán agregar los valores de ANI. ¿Qué tan parecidos son los genomas dentro de cada especie? ¿Y entre especies? Recuerden que el límite usual para separar especies es 95 % de ANI.

# 8. Curvas de rarefacción
¿El pangenoma de estas dos especies está "abierto" (cada genoma nuevo trae genes nuevos) o "cerrado"?

```bash
anvi-compute-rarefaction-curves -p PAN/Vibrio-PAN.db \
                                --iterations 100 \
                                -O rarefaccion
ls rarefaccion*
```

# 9. Funciones enriquecidas en cada especie
¿Qué funciones aparecen más en una especie que en la otra? Usamos la columna `especie` que importamos en el paso 5.

```bash
anvi-compute-functional-enrichment-in-pan -p PAN/Vibrio-PAN.db \
                                          -g Vibrio-GENOMES.db \
                                          --category especie \
                                          --annotation-source KOfam \
                                          -o funciones-enriquecidas.txt
head funciones-enriquecidas.txt
```
Con `--list-annotation-sources` pueden ver qué otras anotaciones tienen los genomas (por ejemplo, las de COG) y repetir el análisis con ellas.

Si el comando falla con un error de R, instalen los paquetes que faltan y repitan:

```bash
Rscript -e 'install.packages(c("stringi", "tidyverse", "magrittr", "optparse"), repos="https://cloud.r-project.org")'
Rscript -e 'if (!requireNamespace("BiocManager", quietly=TRUE)) install.packages("BiocManager", repos="https://cloud.r-project.org"); BiocManager::install("qvalue")'
```

# 10. Completitud de vías metabólicas de KEGG
anvi'o usa las anotaciones de KOfam para calcular qué tan completo está cada **módulo** de KEGG (una vía metabólica corta) en cada genoma. Un módulo se considera presente cuando su completitud es de al menos 75 %.

```bash
mkdir -p METABOLISMO
# Tabla larga: cada módulo en cada genoma
anvi-estimate-metabolism -e external-genomes.txt \
                         -O METABOLISMO/vibrio --kegg-data-dir /home/bradd.mendoza/databases/KEGG/
# Matrices de completitud: filas = módulos, columnas = genomas
anvi-estimate-metabolism -e external-genomes.txt \
                         -O METABOLISMO/vibrio \
                         --matrix-format --kegg-data-dir /home/bradd.mendoza/databases/KEGG/
ls METABOLISMO
```
Pueden abrir las matrices en Excel o en R para comparar los 10 genomas.

## Vías enriquecidas en cada especie
Para comparar las especies, anvi'o necesita un archivo que diga a qué grupo pertenece cada genoma:

```bash
echo -e "sample\tgroup" > grupos.txt
awk '{print $2"\t"$3}' genomas.txt >> grupos.txt
anvi-compute-metabolic-enrichment -M METABOLISMO/vibrio_modules.txt \
                                  -G grupos.txt \
                                  -o METABOLISMO/modulos-enriquecidos.txt 
head METABOLISMO/modulos-enriquecidos.txt
```
¿Hay vías completas en una especie e incompletas en la otra?

# 11. Resumen 
Estos comandos usan la colección `default` que guardaron en la interfaz (paso 6).

```bash
# Tabla resumen con todos los grupos de genes y sus funciones
anvi-summarize -p PAN/Vibrio-PAN.db \
               -g Vibrio-GENOMES.db \
               -C default \
               -o PAN-SUMMARY
```
Abran el archivo `PAN-SUMMARY/index.html` en su navegador. En WSL lo encuentran en el explorador de Windows en una ruta como `\\wsl.localhost\Ubuntu\home\SU_USUARIO\pangenomica\PAN-SUMMARY\`. La tabla más útil es `PAN-SUMMARY/Vibrio_gene_clusters_summary.txt.gz`.
