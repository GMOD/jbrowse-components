# shellcheck shell=bash
# The commands of tutorials/embed_linear_genome_view.md: the server on the page it
# has the reader save, the name index on volvox's genes, and the React install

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

check_text_index() {
  local ext
  for ext in gz gz.tbi; do
    curl -fsSL "https://jbrowse.org/code/jb2/main/test_data/volvox/volvox.sort.gff3.$ext" -o "genes.gff3.$ext"
  done
  run_fence 'text-index --file genes.gff3.gz'
  # the path the page's track names, with hits on its trackId
  grep -q '^eden .*|"genes"|' trix/genes.gff3.gz.ix
  [ -s trix/genes.gff3.gz.ixx ]
}

check_react_install() {
  npm init -y >/dev/null
  run_fence 'npm install @jbrowse/react-linear-genome-view2@next'
  [ -s node_modules/@jbrowse/react-linear-genome-view2/package.json ]
  grep -q '"version": "19\|"version": "[2-9][0-9]' node_modules/react/package.json
}
