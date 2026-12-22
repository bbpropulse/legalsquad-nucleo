#!/bin/sh
# Compila o captador do áudio do sistema do Mac (src/reuniao/mac/captar-audio-sistema), universal.
# O binário vai no pacote: o aluno não precisa do Xcode. Assinatura ad hoc (exigida no Apple Silicon).
set -e
cd "$(dirname "$0")/../src/reuniao/mac"
T="${TMPDIR:-/tmp}/captar-audio-$$"; mkdir -p "$T"
swiftc -O -target arm64-apple-macos14.2 -o "$T/arm64" captar-audio-sistema.swift
swiftc -O -target x86_64-apple-macos14.2 -o "$T/x86_64" captar-audio-sistema.swift
lipo -create -output captar-audio-sistema "$T/arm64" "$T/x86_64"
codesign --force -s - captar-audio-sistema
rm -rf "$T"
lipo -info captar-audio-sistema
