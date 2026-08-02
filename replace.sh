#!/bin/bash

# Find and replace in all TS/TSX and JSON/HTML files
find src -type f \( -name "*.tsx" -o -name "*.ts" \) -print0 | xargs -0 -I {} sed -i -e 's/SIGO 360/ComandoWeb/g' -e 's/Sistema Integrado de Gestão Operacional/Gestão Integrada de Prontidão e Emergências Operacionais/g' -e 's/SIGO - BMCE/ComandoWeb/g' -e 's/SIGO/ComandoWeb/g' -e 's/sigo_/comandoweb_/g' -e 's/MDS - Mapa Diário de Serviço/ComandoWeb/g' -e 's/MDS/Relatório Operacional/g' -e 's/Mapa Diário de Serviço/Gestão Integrada de Prontidão e Emergências Operacionais/g' -e 's/mds/relatorio-operacional/g' {}

sed -i -e 's/My Google AI Studio App/ComandoWeb/g' index.html
sed -i -e 's/MDS - Mapa Diário de Serviço/ComandoWeb/g' metadata.json
sed -i -e 's/SIGO 360/ComandoWeb/g' metadata.json
