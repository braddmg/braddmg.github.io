---
published: false
title: "Filogenómica y árbol del gen nodC en un HPC"
emoji: "🖥️"
tags: [filogenómica, hpc]
description: "Filogenómica y árbol del gen nodC en un clúster HPC."
---

En esta práctica vamos a trabajar en un **HPC** con 10 genomas de rizobios y bacterias relacionadas. Vamos a:
1. Descargar los genomas del NCBI.
2. Construir las bases de datos de anvi'o y un pangenoma.
3. Buscar el gen ***nodC*** en cada genoma y hacer un árbol solo con ese gen.
4. Hacer un árbol con los genes del ***core*** (los genes compartidos por los genomas).
5. Calcular el **ANI** entre todos los genomas.

*nodC* codifica una enzima necesaria para producir los factores Nod, las señales que los rizobios usan para iniciar la simbiosis con las leguminosas. Normalmente está en un plásmido simbiótico, y los plásmidos pueden pasar de una bacteria a otra. Por eso, al final vamos a comparar el árbol de *nodC* con el árbol del *core*: ¿cuentan la misma historia?

En el HPC los programas se cargan como **módulos** con `module load`. Pueden ver los módulos disponibles con `module avail`.

# 1. Carpeta de trabajo y descarga de los genomas
Creen la carpeta de trabajo y copien ahí el archivo con las secuencias de NodC de UniProt (lo usaremos en el paso 3):

```bash
mkdir -p ~/Taller_GenBac
cd ~/Taller_GenBac
cp /home/bradd.mendoza/Taller_GenBac/nodC_uniprot.faa .
```

Ahora hagan la lista de genomas con nano:

```bash
nano genomas.txt
```
Copien y peguen estas líneas, guarden con `Ctrl + O` y `Enter`, y salgan con `Ctrl + X`:

```text
GCF_003240565.2 A_tumorigenes_1078
GCF_007000325.2 A_rhododendri_rho62
GCF_003240585.1 A_tubonensis_CCBAU85046
GCF_000330885.1 R_tropici_CIAT899
GCF_003627755.1 M_jaguaris_CCGE525
GCF_030272695.1 M_calliandrae_CCGE524
GCF_005862305.2 R_indicum_JKLM12A2
GCF_000092045.1 R_etli_CFN42
GCF_017352135.1 R_lentis_BLR27
GCF_037023865.1 E_meliloti_MABNR56
```
La primera columna es el número de acceso del NCBI y la segunda el nombre que le vamos a dar a cada genoma. Los genomas son de los géneros *Rhizobium* (R), *Arminella* (A) y *Martinezella* (M). Los dos últimos son géneros nuevos que se separaron de *Rhizobium*. *Ensifer meliloti* (E) es de otro género de la misma familia y nos va a servir como **grupo externo**.

Descargamos los genomas con `ncbi-genome-download`, igual que en la práctica de [primeros pasos en Unix]({{ "/Primeros-pasos-unix-python/" | relative_url }}), y los guardamos en la carpeta `Genomes` con el nombre de la segunda columna:

```bash
conda activate biopython
# cut -d ' ' -f 1 se queda con la primera columna, usando el espacio como separador
cut -d ' ' -f 1 genomas.txt > accesiones.txt
ncbi-genome-download bacteria \
  --assembly-accessions accesiones.txt \
  --formats fasta \
  --section refseq \
  --flat-output \
  --output-folder genomas_ncbi/
conda deactivate
mkdir -p Genomes
while read acc nombre; do
  zcat genomas_ncbi/${acc}_*_genomic.fna.gz > Genomes/${nombre}.fasta
done < genomas.txt
ls Genomes
```

Si tienen genomas propios (por ejemplo, los que ensamblaron en la práctica de [control de calidad y ensamblaje]({{ "/Control-de-calidad-y-ensamblaje/" | relative_url }})), cópienlos a `Genomes` con la extensión `.fasta`:

```bash
cp *.fasta Genomes
```

