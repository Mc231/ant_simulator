#!/bin/bash
# Tests of the rules in unreal/Source/AntCore (docs/specs/unreal-scene.md §8): builds them with clang++ and runs them against unreal/Data.
# Fails when a rule is broken, when the code knows Unreal, when a sanitizer finds something, or when a file is covered less than 90%.
set -euo pipefail
cd "$(dirname "$0")/.."
core=Source/AntCore out=Intermediate/CoreTests
mkdir -p "$out"

# Rules know nothing of the engine: a file may include only its neighbours and the headers of standard C++.
standard='algorithm|array|cmath|cstddef|cstdint|cstring|functional|limits|optional|utility|vector'
while IFS=: read -r file line text; do
  name=$(sed -E 's/^[[:space:]]*#[[:space:]]*(include|import)[[:space:]]*//; s/[[:space:]]*(\/\/.*)?$//' <<< "$text")
  case "$name" in
    \"*\") name=${name//\"/}; [[ "$name" != */* && -f "$core/$name" ]] && continue ;;
    \<*\>) name=${name//[<>]/}; [[ "$name" =~ ^($standard)$ ]] && continue ;;
  esac
  echo "$core/$file:$line includes $name: AntCore knows only its own files and standard C++" >&2
  exit 1
done < <(cd "$core" && grep -nE '^[[:space:]]*#[[:space:]]*(include|import)' -- *.h *.cpp)

flags=(-std=c++20 -g -Wall -Wextra -Wpedantic -Wshadow -Werror -I "$core" -I Tests)
# Unreal builds without exceptions and type information, and may join files into one.
lean=(-fno-exceptions -fno-rtti)
for f in "$core"/*.cpp; do echo "#include \"$PWD/$f\""; done > "$out/joined.cpp"

clang++ "${flags[@]}" "${lean[@]}" -fsyntax-only "$out/joined.cpp" & joined=$!
clang++ "${flags[@]}" -O1 -fsanitize=address,undefined -fno-sanitize-recover=all "$core"/*.cpp Tests/*.cpp -o "$out/sanitized" & sanitized=$!
clang++ "${flags[@]}" -O1 -fprofile-instr-generate -fcoverage-mapping "$core"/*.cpp Tests/*.cpp -o "$out/covered" & covered=$!
wait $joined; wait $sanitized; wait $covered

LLVM_PROFILE_FILE="$out/covered.profraw" "$out/covered" Data
echo "Again with address and undefined-behaviour sanitizers"
"$out/sanitized" Data > "$out/sanitized.txt" || { tail -40 "$out/sanitized.txt"; exit 1; }
tail -1 "$out/sanitized.txt"

xcrun llvm-profdata merge -sparse "$out/covered.profraw" -o "$out/covered.profdata"
echo "Coverage of AntCore"
# Per file: name, then share of lines (10th column) and of branches (13th); "-" means that there are none.
xcrun llvm-cov report "$out/covered" -instr-profile="$out/covered.profdata" "$core"/*.h "$core"/*.cpp | awk -v files="$(ls "$core" | grep -cE '\.cpp$')" '
  /\.(h|cpp) / { n = split($1, path, "/"); printf "  %-16s lines %7s  branches %7s\n", path[n], $10, $13; if ($1 ~ /cpp$/) seen++; if ($10 + 0 < 90 || ($13 != "-" && $13 + 0 < 90)) low = low " " path[n] }
  END { if (seen != files) { print "Only " seen " of " files " files were measured"; exit 1 } if (low) { print "Less than 90%:" low; exit 1 } }'
