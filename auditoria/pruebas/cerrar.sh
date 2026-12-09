#!/bin/sh
# Cierra un paso: añade la prueba a npm test, commit y etiqueta. $1 = Rn, $2 = archivo de prueba, $3 = mensaje
set -e; N=$1; T=$2; M=$3
grep -q "$T" package.json || sed -i "s#node test/auditoria-gt06.test.mjs#node test/auditoria-gt06.test.mjs \&\& node test/$T#; t; s#\(\"test\": \"[^\"]*\)\"#\1 \&\& node test/$T\"#" package.json
grep -q "$T" package.json
git add -A && git commit -q -m "$M

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git tag $(echo $N | tr R r) && git log --oneline -1
