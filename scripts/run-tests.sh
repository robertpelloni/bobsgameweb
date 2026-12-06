#!/usr/bin/env bash
# run-tests.sh — batch test runner for all tsx-based unit tests.
#
# Runs every test file in src/__tests__/ (excluding visual/ which needs Playwright).
# Each test is a standalone tsx script with its own assert helpers.
# Exit code is non-zero if any test suite fails.
#
# Usage: bash scripts/run-tests.sh [--filter <pattern>]

set -euo pipefail

cd "$(dirname "$0")/.."

FILTER="${2:-}"

TOTAL_PASS=0
TOTAL_FAIL=0
FAILED_SUITES=()

echo "=========================================="
echo "  bob's game — Unit Test Suite Runner"
echo "=========================================="

for test_file in src/__tests__/*.test.ts; do
    # Skip Playwright visual tests (need a browser)
    if [[ "$test_file" == *"/visual/"* ]]; then
        continue
    fi

    # Optional filter
    if [[ -n "$FILTER" ]] && [[ "$test_file" != *"$FILTER"* ]]; then
        continue
    fi

    suite_name=$(basename "$test_file")
    echo ""
    echo "▶ Running $suite_name..."

    if output=$(npx tsx "$test_file" 2>&1); then
        # Extract pass/fail counts from the Results line
        results=$(echo "$output" | grep "Results:" | tail -1 || echo "Results: 0 passed, 0 failed, 0 total")
        passed=$(echo "$results" | sed 's/.*: \([0-9]*\) passed.*/\1/')
        failed=$(echo "$results" | sed 's/.*passed, \([0-9]*\) failed.*/\1/')
        TOTAL_PASS=$((TOTAL_PASS + passed))
        TOTAL_FAIL=$((TOTAL_FAIL + failed))
        echo "  ✅ $suite_name: $results"
    else
        results=$(echo "$output" | grep "Results:" | tail -1 || echo "Results: 0 passed, 0 failed, 0 total")
        passed=$(echo "$results" | sed 's/.*: \([0-9]*\) passed.*/\1/')
        failed=$(echo "$results" | sed 's/.*passed, \([0-9]*\) failed.*/\1/')
        TOTAL_PASS=$((TOTAL_PASS + passed))
        TOTAL_FAIL=$((TOTAL_FAIL + failed))
        FAILED_SUITES+=("$suite_name")
        echo "  ❌ $suite_name: $results"
    fi
done

echo ""
echo "=========================================="
echo "  TOTAL: $TOTAL_PASS passed, $TOTAL_FAIL failed"
if [[ ${#FAILED_SUITES[@]} -gt 0 ]]; then
    echo "  Failed suites: ${FAILED_SUITES[*]}"
    echo "=========================================="
    exit 1
else
    echo "  ✅ ALL SUITES PASSED"
    echo "=========================================="
fi
