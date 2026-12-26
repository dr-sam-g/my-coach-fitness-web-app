#!/bin/sh
# Runs the browser suite in two rounds of parallel groups. Exit code 1 if anything failed.
d=$(mktemp -d); n=0
round() { for g in "$@"; do n=$((n+1)); (node e2e/run.mjs $g > $d/$n.txt 2>&1 || touch $d/bad) & done; wait; }
round "interview: different logging:" "full backup: activity" "replanning roster: claude: pain," "changing adding double old offline: reminders: page:"
round buttons-1 buttons-2 buttons-3
round buttons-4 buttons-5 buttons-6
cat $d/*.txt; test ! -e $d/bad
