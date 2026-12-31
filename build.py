"""Joins the parts in src/ into index.html.
It writes a fresh index.html, so set MY_INSTA in src/page.html first."""
import pathlib

here = pathlib.Path(__file__).resolve().parent
page = (here / "src/page.html").read_text(encoding="utf-8")
code = "\n".join(p.read_text(encoding="utf-8") for p in sorted((here / "src").glob("[0-9]*.js")))
page = page.replace("/*__JS__*/", code)
cut = page.index('<canvas id="gl"')
top = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
       '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
       "<style>[hidden]{display:none!important}body{margin:0}</style>\n")
(here / "index.html").write_text(top + page[:cut] + "</head>\n<body>\n" + page[cut:] + "</body>\n</html>\n", encoding="utf-8")
print("index.html written")
