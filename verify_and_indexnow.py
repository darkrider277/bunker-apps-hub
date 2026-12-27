#!/usr/bin/env python3
"""Offline site audit and explicit, separate IndexNow submission."""
import argparse
import json
import re
import shutil
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

ROOT = Path(__file__).resolve().parent
BASE = "https://darkrider277.github.io/bunker-apps-hub/"
LANGS = {"en": "paperglow/", **{k: f"paperglow/{k}/" for k in ("es", "pt", "ar", "vi")}}
WALL = {"en": "walltavi/", "vi": "walltavi/vi/"}
WALL_ALTS = {k: BASE + v for k, v in WALL.items()}
PATHS = ["", *LANGS.values(), "gplx-2027/", "cairngis/", *WALL.values()]
URLS = [BASE + path for path in PATHS]
ALTS = {k: BASE + v for k, v in {**LANGS, "x-default": LANGS["en"]}.items()}
GOV = [
    "https://xaydungchinhsach.chinhphu.vn/600-cau-hoi-dung-cho-sat-hach-lai-xe-co-gioi-duong-bo-119250513095211625.htm",
    "https://xaydungchinhsach.chinhphu.vn/huong-dan-su-dung-bo-600-cau-hoi-dung-de-sat-hach-lai-xe-co-gioi-duong-bo-119250513110514585.htm",
    "https://xaydungchinhsach.chinhphu.vn/toan-van-thong-tu-12-2025-tt-bca-cua-bo-cong-an-quy-dinh-ve-sat-hach-cap-giay-phep-lai-xe-119250303174347028.htm",
    "https://vanban.chinhphu.vn/?docid=218725&pageid=27160"
]
DISCLAIMER = "Ôn thi GPLX 600 Câu 2027 là ứng dụng ôn tập độc lập của Bunker Technology (không đại diện cho bất kỳ cơ quan nhà nước nào)"
BANNED = re.compile(r"\b(?:Rubik|NOAA|NWS|FDA|CDC|AHA|ESC|Solunar\s+Tables)\b|googletagmanager|gtag|adsense", re.I)
NODE = shutil.which("node")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.scripts = []
        self.visible = []
        self.title = ""
        self.current = ""
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag in ("script", "title"):
            self.current = tag
        if tag == "script":
            self.scripts.append([attrs.get("type", ""), ""])

    def handle_data(self, data):
        if self.current == "title":
            self.title += data
        elif self.current == "script":
            self.scripts[-1][1] += data
        else:
            self.visible.append(data)

    def handle_endtag(self, tag):
        if tag == self.current:
            self.current = ""

    def select(self, tag_name, **attrs):
        return [a for tag, a in self.tags if tag == tag_name and
                all(a.get(key) == val for key, val in attrs.items())]


def run_node(name, source=None, module=False):
    if NODE:
        args = [NODE, "--check"]
        if module:
            args.append("--input-type=module")
        args.append("-" if source is not None else str(ROOT / name))
        result = subprocess.run(args, input=source, capture_output=True, text=True)
        check(result.returncode == 0, f"{name}: {result.stderr}")


def link_target(page, ref, resource=False):
    check(ref and ref.strip(), f"{page}: empty link")
    url = urljoin(BASE + page, ref)
    parts = urlsplit(url)
    if not url.startswith(BASE):
        check(not resource and parts.scheme == "https" and parts.netloc
              and parts.netloc != urlsplit(BASE).netloc, f"{page}: invalid external link {ref}")
        return
    rel = unquote(parts.path[len(urlsplit(BASE).path):])
    target = (ROOT / rel).resolve()
    check(target == ROOT or ROOT in target.parents, f"{page}: path outside site {ref}")
    if target.is_dir():
        target /= "index.html"
    check(target.is_file(), f"{page}: missing target {ref}")
    if parts.fragment and target.suffix == ".html":
        check(any(a.get("id") == unquote(parts.fragment) for _, a in
                  Document(target.read_text(encoding="utf-8")).tags), f"{page}: broken fragment {ref}")