# 2. Bases de datos de anvi'o y pangenoma
Para cada genoma:
- `anvi-script-reformat-fasta`: simplifica los nombres de los contigs y elimina los menores de 1000 pb (`-l 1000`).
- `anvi-gen-contigs-database`: crea la base de datos del genoma y predice sus genes.
- `anvi-run-hmms`: busca los genes marcadores de copia única.

Después se hace el archivo `external-genomes.txt` (nombre y ruta de cada base de datos), el *genomes storage* y el pangenoma. Lo que imprime cada programa se guarda en la carpeta `logs`.

```bash
module load miniconda/anvio-8.0
module load mcl/14.137
module load muscle/3.8.31

cd ~/Taller_GenBac/Genomes/

### 1) Variables generales

THREADS=32
mcl_inflation=2.0

mkdir -p ../logs

### 2) Proceso que prepara cada ensamblaje

for f in *.fasta; do
    sample="${f%.fasta}"
    anvi-script-reformat-fasta "$f" -o "$sample.fa" -l 1000 --simplify-names --seq-type NT  \
        >> ../logs/reformat.log 2>&1

    anvi-gen-contigs-database   -f "$sample.fa" -o "$sample.db"                         \
        >> ../logs/database.log 2>&1

    anvi-run-hmms               -c "$sample.db" -T "$THREADS"                           \
        >> ../logs/hmms.log 2>&1
done

### 3) Genera external-genomes.txt

printf "name\tcontigs_db_path\n" > external-genomes.txt

for db in *.db; do
    sample="${db%.db}"
    sample=$(echo "$sample" | sed 's/[ .,-]/_/g')
    printf "%s\t%s\n" "$sample" "$db" >> external-genomes.txt
done

### 4) Genera genomes storage

anvi-gen-genomes-storage \
    -e external-genomes.txt \
    -o Filo-GENOMES.db \
    >> ../logs/storage.log 2>&1

### 5) Genera el pangenoma

mkdir -p Filo

echo "MCL inflation: $mcl_inflation"
echo "Threads: $THREADS"
which mcl

anvi-pan-genome \
    -g Filo-GENOMES.db \
    --project-name Filo \
    --num-threads "$THREADS" \
    --mcl-inflation "$mcl_inflation" \
    --I-know-this-is-not-a-good-idea \
    >> ../logs/pangenome.log 2>&1
```

- `"${f%.fasta}"` le quita la extensión `.fasta` al nombre del archivo: `R_etli_CFN42.fasta` queda como `R_etli_CFN42`.
- `--mcl-inflation 2.0`: controla qué tan finos son los grupos de genes (*gene clusters*). Con valores bajos se forman grupos más grandes, lo que conviene cuando los genomas son de especies y géneros distintos, como aquí.

Revisen los resultados:

```bash
cat external-genomes.txt
ls Filo
tail ../logs/pangenome.log
```

# 3. Árbol del gen nodC
Para encontrar *nodC* en nuestros genomas vamos a construir un **modelo HMM** a partir de las secuencias de NodC de UniProt, y luego buscar con ese modelo en las proteínas de cada genoma. Los pasos son:
0. **Limpiar** las secuencias de UniProt: el `awk` elimina las secuencias que tienen letras de aminoácidos ambiguos o raros (B, J, O, U, X, Z).
1. **Alinear** con MAFFT, **recortar** con trimAl y **construir el HMM** con `hmmbuild`.
2. **Sacar las proteínas** de cada base de datos de anvi'o con `anvi-get-sequences-for-gene-calls`.
3. Crear las carpetas para los resultados.
4. **Buscar *nodC*** en cada genoma con `hmmsearch` y quedarse con el mejor hit (el de mayor *score*, columna 6 de la tabla), que se extrae con `seqkit`.
5. Hacer un **resumen** de cuántas secuencias se encontraron por genoma.
6. **Juntar** los *nodC* de todos los genomas en un archivo, con el nombre del genoma como encabezado.
7. **Alinear y recortar**.
8. Hacer el **árbol** con IQ-TREE.
9. **Mover** los archivos: las bases de datos y el pangenoma a `Anvio`, y los resultados de *nodC* a `nodc`.

