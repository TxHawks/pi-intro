#!/usr/bin/env bash
# A color wave running across the pi logo. pi-intro restarts it each time it exits.

art=(
  '  ██████████████████'
  '  ██████████████████'
  '     ████    ████   '
  '     ████    ████   '
  '     ████    ████   '
  '     ████    ██████ '
  '     ████     █████ '
)
colors=(60 61 67 73 109 110 153 110 109 73 67 61)

for ((frame = 0; frame < ${#colors[@]}; frame++)); do
  out=$'\033[H'
  for ((row = 0; row < ${#art[@]}; row++)); do
    line=${art[row]}
    for ((col = 0; col < ${#line}; col++)); do
      color=${colors[(col / 2 + row + ${#colors[@]} - frame) % ${#colors[@]}]}
      out+=$'\033[38;5;'"${color}m${line:col:1}"
    done
    out+=$'\033[0m\n'
  done
  printf '%s' "$out"
  sleep 0.08
done