def verify_page(path):
    source = read(path + "index.html")
    doc = Document(source)
    lang = next((k for k, v in (*LANGS.items(), *WALL.items()) if v == path), "vi" if path == "gplx-2027/" else "en")
    check(doc.select("html", lang=lang) and (lang != "ar" or doc.select("html", dir="rtl")),
          f"{path}: wrong language or direction")
    check(doc.title.strip() and not re.search("DJI", doc.title, re.I), f"{path}: invalid title")
    for name in ("description", "robots"):
        entries = doc.select("meta", name=name)
        check(len(entries) == 1 and entries[0].get("content", "").strip(), f"{path}: missing {name}")
    check(doc.select("meta", name="robots")[0]["content"] == "index,follow", f"{path}: robots directives")
    check([a.get("href") for a in doc.select("link", rel="canonical")] == [BASE + path],
          f"{path}: invalid canonical")
    alts = WALL_ALTS if path in WALL.values() else ALTS
    if BASE + path in alts.values():
        links = doc.select("link", rel="alternate")
        check(len(links) == len(alts) and {a.get("hreflang"): a.get("href") for a in links} == alts,
              f"{path}: alternate links")
    for tag, attrs in doc.tags:
        for key in ("href", "src", "poster", "action"):
            if key in attrs:
                link_target(path, attrs[key], tag != "a")
        check(not any(k.startswith("on") for k in attrs), f"{path}: inline handler")
    types = set()
    for kind, body in doc.scripts:
        if kind == "application/ld+json":
            data = json.loads(body)
            check(isinstance(data, dict) and data.get("@context") == "https://schema.org", f"{path}: schema")
            for obj in data.get("@graph", [data]):
                types.add(obj["@type"])
                if obj["@type"] == "SoftwareApplication":
                    check("dji" not in obj["name"].lower(), f"{path}: app title")
                if obj["@type"] == "FAQPage":
                    check(obj["mainEntity"] and all(q["name"] in source and
                          q["acceptedAnswer"]["text"] in source for q in obj["mainEntity"]), f"{path}: FAQ")
        elif kind == "application/json":
            items = json.loads(body)
            if path == "gplx-2027/":
                check(len({q["id"] for q in items}) == len(items) == 15 and
                      all(q["fatal"] and q["explanation"] and 1 <= q["correct"] <= len(q["options"])
                          for q in items), "Invalid quiz")
        elif body.strip():
            run_node(path + "index.html", body, kind == "module")
    required = {"SoftwareApplication", "FAQPage"} if path else {"CollectionPage"}
    check(types >= required, f"{path}: missing structured data")
    hrefs = {a.get("href") for a in doc.select("a")}
    if not path:
        check({"./paperglow/", "./gplx-2027/", "./cairngis/", "./walltavi/", "./walltavi/vi/", "https://gaplessmap.pages.dev"} <= hrefs,
              "Missing directory links")
    if path in WALL.values():
        play = ("https://play.google.com/store/apps/details?id=com.bunker.walltavi"
                f"&utm_source=bunker_hub&utm_campaign=hub_walltavi_{lang}_v1")
        check(play in hrefs, f"{path}: missing localized Play link")
    elif path:
        package = "gplx" if path == "gplx-2027/" else "cairngis" if path == "cairngis/" else "trace"
        check("https://play.google.com/store/apps/details?id=com.bunker." + package in hrefs,
              f"{path}: missing Play link")
        if package != "gplx":
            slug = ("paperglow-ar-trace-sketch/id6844180757" if package == "trace"
                    else "cairngis-offline-field-survey/id6844366186")
            check("https://apps.apple.com/us/app/" + slug in hrefs, f"{path}: missing App Store link")
    if path == "gplx-2027/":
        check(set(GOV) <= hrefs and DISCLAIMER in " ".join(doc.visible), "Missing GPLX sources or disclaimer")
        check(doc.select("script", id="bank") and len(doc.select("th", scope="row")) == 15,
              "Missing GPLX quiz or license classes")
        check("apps.apple.com" not in source, "Unexpected GPLX iOS URL")