```bash
#### 0) Modulos a usar

module load miniconda/anvio-8.0
module load mafft/7.397
module load miniconda/trimal
module load miniconda/iqtree
module load seqkit/0.7.1


#### 0) Definicion de variables

THREADS=8
cd ~/Taller_GenBac/Genomes/


#### 0) Limpiar el UNiprot de caracteres no permtidos por anvio

awk '
/^>/{
    if(seq!=""){
        if(seq !~ /[BJOUXZ]/)
            print header"\n"seq
    }
    header=$0
    seq=""
    next
}
{
    seq=seq$0
}
END{
    if(seq !~ /[BJOUXZ]/)
        print header"\n"seq
}
' ../nodC_uniprot.faa > nodC_clean.faa

echo "Limpiar el UNiprot completado"


### 1) Contruccion de HMM nodC

echo "Construyendo HMM nodC..."

#Alineamientos
mafft --auto nodC_clean.faa > nodC_aln.faa

#Recorte de alineamientos
trimal -in nodC_aln.faa \
       -out nodC_aln_trim.faa \
       -automated1

hmmbuild nodC.hmm nodC_aln_trim.faa #modelo probabilístico a partir del alineamiento depurado de nodC_aln_trim

echo "Construccio de HMM nodC completado"


#### 2) Extrae las proteinas de los contigs db

mkdir -p proteins

for db in *.db; do

    [[ "$db" == "Filo-GENOMES.db" ]] && continue

    sample=${db%.db}

    echo "Extrayendo proteínas: $sample"

    tmpfile="proteins/tmp_${sample}.faa"

    anvi-get-sequences-for-gene-calls \
        -c "$db" \
        --get-aa-sequences \
        -o "$tmpfile"

    if [[ -s "$tmpfile" ]]; then
        mv "$tmpfile" "proteins/${sample}.faa"
    else
        echo "WARNING: $sample sin proteínas"
        rm -f "$tmpfile"
    fi

done

echo "La extraccion de proteínas de contigs db esta completada"


#### 3) Nuevos directores

mkdir -p nodC_search #esta carpeta contiene los resultados de la busqueda secuencias como tal
mkdir -p nodC_hits #esta contiene la secuncia candidata como tal


#### 4) Buscas el nodC (1 hit pot genoma)

for faa in proteins/*.faa; do

    [[ ! -s "$faa" ]] && continue

    sample=$(basename "$faa" .faa)

    echo "==========================================================="
    echo "Buscando nodC en: $sample"
    echo "Archivo: $faa"
    echo "============================================================"

    ## Ejecutar hmmsearch

    if ! hmmsearch \
        --cpu "$THREADS" \
        --max \
        --tblout "nodC_search/${sample}.tbl" \
        nodC.hmm \
        "$faa" \
        > "nodC_search/${sample}.out" 2>&1
    then
        echo "ERROR: hmmsearch falló para $sample"
        echo "Se continúa con el siguiente genoma..."
        continue
    fi

    ## Obtiene el mejor hit

    awk '
        !/^#/ &&
        $5 ~ /^[0-9.eE+-]+$/ &&
        $6 ~ /^[0-9.eE+-]+$/ {
            print $0
        }
    ' "nodC_search/${sample}.tbl" \
    | sort -k6,6nr -k5,5n \
    | head -n 1 \
    | awk '{print $1}' \
    > "nodC_search/${sample}.best.id"

    ## Comprbacion de si se encontró un hit

    if [[ ! -s "nodC_search/${sample}.best.id" ]]; then
        echo "Sin nodC en $sample"
        continue
    fi

    best_id=$(cat "nodC_search/${sample}.best.id")

    echo "Mejor hit: $best_id"

    ## Extraccion secuencia

    if ! seqkit grep \
        -n \
        -f "nodC_search/${sample}.best.id" \
        "$faa" \
        > "nodC_hits/${sample}_nodC_ortholog.faa"
    then
        echo "ERROR: seqkit grep falló para $sample"
        continue
    fi

    ## Verificar que la secuencia realmente se extrajo

    if [[ ! -s "nodC_hits/${sample}_nodC_ortholog.faa" ]]; then
        echo "ADVERTENCIA: no se pudo extraer la secuencia de $sample"
        continue
    fi

    echo "OK: nodC extraído para $sample"

done

echo "============================================================"
echo "buscar nodc (1 hit/secuencia por genoma) completado"
echo "============================================================"


#### 5) Generador de resumen

echo ""
echo "Resumen nodC (1 ortólogo por genoma):"

for f in nodC_hits/*_nodC_ortholog.faa; do
    [[ ! -s "$f" ]] && continue
    echo "$(basename "$f") : $(grep -c '^>' "$f")"
done

echo "buscador nodc (1 hit por genoma) completado"


#### 6) construcción de alineamiento

echo "Construyendo de archivo cocatenado de nodC_all.faa con nombres desde archivos..."

rm -f nodC_all.faa

for f in nodC_hits/*_nodC_ortholog.faa; do

    [[ ! -s "$f" ]] && continue

    sample=$(basename "$f" _nodC_ortholog.faa)

    awk -v sample="$sample" '
    /^>/ {
        print ">" sample
        next
    }
    {print}
    ' "$f" >> nodC_all.faa

done

echo "construcción de alineamiento completado"


#### 7) alineamiento y  trimming

mafft --auto nodC_all.faa > nodC_aligned.faa

trimal -in nodC_aligned.faa \
       -out nodC_trimmed.faa \
       -automated1

echo "alineamiento y  trimming completados"


#### 8) Arbol filogenetico con modelfinder

iqtree2 -s nodC_trimmed.faa \
        -m MFP \
        -B 1000 \
        --prefix tree_nodC

echo "Generacion de arbol terminada"

echo ""
echo "Pipe-line terminado correctamente"


#### 9) Mudanza de archivos

# Crea carpetas de destino fuera de Genomes
mkdir -p ../Anvio ../nodc

#Mueve los archivos de Anvio
find . -maxdepth 1 -type f \( \
    -name "*.db" -o \
    -name "external-genomes.txt" \
\) -exec mv -t ../Anvio/ {} +

# Mueve la carpeta Filo a Anvio
if [ -d "Filo" ]; then
    mv Filo ../Anvio/
fi

# Mueve los archivos restantes, excepto FASTA y OLD/NEW
find . -maxdepth 1 -type f \
    ! -name "*.fa" \
    ! -name "*.fna" \
    ! -name "*.fasta" \
    ! -name "OLD" \
    ! -name "NEW" \
    -exec mv -t ../nodc/ {} +

# Mueve todas las carpetas restantes a nodc, excepto Filo
find . -mindepth 1 -maxdepth 1 -type d \
    ! -name "Filo" \
    -exec mv -t ../nodc/ {} +

echo "Mudanza de archivos completada"
```

