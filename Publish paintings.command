#!/bin/zsh
# Double-click to put the paintings folder on the live site.
set -e
cd "${0:a:h}"
trap 'echo; echo "Something went wrong, so nothing was published. The message above says why."' ERR

if [[ "$(git branch --show-current)" != "main" ]]; then
  echo "This copy isn't on the main branch."
  false
fi

git pull --ff-only
[[ -d tools/gallery/node_modules ]] || npm install --prefix tools/gallery --no-fund --no-audit
node tools/gallery/build.js

files=(paintings images tools/gallery/images.json *.html)
git add -A -- $files
if git diff --cached --quiet -- $files; then
  echo "Nothing new to publish."
else
  git commit -m "feat: update paintings" -- $files
fi
git push origin main
echo "Done. Changes are live in about a minute: https://evelynhudson.com"