def verify_crawlers():
    lines = [s.strip() for s in read("robots.txt").splitlines() if s.strip()]
    agents = ("*", "OAI-SearchBot", "ChatGPT-User", "GPTBot", "PerplexityBot", "Bingbot", "Googlebot")
    expected = [line for agent in agents for line in ("User-agent: " + agent, "Allow: /")]
    check(lines == expected + ["Sitemap: " + BASE + "sitemap.xml"], "robots.txt rules")
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    xml = ET.fromstring(read("sitemap.xml"))
    check(xml.tag == ns + "urlset" and len(xml) == len(URLS) and
          {entry.findtext(ns + "loc") for entry in xml.findall(ns + "url")} == set(URLS), "sitemap.xml URLs")
    for entry in xml:
        loc = entry.findtext(ns + "loc")
        alts = WALL_ALTS if loc in WALL_ALTS.values() else ALTS
        date = "2026-12-27" if loc == BASE or loc in WALL_ALTS.values() else "2026-12-26"
        check(entry.findtext(ns + "lastmod") == date, "sitemap.xml date")
        if loc in alts.values():
            links = entry.findall("{http://www.w3.org/1999/xhtml}link")
            check(len(links) == len(alts) and {a.get("hreflang"): a.get("href") for a in links
                  if a.get("rel") == "alternate"} == alts, "sitemap.xml alternates")
    llms = read("llms.txt")
    check(llms.startswith("# Bunker Technology") and all(s in llms for s in
          [*URLS, "Walltavi", "PaperGlow", "CairnGIS", "GPLX", "Gapless", "offline", "free", "no weekly",
           "không đại diện cho bất kỳ cơ quan nhà nước nào"]), "llms.txt incomplete")


def verify():
    check({p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*.html")} ==
          {p + "index.html" for p in PATHS}, "Expected exactly ten HTML pages")
    check((ROOT / ".nojekyll").read_bytes() == b"", "Expected empty .nojekyll")
    for file in ROOT.rglob("*"):
        if file.suffix in {".html", ".js", ".css", ".svg", ".xml", ".txt"}:
            source = read(file)
            match = BANNED.search(source)
            if match:
                raise ValueError(f"{file.name}: forbidden term {match.group()}")
            if file.suffix == ".js":
                run_node(file)
            if file.suffix == ".svg":
                ET.fromstring(source)
    for path in PATHS:
        verify_page(path)
    verify_crawlers()
    keys = [p for p in ROOT.glob("*.txt") if re.fullmatch("[a-f0-9]{32}", p.stem)]
    check(len(keys) == 1 and keys[0].read_bytes() == keys[0].stem.encode(), "Invalid IndexNow key file")
    print("Verified 10 pages, local links, structured data, languages, GPLX, crawler files and key.")
    print("JavaScript syntax passed." if NODE else "Node unavailable, syntax check skipped.")
    return keys[0].stem


def submit(key):
    payload = {"host": urlsplit(BASE).hostname, "key": key, "keyLocation": BASE + key + ".txt",
               "urlList": URLS}
    request = urllib.request.Request("https://api.indexnow.org/indexnow",
                                     data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json; charset=utf-8"})
    with urllib.request.urlopen(request, timeout=30) as response:
        check(response.status in (200, 202), f"IndexNow HTTP {response.status}")
        print("IndexNow HTTP", response.status)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify", action="store_true", help="Local checks only")
    mode.add_argument("--submit", action="store_true", help="Verify, then POST all verified URLs")
    args = parser.parse_args()
    try:
        key = verify()
        if args.submit:
            submit(key)
    except (OSError, ValueError, KeyError, TypeError, ET.ParseError) as error:
        sys.exit(f"Failed: {error}")