El árbol de *nodC* queda en `~/Taller_GenBac/nodc/tree_nodC.treefile`.

**¡Ojo!** El código siempre se queda con el mejor hit, aunque el genoma no tenga *nodC*. NodC pertenece a una familia grande de glicosiltransferasas, junto con la celulosa sintasa y otras enzimas, así que en un genoma sin *nodC* el mejor hit será otra proteína de esa familia, con un *score* mucho menor. Revisen el *score* (columna 6) de cada genoma en las tablas de `~/Taller_GenBac/nodc/nodC_search/`:
- ¿Hay genomas con un *score* mucho más bajo que los demás?
- *Arminella tumorigenes* produce tumores en las plantas, como *Agrobacterium*, en lugar de nódulos. ¿Esperarían que tenga *nodC*?

# 4. Árbol del genoma core
`anvi-get-sequences-for-gene-clusters` saca del pangenoma las secuencias de los grupos de genes que cumplen estas condiciones:
- `--min-num-genomes-gene-cluster-occurs`: grupos presentes en al menos el 95 % de los genomas (*soft core*). El número se calcula a partir de cuántos genomas hay en `Genomes`.
- `--max-num-genes-from-each-genome 1`: grupos con una sola copia por genoma.
- `--min-geometric-homogeneity-index` y `--min-functional-homogeneity-index`: descartan los grupos cuyas secuencias son muy distintas entre sí.
- `--concatenate-gene-clusters`: pega los grupos en una sola secuencia por genoma.

