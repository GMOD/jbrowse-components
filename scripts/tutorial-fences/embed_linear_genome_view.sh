# shellcheck shell=bash
# The command of tutorials/embed_linear_genome_view.md, on the page it has the
# reader save

check_page() {
  stop_npx_serve
  # a symlink, as -S is there to follow
  awk '/^```html title="index.html"$/ { on = 1; next } /^```$/ { on = 0 } on' \
    "$REPO/website/docs/tutorials/embed_linear_genome_view.md" >saved.html
  ln -s saved.html index.html
  run_fence 'npx serve'
  cmp saved.html served.html
  # each URL the page names is there: the bundle, with the name the page takes the
  # component from, and data another site may read
  grep -oE "https://[^\"' ]*" saved.html | sort -u | tee urls
  [ "$(wc -l <urls)" = 4 ]
  local url
  while read -r url; do
    curl -fsSL -D headers -o part -H 'Origin: http://localhost:3000' -r 0-1000 "$url"
    grep -qiE '^access-control-allow-origin: (\*|http://localhost:3000)' headers
  done <urls
  curl -fsSL "$(grep unpkg urls)" -o bundle.js
  grep -c JBrowseReactLinearGenomeView bundle.js
}
