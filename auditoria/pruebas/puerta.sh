#!/bin/sh
# Puerta de un paso: 15 baterías en auditoria/$1/baterias y diferencias con el paso $2 (sin los ms)
set -u; N=$1; P=$2
node auditoria/pruebas/originales.mjs . auditoria/$N/baterias > auditoria/$N/baterias.txt 2>&1; echo "EXIT $?" >> auditoria/$N/baterias.txt
tail -1 auditoria/$N/baterias.txt
for f in auditoria/$P/baterias/*.log; do n=$(basename $f)
  d=$(diff <(tr -d '\r' < $f | sed 's/ · [0-9]* ms//') <(tr -d '\r' < auditoria/$N/baterias/$n | sed 's/ · [0-9]* ms//'))
  [ -n "$d" ] && { echo "== $n"; echo "$d"; }
done > auditoria/$N/diferencias.txt
[ -s auditoria/$N/diferencias.txt ] && cat auditoria/$N/diferencias.txt || echo "baterías idénticas a $P"