Si no sale ningún grupo, el código vuelve a intentarlo con el 90 % de los genomas. Luego alinea las secuencias con MAFFT y hace el árbol con `anvi-gen-phylogenomic-tree` (o con FastTree, si se usan secuencias de ADN con `DNA_mode=true`).

```bash
### 0) CARGA DE MÓDULOS

module load miniconda/anvio-8.0
module load mafft/7.397
module load fasttree/2.1.10
module load mcl/14.137
module load muscle/3.8.31

# Defaults
Fasta=()
threads="8"
F=${F:-0.7}
G=${G:-0.6}
genomes="genomes.txt"
DNA_mode=false
mcl_inflation=2

cd ~/Taller_GenBac/Genomes/

NG=$(ls *.fa | wc -l)

#### SOFT CORE (al 95%)
MIN_OCCURS=$(( (NG * 95) / 100 ))

cd ~/Taller_GenBac/Anvio/

mkdir -p ../logs ../results

run_anvio () {
    OUTFILE=$1
    EXTRA=$2

    anvi-get-sequences-for-gene-clusters \
        -g Filo-GENOMES.db \
        -p Filo/Filo-PAN.db \
        -o "$OUTFILE" \
        --max-num-genes-from-each-genome 1 \
        --min-num-genomes-gene-cluster-occurs "$MIN_OCCURS" \
        --max-num-genomes-gene-cluster-occurs "$NG" \
        --concatenate-gene-clusters \
        --min-geometric-homogeneity-index "$G" \
        --min-functional-homogeneity-index "$F" \
        $EXTRA >> ../logs/core.log 2>&1
}

echo "Intentando core con ${MIN_OCCURS}/${NG} genomas (F=$F, G=$G)" >> ../logs/core.log

if [ "$DNA_mode" = true ]; then
    OUT="dna-sequences.fasta"
    run_anvio "$OUT" "--report-DNA-sequences"
else
    OUT="proteins-sequences.fasta"
    run_anvio "$OUT" ""
fi

# Retroceso automático si falla en generar el core genoma
if [ ! -s "$OUT" ]; then
    echo "Core vacío. Relajando parámetros..." >> ../logs/core.log

    MIN_OCCURS=$(( (NG * 90) / 100 ))
    F=0.7
    G=0.6

    echo "Reintentando con ${MIN_OCCURS}/${NG} genomas (F=$F, G=$G)" >> ../logs/core.log

    if [ "$DNA_mode" = true ]; then
        run_anvio "$OUT" "--report-DNA-sequences"
    else
        run_anvio "$OUT" ""
    fi
fi

# Comprobar que se generaron secuencias
if [ ! -s "$OUT" ]; then
    echo "ERROR: No se pudieron generar las secuencias del core." >&2
fi

### Alinea las secuencias y genera un arbol con fasttree

if [ "$DNA_mode" = true ]; then

    mafft --retree 1 --thread "$threads" --maxiterate 0 \
        dna-sequences.fasta > dna-sequences-aligned.fasta 2>> ../logs/maft.log

    FastTree -fastest -no2nd -gtr -nt \
        < dna-sequences-aligned.fasta \
        > ../results/phylogenomic-tree.txt 2>> ../logs/maft.log

else

    mafft --retree 1 --thread "$threads" --maxiterate 0 \
        proteins-sequences.fasta > proteins-sequences-aligned.fasta 2>> ../logs/maft.log

    anvi-gen-phylogenomic-tree \
        -f proteins-sequences-aligned.fasta \
        -o ../results/phylogenomic-tree.txt 2>> ../logs/tree.log

fi

mv *aligned.fasta* ../results/
mv *proteins-sequences.fasta* ../results/
mv *dna-sequences.fasta* ../results/

# Final message
echo "Analisis listo"
```

