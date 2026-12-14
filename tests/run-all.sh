#!/bin/sh
# Run every test suite; exit non-zero if any fails.
#   In the container:  docker build -t mpk-tests tests/container
#                      docker run --rm --init --ipc=host -v "$PWD:/repo:ro" mpk-tests
#   Without Docker:    sh tests/run-all.sh   (needs Node and Playwright with Chromium)
cd "$(dirname "$0")/.." || exit 1
failed=""
for t in plus-sim plus-reference visualiser-theory visualiser-sim; do
  echo "== $t"
  node "tests/$t.test.js" || failed="$failed $t"
done
if [ -n "$failed" ]; then echo "FAILED:$failed"; exit 1; fi
echo "All suites passed."
