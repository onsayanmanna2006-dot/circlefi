#!/usr/bin/env bash
# Seeds testnet with demo data: 5 funded accounts holding tUSDC, one circle of 5 that is
# mid-way (round 2), and one Open circle. Safe to re-run: accounts are reused, circles are new.
# Secret keys stay in the stellar CLI identity store (demo1..demo5); nothing is printed or written.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env; [ -f "$ENV_FILE" ] || ENV_FILE=.env.example   # public testnet ids only
set -a; source "$ENV_FILE"; set +a

NET=testnet
C=$CIRCLEFI_CONTRACT_ID
TOKEN=$CIRCLEFI_TOKEN_ID
ASSET="tUSDC:$CIRCLEFI_TOKEN_ISSUER"
U=10000000                    # tUSDC has 7 decimals
AMOUNT=$((10 * U))            # 10 tUSDC per round
COLLATERAL=$((20 * U))        # 20 tUSDC locked on join
PERIOD=604800                 # 7 days

inv() { local src=$1; shift; stellar contract invoke --id "$C" --source "$src" --network $NET -- "$@" 2>/dev/null; }
addr() { stellar keys address "$1"; }

echo "==> accounts"
for i in 1 2 3 4 5; do
  n=demo$i
  if ! stellar keys address $n >/dev/null 2>&1; then
    stellar keys generate $n --network $NET --fund >/dev/null 2>&1
  fi
  stellar tx new change-trust --line "$ASSET" --source $n --network $NET >/dev/null 2>&1 || true
  stellar contract invoke --id "$TOKEN" --source "$CIRCLEFI_ISSUER" --network $NET -- \
    mint --to "$(addr $n)" --amount $((1000 * U)) >/dev/null 2>&1
  echo "    $n $(addr $n) funded with 1000 tUSDC"
done

echo "==> circle A: 5 members, played to round 2 (two payouts done, round 2 half paid)"
A=$(inv demo1 create --creator "$(addr demo1)" --token "$TOKEN" --amount $AMOUNT --collateral $COLLATERAL --size 5 --period $PERIOD | tail -1)
for i in 1 2 3 4 5; do inv demo$i join --id "$A" --member "$(addr demo$i)" >/dev/null; done
for round in 0 1; do
  for i in 1 2 3 4 5; do inv demo$i contribute --id "$A" --member "$(addr demo$i)" >/dev/null; done
  inv demo1 payout --id "$A" >/dev/null
  echo "    round $round paid out"
done
for i in 1 2; do inv demo$i contribute --id "$A" --member "$(addr demo$i)" >/dev/null; done

echo "==> circle B: Open, 2 of 5 joined"
B=$(inv demo3 create --creator "$(addr demo3)" --token "$TOKEN" --amount $AMOUNT --collateral $COLLATERAL --size 5 --period $PERIOD | tail -1)
for i in 3 4; do inv demo$i join --id "$B" --member "$(addr demo$i)" >/dev/null; done

echo "==> done: circle A = $A (Active, round 2), circle B = $B (Open)"