Si aparece `ERROR: No se pudieron generar las secuencias del core.`, revisen `~/Taller_GenBac/logs/core.log` antes de seguir. El árbol queda en `~/Taller_GenBac/results/phylogenomic-tree.txt`.

# 5. ANI entre los genomas
Para el ANI usamos pyANI (`average_nucleotide_identity.py`), que además del cálculo hace las figuras de las matrices. pyANI usa MUMmer, que en nuestro HPC está en el ambiente de dRep, por eso agregamos esa carpeta al `PATH` con `export`.

Primero se hacen dos archivos con el nombre de cada genoma (`labels.txt` y `classes.txt`), que pyANI usa para las etiquetas de las figuras. Al final, los resultados se mueven a `results_ANI`.

```bash
### Modulos y Variables

module load miniconda/anvio-8.0

threads="8"

cd ~/Taller_GenBac/Genomes/

# Configurar MUMmer
MUMMER_PATH="/opt/python/miniconda3/envs/drep/bin"

export PATH="$MUMMER_PATH:$PATH"


### Prepracion de los archivos

echo "Preparando los archivos para pyANI"

# Obtener nombres de genomas
find . -maxdepth 1 -type f -name "*.fa" -printf '%f\n' | sort > path.txt

# Generar las etiquetas con los nombres de los archivos
sed -E 's/\.(fa|fna|fasta)$//' path.txt | \
sed 's/[.]/_/g; s/-/_/g; s/,/_/g; s/ /_/g' > name.txt

paste path.txt name.txt > classes.txt

cp classes.txt labels.txt

rm path.txt name.txt


### Analisis del ANI

echo "Iniciando analisis de ANI..."

average_nucleotide_identity.py -i . \
    -o pyANI \
    --labels labels.txt \
    --classes classes.txt \
    -g --gmethod seaborn --gformat svg,png -v -l pyANI.log --workers "$threads" \
    >> ../logs/pyANI.log 2>&1


### Mudanza de archivos

echo "Mudando los resultados..."

# Mueve los archivos y carpetas del analisis de ANI
mkdir -p ../results_ANI

find . -mindepth 1 -maxdepth 1 \
    ! -name "*.fa" \
    ! -name "*.fna" \
    ! -name "*.fasta" \
    ! -name "OLD" \
    ! -name "New" \
    -exec mv -t ../results_ANI/ {} +

echo "Resultados movido  a ../results_ANI/"
echo "======================================"
echo "Analisis pyANI COMPLETADO"
echo "Resultados en results_ANI/"
echo "======================================"
```

Las matrices y las figuras de ANI quedan en `~/Taller_GenBac/results_ANI/pyANI/`.

# 6. Comparar los árboles en [iTOL](https://itol.embl.de)
Suban a iTOL el árbol de *nodC* (`nodc/tree_nodC.treefile`) y el del *core* (`results/phylogenomic-tree.txt`). En cada árbol, enraícen con *E. meliloti*: hagan clic en la rama de `E_meliloti_MABNR56` y elijan **Tree structure → Reroot the tree here**.

Para discutir:
- ¿Los géneros *Rhizobium*, *Arminella* y *Martinezella* forman grupos separados en el árbol del *core*?
- ¿El árbol de *nodC* tiene la misma forma que el árbol del *core*? Si hay genomas que cambian de lugar, ¿qué podría explicarlo? Piensen en dónde está *nodC* (el plásmido simbiótico) y en la transferencia horizontal de genes.
- En la figura de ANI, ¿qué pares de genomas tienen más de 95 % de identidad? ¿Son de la misma especie según sus nombres?

## ¡Hasta aquí la clase! Muchas gracias
