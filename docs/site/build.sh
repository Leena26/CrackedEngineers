#!/bin/sh
# Rebuilds engine.js from packages/engine so the site always runs the real engine.
cd "$(dirname "$0")" && ../../node_modules/.bin/esbuild entry.ts --bundle --format=iife --minify --target=es2019 --outfile=engine.js
