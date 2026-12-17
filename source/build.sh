#!/bin/sh
# Reconstruit le site publié à la racine du dépôt.
set -e
cd "$(dirname "$0")"
rm -rf ../assets
npm install
npx vite build
touch ../.nojekyll
